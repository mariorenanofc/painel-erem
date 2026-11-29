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
  modeloLab?: "mindmap_ide" | "simulador_abas";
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
      const modeloLab = body.modeloLab || "mindmap_ide";

      const promptMindmap = `Você é o Arquiteto Educacional Sênior do TrilhaTech.
Com base nos slides das aulas (${encontro.aulasStr}) do módulo "${encontro.modulo}", construa um **Laboratório Visual Interativo Completo** no padrão **Mapa Mental SVG + Palco Simulador + Janela IDE Realista (VS Code Dark+)** para rodar em 100% da largura no CodePen.

SLIDES E CONTEÚDO DAS AULAS:
${slidesTextos.join("\n\n")}

SIGA RIGOROSAMENTE ESTA ARQUITETURA DE REFERÊNCIA (ADAPTANDO TODO O TEMA, NÓS, SIMULADORES E CÓDIGOS PARA AS AULAS ${encontro.aulasStr} DE "${encontro.modulo}"):

1. **HTML (apenas conteúdo interno, sem <html>/<head>/<body>):**
   - Container \`.mindmap-app\` com \`.top-header\` (h1 + subtítulo + \`.badge-aula#badge-aula-topo\`).
   - \`.workspace\` (2 colunas: 1.25fr 1.1fr):
     - Esquerda: \`section.mapa-container#mapa-container\` com \`svg.conexoes-svg#conexoes-svg\` + \`.mindmap-tree\` contendo:
       - \`.branch-side.branch-left\`: 3 botões \`.node.node-leaf.leaf-a\` (da 1ª aula) + 1 \`.node.node-pilar.pilar-a\`.
       - \`.center-col\`: 1 \`.node.node-center#no-centro\`.
       - \`.branch-side.branch-right\`: 1 \`.node.node-pilar.pilar-b\` + 3 botões \`.node.node-leaf.leaf-b\` (da 2ª aula, ou se for 1 aula só, divida em 2 pilares conceituais da aula!).
     - Direita: \`aside.lab-panel\` com \`.lab-header-row\` (\`#lab-tag\`, \`#lab-eixo\`), \`h2#lab-titulo\`, \`p.lab-conceito#lab-conceito\`, \`div.lab-interativo#lab-interativo\`, e \`.ide-window\` (3 bolinhas red/yellow/green, \`#ide-filename\`, botão \`copiarCodigoIDE()\`, \`#ide-lines\` e \`<pre class="ide-code-area"><code id="lab-codigo"></code></pre>\`).

2. **CSS (completo, responsivo, Dark+):**
   - Fundo \`#0b1120\`, card \`.mindmap-app\` \`#111827\`, \`.mapa-container\` gradiente radial \`#1e293b -> #0f172a\`, \`.node-center\` gradiente indigo \`#6366f1 -> #4f46e5\`, \`.pilar-a\` âmbar \`#78350f/#f59e0b\`, \`.pilar-b\` azul \`#0c4a6e/#38bdf8\`, estados \`.active\` com glow.
   - \`.chip-row\` e \`.chip-btn\` (botões interativos dentro de \`#lab-interativo\`).
   - Palco visual interativo realista dentro de \`#lab-interativo\` (ex: se for JS, esteira de valores/objetos/console/DOM ao vivo; se for CSS/HTML, grade/preview ao vivo!).
   - \`.ide-window\` estilo VS Code Dark+ (\`#1e1e1e\`, header \`#252526\`, \`.ide-line-numbers\`, classes \`.tok-selector\`, \`.tok-prop\`, \`.tok-val\`, \`.tok-num\`, \`.tok-comment\`).
   - Media queries \`@media (max-width: 1150px)\` e \`@media (max-width: 680px)\`.

3. **JS (100% funcional, sem erros de sintaxe):**
   - \`renderizarCodigoIDE(nomeArquivo, codigoFonte)\`: atualiza \`#ide-filename\`, gera numeração de linhas sincronizada em \`#ide-lines\` e aplica syntax highlighting em passagem única sem quebrar HTML.
   - \`copiarCodigoIDE()\`: copia \`codigoBrutoAtual\` e muda o botão para "✅ Copiado!" por 1.5s.
   - \`desenharConexoes()\`: calcula \`getBoundingClientRect()\` de todos os nós ligados e desenha curvas Bézier SVG (\`M x1 y1 C meioX y1, meioX y2, x2 y2\`) + \`window.addEventListener("resize", desenharConexoes)\`.
   - \`selecionarNo(tipo, elemento)\`: para CADA UM dos **6 nós folha**, injeta conceito didático rico em \`#lab-conceito\`, monta controles interativos (\`.chip-btn\` com cenários clicáveis que alteram o palco visual E atualizam o código na IDE em tempo real!), e chama \`setTimeout(desenharConexoes, 50)\`.
   - Inicialização automática no final: seleciona o primeiro nó e chama \`window.addEventListener("load", desenharConexoes)\`.

4. **Roteiro de Sala (\`roteiroSala\`):**
   - Escreva um roteiro detalhado em tópicos (Ramo Esquerdo e Ramo Direito) explicando exatamente o que o professor deve clicar e falar em cada nó durante a apresentação em sala.

RETORNE ESTRITAMENTE UM JSON VÁLIDO:
{
  "titulo": "Mapa Mental Interativo: [Tema das Aulas ${encontro.aulasStr}]",
  "explicacao": "Resumo em 2 frases do que o laboratório visual demonstra.",
  "html": "HTML completo da aba HTML do CodePen",
  "css": "CSS completo da aba CSS do CodePen",
  "js": "JS completo da aba JS do CodePen",
  "roteiroSala": "Roteiro rápido de apresentação em sala nó por nó"
}`;

      const promptSimulador = `Você é o Arquiteto Educacional Sênior do TrilhaTech.
Com base nos slides das aulas (${encontro.aulasStr}) do módulo "${encontro.modulo}", construa um **Laboratório Prático em Abas (Simulador Interativo com 2 Painéis por Aula)** para rodar no CodePen!

SLIDES E CONTEÚDO DAS AULAS:
${slidesTextos.join("\n\n")}

SIGA RIGOROSAMENTE ESTA ARQUITETURA DE REFERÊNCIA:
1. **HTML (sem <html>/<head>/<body>):**
   - \`.app-container\` com \`header\` escuro (\`#0f172a\`), \`h1\`, \`nav.tabs-nav\` com 2 botões (\`.tab-btn.active\` para a 1ª aula/bloco e \`.tab-btn\` para a 2ª aula/bloco) e \`p#header-subtitulo\`.
   - Duas \`<section>\` (\`.modulo-ativo\` e \`.modulo-oculto\`), cada uma com \`.grid-2-cols\` contendo 2 \`.panel-card\` (borda superior colorida \`.border-orange\`, \`.border-blue\`, \`.border-purple\`, \`.border-emerald\`).
   - Dentro de cada \`.panel-card\`: \`.panel-head\` (h2 + \`.badge-tag\`), área de visualização ao vivo (ex: pílulas/esteira/inspetor/preview), grupo de botões interativos (\`.btn-group\` com \`strong\` + \`small\`), \`.feedback-box\` explicando o resultado de cada clique, e abaixo das 2 colunas um \`.codigo-container\` (\`<pre><code>\`) que atualiza o código exibido a cada clique!
2. **CSS:** Fundo claro \`#f1f5f9\`, container branco arredondado, cards com borda superior colorida, áreas de simulação escuras \`#1e293b\`/\`#0f172a\` com alto contraste e responsivo (\`@media (max-width: 950px)\`).
3. **JS:** \`trocarAula()\`, funções interativas para cada botão atualizando a visualização ao vivo, a \`.feedback-box\` com explicação didática (incluindo pegadinhas comuns!) e o bloco de código, mais inicialização automática no final.

RETORNE ESTRITAMENTE UM JSON VÁLIDO:
{
  "titulo": "Laboratório Prático: Aulas ${encontro.aulasStr} (${encontro.modulo})",
  "explicacao": "Resumo em 2 frases do simulador.",
  "html": "HTML completo da aba HTML do CodePen",
  "css": "CSS completo da aba CSS do CodePen",
  "js": "JS completo da aba JS do CodePen",
  "roteiroSala": "Roteiro rápido de apresentação em sala explicando cada painel e botão"
}`;

      const textoResp = await gerarComFallback(
        ai,
        modeloLab === "simulador_abas" ? promptSimulador : promptMindmap,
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
