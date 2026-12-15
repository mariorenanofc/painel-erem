export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { google, drive_v3 } from "googleapis";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import {
  invalidateAdminAlunosCache,
  invalidatePortalCache,
  loadFirestoreConfiguracoes,
} from "@/src/lib/cache";
import { emitirNotificacaoAluno } from "@/src/lib/notificacoesEngine";
import type { CertificadoPFT, MemorialFormatura } from "@/src/types";

const CONTA_MESTRE = "1234567";

type ModoSincronizacao = "validar" | "simular" | "sincronizar" | "vincular_manual";

interface PdfEncontrado {
  id: string;
  nomeArquivo: string;
  modulo: string;
}

interface PdfNaoAssociado {
  id: string;
  nomeArquivo: string;
  modulo: string;
  motivo: string;
  urlPreview: string;
}

function extrairFolderIdComDiagnostico(input: string): {
  folderId: string;
  erro?: string;
  passos?: string[];
} {
  const s = input.trim();
  if (!s) {
    return {
      folderId: "",
      erro: "Nenhum link ou ID de pasta foi informado.",
      passos: [
        "1. Abra o Google Drive e entre na pasta raiz onde ficam os certificados.",
        "2. Copie o link da barra de endereços (ex: https://drive.google.com/drive/folders/1AbC...).",
        "3. Cole o link no campo 'Pasta de Certificados' e clique em Validar Pasta.",
      ],
    };
  }

  if (s.includes("/file/d/") || s.includes("/document/d/") || s.includes("/spreadsheets/d/")) {
    return {
      folderId: "",
      erro: "Você colou o link de um arquivo individual, e não de uma pasta do Google Drive.",
      passos: [
        "1. No Google Drive, volte para a pasta que contém os certificados.",
        "2. Clique com o botão direito na pasta > Compartilhar > Copiar link.",
        "3. Confirme que o link contém '/folders/' no endereço antes de colar aqui.",
      ],
    };
  }

  const match = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return { folderId: match[1] };

  const idParam = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam && idParam[1]) return { folderId: idParam[1] };

  if (s.startsWith("http://") || s.startsWith("https://")) {
    return {
      folderId: "",
      erro: "Link do Google Drive em formato não reconhecido.",
      passos: [
        "1. Abra a pasta no Google Drive pelo navegador.",
        "2. Copie o endereço completo contendo '/drive/folders/ID_DA_PASTA'.",
        "3. Cole novamente aqui e clique em Validar Pasta.",
      ],
    };
  }

  const limpo = s.replace(/[^a-zA-Z0-9_-]/g, "");
  if (limpo.length < 10) {
    return {
      folderId: "",
      erro: "O ID informado é muito curto para ser uma pasta válida do Google Drive.",
      passos: [
        "1. Verifique se copiou o ID completo da pasta (geralmente 28 a 44 caracteres).",
        "2. Você também pode colar a URL inteira da pasta do Google Drive.",
      ],
    };
  }

  return { folderId: limpo };
}

function diagnosticarErroDrive(error: unknown): { mensagem: string; passos: string[] } {
  const errObj = error as { code?: number; status?: number; message?: string };
  const code = Number(errObj?.code || errObj?.status || 0);
  const msg = String(errObj?.message || "Falha ao acessar o Google Drive.");

  if (code === 403 || msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("forbidden")) {
    return {
      mensagem: "Sem permissão para acessar esta pasta no Google Drive (Erro 403).",
      passos: [
        "1. Abra a pasta no Google Drive usando a conta proprietária.",
        "2. Clique em 'Compartilhar' e adicione a conta Google conectada às credenciais OAuth do portal como 'Leitor'.",
        "3. Se a pasta estiver em um Drive Compartilhado, confirme que a conta tem acesso ao Drive.",
        "4. Clique em 'Validar Pasta' novamente.",
      ],
    };
  }

  if (code === 404 || msg.toLowerCase().includes("not found")) {
    return {
      mensagem: "Pasta não encontrada no Google Drive (Erro 404).",
      passos: [
        "1. Confira se o link/ID da pasta foi copiado sem cortes no final.",
        "2. Verifique se a pasta não foi movida para a Lixeira no Google Drive.",
        "3. Confirme se a pasta está compartilhada com a conta Google vinculada ao portal.",
      ],
    };
  }

  if (code === 401 || msg.toLowerCase().includes("invalid_grant") || msg.toLowerCase().includes("unauthorized")) {
    return {
      mensagem: "Sessão OAuth do Google Drive expirada ou revogada (Erro 401).",
      passos: [
        "1. Verifique as variáveis GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e GOOGLE_REFRESH_TOKEN no servidor.",
        "2. Gere um novo Refresh Token com escopo de leitura do Drive se necessário.",
      ],
    };
  }

  return {
    mensagem: `Erro ao consultar o Google Drive: ${msg}`,
    passos: [
      "1. Confira sua conexão e tente clicar em 'Validar Pasta' novamente.",
      "2. Verifique se o link pertence a uma pasta do Google Drive acessível pela conta conectada.",
    ],
  };
}

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTokensNome(nome: string): string[] {
  const stopWords = new Set(["da", "de", "do", "das", "dos", "e", "certificado", "pft", "pdf"]);
  return normalizarTexto(nome)
    .split(" ")
    .filter((t) => t.length >= 2 && !stopWords.has(t));
}

