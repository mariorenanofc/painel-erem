export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import { loadFirestoreCacheAtividades } from "@/src/lib/cache";
import {
  buscarAulasNaMatriz,
  extrairTextoArquivoDrive,
  listarEncontrosCronograma,
} from "@/src/lib/planejamentoService";
import type {
  CodePenBundle,
  EncontroCronograma,
  PacotePlanejamentoSemanal,
} from "@/src/types";

let cronogramaRamCache: { data: EncontroCronograma[]; timestamp: number } | null = null;

async function getEncontrosComCache(forcarRefresh = false): Promise<EncontroCronograma[]> {
  if (!forcarRefresh && cronogramaRamCache && Date.now() - cronogramaRamCache.timestamp < 600000) {
    return cronogramaRamCache.data;
  }
  const lista = await listarEncontrosCronograma();
  cronogramaRamCache = { data: lista, timestamp: Date.now() };
  return lista;
}

function parseJsonSeguro<T>(raw: string): T {
  const limpo = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(limpo) as T;
}

async function gerarComFallback(
  ai: GoogleGenAI,
  contents: string,
  modelos: string[],
  jsonMode = false
): Promise<string> {
  let ultimoErro: unknown;
  for (const model of modelos) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents,
        ...(jsonMode ? { config: { responseMimeType: "application/json" } } : {}),
      });
      if (resp.text) return String(resp.text);
    } catch (err: unknown) {
      ultimoErro = err;
      console.warn(`[Planejamento IA] Modelo ${model} falhou, tentando fallback...`);
    }
  }
  throw ultimoErro instanceof Error ? ultimoErro : new Error("Nenhum modelo Gemini disponível.");
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const encontroId = String(searchParams.get("encontroId") || "").trim();
    const refresh = searchParams.get("refresh") === "1";

    const encontros = await getEncontrosComCache(refresh);

    if (encontroId) {
      const docSnap = await dbAdmin.collection("planejamento_semanal").doc(encontroId).get();
      return NextResponse.json({
        status: "sucesso",
        pacote: docSnap.exists ? (docSnap.data() as PacotePlanejamentoSemanal) : null,
      });
    }

    // Lista pacotes já salvos (apenas IDs e timestamps para indicar na UI)
    const salvosSnap = await dbAdmin.collection("planejamento_semanal").get();
    const pacotesSalvos: Record<string, PacotePlanejamentoSemanal> = {};
    salvosSnap.forEach((doc) => {
      pacotesSalvos[doc.id] = doc.data() as PacotePlanejamentoSemanal;
    });

    return NextResponse.json({
      status: "sucesso",
      encontros,
      pacotesSalvos,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    console.error("[API Planejamento GET] Erro:", e);
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}

interface PlanejamentoPostBody {
  encontroId?: string;
  etapa?: "whatsapp" | "miniprojeto" | "laboratorio" | "salvar_edicao";
  horarioAula?: string;
  observacaoExtra?: string;
  whatsappMensagem?: string;
  miniprojeto?: CodePenBundle;
  laboratorio?: CodePenBundle;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PlanejamentoPostBody;
    const encontroId = String(body.encontroId || "").trim();
    const etapa = body.etapa;

    if (!encontroId || !etapa) {
      return NextResponse.json(
        { status: "erro", mensagem: "encontroId e etapa são obrigatórios." },
        { status: 400 }
      );
    }

    const docRef = dbAdmin.collection("planejamento_semanal").doc(encontroId);

    if (etapa === "salvar_edicao") {
      const updates: Partial<PacotePlanejamentoSemanal> = {
        atualizadoEm: Date.now(),
      };
      if (body.whatsappMensagem !== undefined) updates.whatsappMensagem = body.whatsappMensagem;
      if (body.miniprojeto !== undefined) updates.miniprojeto = body.miniprojeto;
      if (body.laboratorio !== undefined) updates.laboratorio = body.laboratorio;

      await docRef.set(updates, { merge: true });
      const fresh = await docRef.get();
      return NextResponse.json({
        status: "sucesso",
        pacote: fresh.data() as PacotePlanejamentoSemanal,
      });
    }

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY) {
      return NextResponse.json(
        { status: "erro", mensagem: "Chave GEMINI_API_KEY não configurada no servidor." },
        { status: 500 }
      );
    }

    const encontros = await getEncontrosComCache(false);
    const idx = encontros.findIndex((e) => e.id === encontroId);
    if (idx === -1) {
      return NextResponse.json(
        { status: "erro", mensagem: "Encontro não encontrado no cronograma." },
        { status: 404 }
      );
    }

    const encontro = encontros[idx];
    const mesmaTurma = encontros.filter((e) => e.turma === encontro.turma);
    const posTurma = mesmaTurma.findIndex((e) => e.id === encontro.id);

    const encontrosAnteriores = posTurma > 0 ? mesmaTurma.slice(Math.max(0, posTurma - 2), posTurma) : [];
    const encontrosFuturos = posTurma >= 0 ? mesmaTurma.slice(posTurma + 1, posTurma + 3) : [];

    // Verifica gabaritos liberados no Portal para essa turma
    const { atividades } = await loadFirestoreCacheAtividades(dbAdmin);
    const turmaNum = encontro.turma.includes("1") ? "1" : "2";
    const gabaritosLiberadosCount = atividades.filter(
      (a) =>
        a.gabaritoLiberado === true &&
        a.arquivadaCiclo !== true &&
        (String(a.turmaAlvo || "").includes(turmaNum) ||
          String(a.turmaAlvo || "").toUpperCase() === "TODAS")
    ).length;

    // Busca aulas na Matriz Instrucional
    const aulasMatriz = await buscarAulasNaMatriz(encontro.modulo, encontro.aulasNumeros);

    // Extrai textos dos slides das aulas atuais
    const slidesTextos = await Promise.all(
      aulasMatriz.map(async (a) => {
        const txt = a.slideUrl ? await extrairTextoArquivoDrive(a.slideUrl) : "";
        return `=== AULA ${a.numeroAula} (${a.objetoConhecimento}) ===\nHabilidades: ${a.habilidades}\nConteúdos: ${a.conteudos}\nConteúdo dos Slides:\n${txt || "(Sem texto extraído dos slides)"}`;
      })
    );

    const aulasAnterioresResumo = encontrosAnteriores.map(
      (ea) => `${ea.data} — Aulas ${ea.aulasStr} (${ea.modulo})`
    );
    const aulasFuturasResumo = encontrosFuturos.map(
      (ef) => `${ef.data} — Aulas ${ef.aulasStr} (${ef.modulo}) ${ef.observacao ? `[${ef.observacao}]` : ""}`
    );

    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    const horario = String(body.horarioAula || "13h").trim();
    const obsExtra = String(body.observacaoExtra || "").trim();

    let payloadUpdate: Partial<PacotePlanejamentoSemanal> = {
      id: encontro.id,
      encontro,
      aulasAnterioresResumo,
      aulasFuturasResumo,
      gabaritosLiberadosCount,
      atualizadoEm: Date.now(),
    };

    if (etapa === "whatsapp") {
      const prompt = `Você é o Tutor do projeto TrilhaTech (EREM Barão do Exu).
Crie a mensagem PRONTA para enviar no grupo de WhatsApp dos alunos antes da aula, seguindo EXATAMENTE o estilo e estrutura abaixo:

DADOS DO ENCONTRO:
- Turma: ${encontro.turma}
- Data: ${encontro.data} (${encontro.diaSemana}) às ${horario}
- Módulo: ${encontro.modulo}
- Aulas de Hoje: ${encontro.aulasStr}
- Observação do Cronograma: ${encontro.observacao || "Nenhuma"}
- Metodologia / Atividades: ${encontro.metodologia || "Normal"}
- Aulas Anteriores (para recapitulação): ${aulasAnterioresResumo.join(" | ") || "Início do módulo"}
- Próximos Encontros (para saber se é reta final/fim de módulo): ${aulasFuturasResumo.join(" | ") || "Últimos encontros do ciclo"}
- Gabaritos Liberados no Portal: ${gabaritosLiberadosCount} atividade(s) com gabarito liberado
- Observação Extra do Tutor: ${obsExtra || "Nenhuma"}

CONTEÚDO DOS SLIDES DE HOJE:
${slidesTextos.join("\n\n")}

REGRAS OBRIGATÓRIAS DE FORMATAÇÃO WHATSAPP:
1. Use APENAS formatação do WhatsApp: *negrito* com UM asterisco, _itálico_ com UM underline, e crase simples \`codigo\` para propriedades/tags. NUNCA use **duplo asterisco** nem ### cabeçalhos.
2. Siga esta estrutura exata:
   - Título de abertura: 🚀 *AULA DE HOJE (Às ${horario}) | ${encontro.turma.toUpperCase()} - [TEMA PRINCIPAL EM MAIÚSCULO]* 💻📐
   - Saudação empolgada falando do encontro de hoje e das aulas (${encontro.aulasStr}).
   - 🔄 *Recapitulação Rápida:* (1 parágrafo curto conectando com o que viram nas aulas anteriores).
   - Blocos numerados e claros (📍 *1. ...*, 🎯 *2. ...*, 🎮 *3. Prática / Miniprojeto:* se houver).
   - 🚨 *AVISOS SUPER IMPORTANTES:* 🚨 (Encontro presencial/horário; se estiver perto do fim do módulo ou com gabaritos liberados > 0, avise que o gabarito de entregas está liberado para regularizar atrasos!).
   - Fechamento curto motivacional ("Nos vemos daqui a pouco no laboratório! Bora codar! 🔥👊").
3. Não invente placeholders como [NOME]. Entregue o texto pronto para copiar e colar.`;

      const textoResp = await gerarComFallback(
        ai,
        prompt,
        ["gemini-3.1-flash-lite", "gemini-3.8-flash"],
        false
      );

      payloadUpdate = {
        ...payloadUpdate,
        whatsappMensagem: textoResp.trim(),
      };
    } else if (etapa === "miniprojeto") {
      const aulaMini =
        aulasMatriz.find((a) => a.numeroAula === encontro.aulaMiniprojeto) ||
        aulasMatriz.find((a) => Boolean(a.miniprojetoUrl)) ||
        aulasMatriz[0];

      const textoMiniprojeto = aulaMini?.miniprojetoUrl
        ? await extrairTextoArquivoDrive(aulaMini.miniprojetoUrl)
        : "";

      const prompt = `Você é o Tutor Sênior do TrilhaTech.
Com base no enunciado do Miniprojeto e nos slides das aulas de hoje, construa a resolução COMPLETA, enxuta e didática para rodar diretamente no CodePen (https://codepen.io/pen) em sala de aula.

MÓDULO: ${encontro.modulo} | AULAS: ${encontro.aulasStr}
ENUNCIADO DO MINIPROJETO (Aula ${aulaMini?.numeroAula || encontro.aulasStr}):
${textoMiniprojeto || "(Sem .docx vinculado — crie um miniprojeto prático alinhado exatamente ao conteúdo dos slides abaixo.)"}

CONTEÚDO DOS SLIDES:
${slidesTextos.join("\n\n")}

RETORNE ESTRITAMENTE UM JSON VÁLIDO (sem markdown fora do JSON) no formato:
{
  "titulo": "Nome curto do Miniprojeto",
  "explicacao": "Resumo em 2-3 frases do objetivo do miniprojeto para o tutor.",
  "html": "Código HTML limpo (apenas o conteúdo do body ou estrutura completa compatível com a aba HTML do CodePen)",
  "css": "Código CSS completo e comentado por blocos didáticos",
  "js": "Código JavaScript limpo (ou string vazia '' se o projeto for apenas HTML/CSS)",
  "roteiroSala": "Tópicos curtos de como explicar cada parte do código em sala de aula"
}`;

      const textoResp = await gerarComFallback(
        ai,
        prompt,
        ["gemini-3.8-flash", "gemini-3.1-flash-lite"],
        true
      );

      const parsed = parseJsonSeguro<CodePenBundle>(textoResp);
      payloadUpdate = {
        ...payloadUpdate,
        miniprojeto: parsed,
      };
    } else if (etapa === "laboratorio") {
      const prompt = `Você é o Arquiteto Educacional do TrilhaTech.
Com base nos slides das aulas (${encontro.aulasStr}) do módulo "${encontro.modulo}", construa um **Laboratório Visual Interativo no formato Mapa Mental + Janela de IDE Realista (VS Code Dark+ com numeração de linhas e syntax highlighting)** para rodar em 100% da largura no CodePen e compartilhar com os alunos após a aula!

SLIDES DAS AULAS:
${slidesTextos.join("\n\n")}

REQUISITOS OBRIGATÓRIOS DO LABORATÓRIO:
1. Layout Dark Moderno (#0b1120 fundo, #111827 container, #0f172a painéis, destaque #38bdf8 / #f59e0b) com 2 colunas:
   - Coluna Esquerda: Mapa Mental com nó central do módulo, pilares das 2 aulas e nós clicáveis conectados por linhas SVG auto-ajustáveis (desenharConexoes() + resize listener).
   - Coluna Direita: Painel interativo (chips/botões que manipulam uma demonstração visual ao vivo do conteúdo da aula) + Janela IDE estilo VS Code Dark+ (3 bolinhas vermelho/amarelo/verde, nome do arquivo, botão Copiar, numeração de linhas sincronizada e syntax highlighting colorido).
2. A aba HTML do CodePen deve conter apenas a marcação interna (sem <html>/<head>/<body>), a aba CSS todo o estilo responsivo, e a aba JS toda a lógica interativa + inicialização automática do primeiro nó!
3. Retorne ESTRITAMENTE um JSON válido neste formato:
{
  "titulo": "Mapa Mental Interativo: [Tema das Aulas]",
  "explicacao": "Resumo do que o laboratório demonstra na prática.",
  "html": "Código HTML completo da aba HTML do CodePen",
  "css": "Código CSS completo da aba CSS do CodePen",
  "js": "Código JavaScript completo da aba JS do CodePen",
  "roteiroSala": "Roteiro rápido de apresentação em sala explicando cada nó do mapa mental"
}`;

      const textoResp = await gerarComFallback(
        ai,
        prompt,
        ["gemini-3.8-flash", "gemini-3.1-flash-lite"],
        true
      );

      const parsed = parseJsonSeguro<CodePenBundle>(textoResp);
      payloadUpdate = {
        ...payloadUpdate,
        laboratorio: parsed,
      };
    }

    await docRef.set(payloadUpdate, { merge: true });
    const freshSnap = await docRef.get();

    return NextResponse.json({
      status: "sucesso",
      pacote: freshSnap.data() as PacotePlanejamentoSemanal,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    console.error("[API Planejamento POST] Erro:", e);
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}