async function listarPdfsRecursivo(
  drive: drive_v3.Drive,
  folderId: string,
  moduloAtual: string,
  statsSubpastas: Set<string>,
  profundidade = 0
): Promise<PdfEncontrado[]> {
  const resultados: PdfEncontrado[] = [];
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType)",
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    const files = res.data.files || [];
    for (const file of files) {
      if (!file.id || !file.name) continue;
      if (file.mimeType === "application/vnd.google-apps.folder") {
        statsSubpastas.add(file.name.trim());
        if (profundidade < 2) {
          const subPdfs = await listarPdfsRecursivo(
            drive,
            file.id,
            file.name.trim(),
            statsSubpastas,
            profundidade + 1
          );
          resultados.push(...subPdfs);
        }
      } else if (
        file.mimeType === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
      ) {
        resultados.push({
          id: file.id,
          nomeArquivo: file.name,
          modulo: moduloAtual,
        });
      }
    }

    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);

  return resultados;
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("tutor_session");
    if (!sessionCookie || sessionCookie.value !== "active") {
      return NextResponse.json(
        { status: "erro", mensagem: "Acesso negado. Faça login como Tutor." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      modo?: ModoSincronizacao;
      folderId?: string;
      anoLetivo?: number;
      matricula?: string;
      pdf?: { id?: string; nomeArquivo?: string; modulo?: string };
    };

    const modo: ModoSincronizacao = body.modo || "sincronizar";
    const cfgGeral = (await loadFirestoreConfiguracoes(dbAdmin)) as Record<string, unknown> | null;
    const anoLetivoConfig = Number(cfgGeral?.ANO_LETIVO_ATUAL) || new Date().getFullYear();
    const anoAlvo =
      Number(body.anoLetivo) ||
      Number(cfgGeral?.ANO_CERTIFICADOS_ALVO) ||
      anoLetivoConfig;

    // =========================================================================
    // MODO: VÍNCULO MANUAL DE PDF PENDENTE
    // =========================================================================
    if (modo === "vincular_manual") {
      const mat = String(body.matricula || "").trim();
      const pdfId = String(body.pdf?.id || "").trim();
      const nomeArquivo = String(body.pdf?.nomeArquivo || "Certificado.pdf").trim();
      const modulo = String(body.pdf?.modulo || `Certificação PFT ${anoAlvo}`).trim();

      if (!mat || !pdfId) {
        return NextResponse.json(
          { status: "erro", mensagem: "Selecione o estudante e o certificado para vincular." },
          { status: 400 }
        );
      }

      const alunoDoc = await dbAdmin.collection("alunos").doc(mat).get();
      if (!alunoDoc.exists) {
        return NextResponse.json(
          { status: "erro", mensagem: "Estudante não encontrado no banco de dados." },
          { status: 404 }
        );
      }

      const d = alunoDoc.data() || {};
      const atuais = Array.isArray(d.certificadosPFT) ? (d.certificadosPFT as CertificadoPFT[]) : [];
      if (atuais.some((c) => c.id === pdfId)) {
        return NextResponse.json({
          status: "sucesso",
          mensagem: "Este certificado já estava vinculado ao estudante selecionado.",
        });
      }

      const novoCert: CertificadoPFT = {
        id: pdfId,
        modulo,
        titulo: `Certificado • ${modulo}`,
        arquivoNome: nomeArquivo,
        urlPreview: `https://drive.google.com/file/d/${pdfId}/preview`,
        urlDownload: `https://drive.google.com/uc?export=download&id=${pdfId}`,
        dataImportacao: new Date().toISOString(),
      };
      const atualizada = [...atuais, novoCert];
      const agoraTs = Date.now();

      await Promise.all([
        dbAdmin
          .collection("alunos")
          .doc(mat)
          .set({ certificadosPFT: atualizada, lastUpdated: agoraTs }, { merge: true }),
        dbAdmin
          .collection("portal_views")
          .doc(mat)
          .set({ certificadosPFT: atualizada, lastUpdated: agoraTs }, { merge: true }),
      ]);

      await emitirNotificacaoAluno({
        matricula: mat,
        categoria: "xp_badge",
        idUnico: `CERT-${pdfId}`,
        mensagem: `🎓 Novo certificado oficial disponível: ${modulo}!`,
        xp: 0,
        tipo: "CONQUISTA",
        tituloPush: "🎓 Novo Certificado Oficial PFT!",
        linkAcao: "/portal",
      });

      invalidatePortalCache(mat);
      invalidateAdminAlunosCache();

      return NextResponse.json({
        status: "sucesso",
        mensagem: `Certificado "${modulo}" vinculado a ${String(d.nome || mat)} com sucesso!`,
      });
    }

    // =========================================================================
    // VALIDAÇÃO PRÉVIA DO LINK / ID DA PASTA DO GOOGLE DRIVE
    // =========================================================================
    const rawFolder =
      String(body.folderId || "").trim() ||
      String(cfgGeral?.DRIVE_CERTIFICADOS_FOLDER_ID || "").trim();

    const parsed = extrairFolderIdComDiagnostico(rawFolder);
    if (!parsed.folderId) {
      return NextResponse.json(
        {
          status: "erro",
          mensagem: parsed.erro || "Link da pasta inválido.",
          passosResolucao: parsed.passos || [],
        },
        { status: 400 }
      );
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

    if (!clientId || !clientSecret || !refreshToken) {
      return NextResponse.json(
        {
          status: "erro",
          mensagem: "Credenciais OAuth do Google (Drive) ausentes no servidor.",
          passosResolucao: [
            "1. Configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e GOOGLE_REFRESH_TOKEN nas variáveis de ambiente.",
          ],
        },
        { status: 500 }
      );
    }

    const auth = new google.auth.OAuth2(clientId, clientSecret);
    auth.setCredentials({ refresh_token: refreshToken });
    const drive = google.drive({ version: "v3", auth });

    let nomePastaDrive = `Pasta ${parsed.folderId}`;
    try {
      const meta = await drive.files.get({
        fileId: parsed.folderId,
        fields: "id, name, mimeType",
        supportsAllDrives: true,
      });
      if (meta.data.mimeType !== "application/vnd.google-apps.folder") {
        return NextResponse.json(
          {
            status: "erro",
            mensagem: `O item "${meta.data.name || parsed.folderId}" não é uma pasta do Google Drive.`,
            passosResolucao: [
              "1. Abra a pasta principal onde ficam os certificados.",
              "2. Copie o link da pasta (não de um PDF ou planilha) e cole aqui.",
            ],
          },
          { status: 400 }
        );
      }
      nomePastaDrive = meta.data.name || nomePastaDrive;
    } catch (driveErr: unknown) {
      const diag = diagnosticarErroDrive(driveErr);
      return NextResponse.json(
        {
          status: "erro",
          mensagem: diag.mensagem,
          passosResolucao: diag.passos,
        },
        { status: 400 }
      );
    }

    const subpastasSet = new Set<string>();
    const pdfs = await listarPdfsRecursivo(
      drive,
      parsed.folderId,
      `Certificação PFT ${anoAlvo}`,
      subpastasSet
    );

    if (modo === "validar") {
      return NextResponse.json({
        status: "sucesso",
        mensagem: `Pasta "${nomePastaDrive}" validada com sucesso! (${pdfs.length} PDF(s) em ${subpastasSet.size} subpasta(s)).`,
        validacao: {
          folderId: parsed.folderId,
          nomePasta: nomePastaDrive,
          totalPdfs: pdfs.length,
          totalSubpastas: subpastasSet.size,
          subpastas: Array.from(subpastasSet),
        },
      });
    }

    if (pdfs.length === 0) {
      return NextResponse.json({
        status: "sucesso",
        mensagem: `A pasta "${nomePastaDrive}" foi acessada, mas nenhum PDF foi encontrado dentro dela.`,
        validacao: {
          folderId: parsed.folderId,
          nomePasta: nomePastaDrive,
          totalPdfs: 0,
          totalSubpastas: subpastasSet.size,
          subpastas: Array.from(subpastasSet),
        },
        resumo: {
          anoAlvo,
          dryRun: modo === "simular",
          totalPdfs: 0,
          alunosAtualizados: 0,
          novosCertificados: 0,
          jaVinculados: 0,
          naoAssociados: [] as PdfNaoAssociado[],
          alunosElegiveis: [] as Array<{ matricula: string; nome: string }>,
        },
      });
    }

    // 2. Carregar apenas alunos elegíveis do ano letivo alvo
    const alunosSnap = await dbAdmin
      .collection("alunos")
      .where("statusTrilha", "in", ["ativo", "Ativo", "veterano", "Veterano"])
      .get();

    interface AlunoElegivel {
      matricula: string;
      nome: string;
      tokens: string[];
      certificadosAtuais: CertificadoPFT[];
    }

    const elegiveis: AlunoElegivel[] = [];
    alunosSnap.forEach((doc) => {
      if (doc.id === CONTA_MESTRE) return;
      const d = doc.data();
      const statusLower = String(d.statusTrilha || "").trim().toLowerCase();
      const memorial = (d.memorialFormatura || {}) as Partial<MemorialFormatura>;
      const historico = Array.isArray(d.historicoAnual)
        ? (d.historicoAnual as Array<{ ano?: number }>)
        : [];

      const pertenceAoAno =
        (statusLower === "ativo" && anoAlvo === anoLetivoConfig) ||
        Number(memorial.anoFormacao) === anoAlvo ||
        historico.some((h) => Number(h.ano) === anoAlvo);

      if (!pertenceAoAno) return;

      const nome = String(d.nome || "").trim();
      const tokens = getTokensNome(nome);
      if (tokens.length === 0) return;

      const certs = Array.isArray(d.certificadosPFT)
        ? (d.certificadosPFT as CertificadoPFT[])
        : [];

      elegiveis.push({
        matricula: doc.id,
        nome,
        tokens,
        certificadosAtuais: certs,
      });
    });

    // 3. Cruzar PDFs com alunos elegíveis (com detector de empate)
    const alteracoesPorAluno = new Map<string, { lista: CertificadoPFT[]; modulosNovos: string[] }>();
    const naoAssociados: PdfNaoAssociado[] = [];
    let novosCertificados = 0;
    let jaVinculados = 0;
    const agoraIso = new Date().toISOString();

    for (const pdf of pdfs) {
      const urlPreview = `https://drive.google.com/file/d/${pdf.id}/preview`;
      const tokensPdf = new Set(getTokensNome(pdf.nomeArquivo.replace(/\.pdf$/i, "")));
      if (tokensPdf.size === 0) {
        naoAssociados.push({
          id: pdf.id,
          nomeArquivo: pdf.nomeArquivo,
          modulo: pdf.modulo,
          motivo: "Nome do arquivo sem palavras identificáveis para aluno.",
          urlPreview,
        });
        continue;
      }

      let melhorScore = 0;
      let empatados: AlunoElegivel[] = [];

      for (const al of elegiveis) {
        let acertos = 0;
        for (const t of al.tokens) {
          if (tokensPdf.has(t)) acertos += 1;
        }
        const minimoExigido = al.tokens.length >= 2 ? 2 : 1;
        if (acertos >= minimoExigido) {
          if (acertos > melhorScore) {
            melhorScore = acertos;
            empatados = [al];
          } else if (acertos === melhorScore) {
            empatados.push(al);
          }
        }
      }

      if (empatados.length === 0) {
        naoAssociados.push({
          id: pdf.id,
          nomeArquivo: pdf.nomeArquivo,
          modulo: pdf.modulo,
          motivo: `Sem correspondência (mín. 2 nomes iguais) entre alunos de ${anoAlvo}.`,
          urlPreview,
        });
        continue;
      }

      if (empatados.length > 1) {
        naoAssociados.push({
          id: pdf.id,
          nomeArquivo: pdf.nomeArquivo,
          modulo: pdf.modulo,
          motivo: `Empate entre ${empatados.length} alunos (${empatados.map((e) => e.nome.split(" ").slice(0, 2).join(" ")).join(" / ")}).`,
          urlPreview,
        });
        continue;
      }

      const alunoMatch = empatados[0];
      const atualRegistro = alteracoesPorAluno.get(alunoMatch.matricula) || {
        lista: [...alunoMatch.certificadosAtuais],
        modulosNovos: [],
      };

      if (atualRegistro.lista.some((c) => c.id === pdf.id)) {
        jaVinculados += 1;
        continue;
      }

      atualRegistro.lista.push({
        id: pdf.id,
        modulo: pdf.modulo,
        titulo: `Certificado • ${pdf.modulo}`,
        arquivoNome: pdf.nomeArquivo,
        urlPreview,
        urlDownload: `https://drive.google.com/uc?export=download&id=${pdf.id}`,
        dataImportacao: agoraIso,
      });
      atualRegistro.modulosNovos.push(pdf.modulo);

      alteracoesPorAluno.set(alunoMatch.matricula, atualRegistro);
      novosCertificados += 1;
    }

    const alunosElegiveisResumo = [...elegiveis]
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map((a) => ({ matricula: a.matricula, nome: a.nome }));

    if (modo === "simular") {
      return NextResponse.json({
        status: "sucesso",
        mensagem: `Simulação em "${nomePastaDrive}": ${novosCertificados} novo(s) certificado(s) seriam vinculados a ${alteracoesPorAluno.size} estudante(s) de ${anoAlvo}.`,
        validacao: {
          folderId: parsed.folderId,
          nomePasta: nomePastaDrive,
          totalPdfs: pdfs.length,
          totalSubpastas: subpastasSet.size,
          subpastas: Array.from(subpastasSet),
        },
        resumo: {
          anoAlvo,
          dryRun: true,
          totalPdfs: pdfs.length,
          alunosAtualizados: alteracoesPorAluno.size,
          novosCertificados,
          jaVinculados,
          naoAssociados,
          alunosElegiveis: alunosElegiveisResumo,
        },
      });
    }

    // 4. Persistir apenas certificadosPFT + notificar aluno sobre novos certificados
    const agoraTs = Date.now();
    const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];

    alteracoesPorAluno.forEach((reg, mat) => {
      ops.push((b) => {
        b.set(
          dbAdmin.collection("alunos").doc(mat),
          { certificadosPFT: reg.lista, lastUpdated: agoraTs },
          { merge: true }
        );
        b.set(
          dbAdmin.collection("portal_views").doc(mat),
          { certificadosPFT: reg.lista, lastUpdated: agoraTs },
          { merge: true }
        );
      });
    });

    for (let i = 0; i < ops.length; i += 400) {
      const batch = dbAdmin.batch();
      ops.slice(i, i + 400).forEach((fn) => fn(batch));
      await batch.commit();
    }

    await Promise.all(
      Array.from(alteracoesPorAluno.entries()).map(([mat, reg]) =>
        emitirNotificacaoAluno({
          matricula: mat,
          categoria: "xp_badge",
          idUnico: `CERT-SYNC-${agoraTs}-${mat}`,
          mensagem:
            reg.modulosNovos.length === 1
              ? `🎓 Novo certificado oficial disponível: ${reg.modulosNovos[0]}!`
              : `🎓 ${reg.modulosNovos.length} novos certificados oficiais disponíveis no seu Portal!`,
          xp: 0,
          tipo: "CONQUISTA",
          tituloPush: "🎓 Certificados Oficiais PFT!",
          linkAcao: "/portal",
        })
      )
    );

    alteracoesPorAluno.forEach((_, mat) => invalidatePortalCache(mat));
    if (alteracoesPorAluno.size > 0) {
      invalidateAdminAlunosCache();
    }

    return NextResponse.json({
      status: "sucesso",
      mensagem:
        novosCertificados > 0
          ? `${novosCertificados} novo(s) certificado(s) vinculados em ${alteracoesPorAluno.size} estudante(s) de ${anoAlvo}!`
          : `Pasta "${nomePastaDrive}" verificada (${pdfs.length} PDFs). ${jaVinculados} já vinculados.`,
      validacao: {
        folderId: parsed.folderId,
        nomePasta: nomePastaDrive,
        totalPdfs: pdfs.length,
        totalSubpastas: subpastasSet.size,
        subpastas: Array.from(subpastasSet),
      },
      resumo: {
        anoAlvo,
        dryRun: false,
        totalPdfs: pdfs.length,
        alunosAtualizados: alteracoesPorAluno.size,
        novosCertificados,
        jaVinculados,
        naoAssociados,
        alunosElegiveis: alunosElegiveisResumo,
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error("[Sincronizar Certificados Drive API] Erro:", err.message);
    return NextResponse.json({ status: "erro", mensagem: err.message }, { status: 500 });
  }
}
