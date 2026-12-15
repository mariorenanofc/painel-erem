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
import type { CertificadoPFT, MemorialFormatura } from "@/src/types";

const CONTA_MESTRE = "1234567";

function extrairFolderId(input: string): string {
  const s = input.trim();
  if (!s) return "";
  const match = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  const idParam = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam && idParam[1]) return idParam[1];
  return s.replace(/[^a-zA-Z0-9_-]/g, "");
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

interface PdfEncontrado {
  id: string;
  nomeArquivo: string;
  modulo: string;
}

async function listarPdfsRecursivo(
  drive: drive_v3.Drive,
  folderId: string,
  moduloAtual: string,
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
        if (profundidade < 2) {
          const subPdfs = await listarPdfsRecursivo(
            drive,
            file.id,
            file.name.trim(),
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
      folderId?: string;
      anoLetivo?: number;
    };

    const cfgGeral = (await loadFirestoreConfiguracoes(dbAdmin)) as Record<string, unknown> | null;
    const rawFolder =
      String(body.folderId || "").trim() ||
      String(cfgGeral?.DRIVE_CERTIFICADOS_FOLDER_ID || "").trim();

    const folderId = extrairFolderId(rawFolder);
    if (!folderId) {
      return NextResponse.json(
        {
          status: "erro",
          mensagem:
            "Informe o Link ou ID da pasta de Certificados do Google Drive antes de sincronizar.",
        },
        { status: 400 }
      );
    }

    const anoLetivoConfig = Number(cfgGeral?.ANO_LETIVO_ATUAL) || new Date().getFullYear();
    const anoAlvo =
      Number(body.anoLetivo) ||
      Number(cfgGeral?.ANO_CERTIFICADOS_ALVO) ||
      anoLetivoConfig;

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

    if (!clientId || !clientSecret || !refreshToken) {
      return NextResponse.json(
        {
          status: "erro",
          mensagem: "Credenciais OAuth do Google (Drive) ausentes no servidor.",
        },
        { status: 500 }
      );
    }

    const auth = new google.auth.OAuth2(clientId, clientSecret);
    auth.setCredentials({ refresh_token: refreshToken });
    const drive = google.drive({ version: "v3", auth });

    // 1. Varrer pasta e subpastas no Google Drive
    const pdfs = await listarPdfsRecursivo(drive, folderId, `Certificação PFT ${anoAlvo}`);
    if (pdfs.length === 0) {
      return NextResponse.json({
        status: "sucesso",
        mensagem: "Nenhum arquivo PDF encontrado na pasta informada.",
        resumo: {
          totalPdfs: 0,
          alunosAtualizados: 0,
          novosCertificados: 0,
          naoAssociados: [],
        },
      });
    }

    // 2. Carregar apenas alunos elegíveis do ano letivo alvo (não mistura turmas de anos distintos)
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

    // 3. Associar cada PDF ao estudante correspondente
    const alteracoesPorAluno = new Map<string, CertificadoPFT[]>();
    const naoAssociados: string[] = [];
    let novosCertificados = 0;
    const agoraIso = new Date().toISOString();

    for (const pdf of pdfs) {
      const tokensPdf = new Set(getTokensNome(pdf.nomeArquivo.replace(/\.pdf$/i, "")));
      if (tokensPdf.size === 0) {
        naoAssociados.push(pdf.nomeArquivo);
        continue;
      }

      let melhorAluno: AlunoElegivel | null = null;
      let melhorScore = 0;

      for (const al of elegiveis) {
        let acertos = 0;
        for (const t of al.tokens) {
          if (tokensPdf.has(t)) acertos += 1;
        }
        const minimoExigido = al.tokens.length >= 2 ? 2 : 1;
        if (acertos >= minimoExigido && acertos > melhorScore) {
          melhorScore = acertos;
          melhorAluno = al;
        }
      }

      if (!melhorAluno) {
        naoAssociados.push(pdf.nomeArquivo);
        continue;
      }

      const listaAtual =
        alteracoesPorAluno.get(melhorAluno.matricula) || [...melhorAluno.certificadosAtuais];

      if (listaAtual.some((c) => c.id === pdf.id)) {
        continue;
      }

      listaAtual.push({
        id: pdf.id,
        modulo: pdf.modulo,
        titulo: `Certificado • ${pdf.modulo}`,
        arquivoNome: pdf.nomeArquivo,
        urlPreview: `https://drive.google.com/file/d/${pdf.id}/preview`,
        urlDownload: `https://drive.google.com/uc?export=download&id=${pdf.id}`,
        dataImportacao: agoraIso,
      });

      alteracoesPorAluno.set(melhorAluno.matricula, listaAtual);
      novosCertificados += 1;
    }

    // 4. Persistir apenas certificadosPFT (zero toque em XP, nível ou Ranking)
    const agoraTs = Date.now();
    const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];

    alteracoesPorAluno.forEach((listaAtualizada, mat) => {
      ops.push((b) => {
        b.set(
          dbAdmin.collection("alunos").doc(mat),
          { certificadosPFT: listaAtualizada, lastUpdated: agoraTs },
          { merge: true }
        );
        b.set(
          dbAdmin.collection("portal_views").doc(mat),
          { certificadosPFT: listaAtualizada, lastUpdated: agoraTs },
          { merge: true }
        );
      });
    });

    for (let i = 0; i < ops.length; i += 400) {
      const batch = dbAdmin.batch();
      ops.slice(i, i + 400).forEach((fn) => fn(batch));
      await batch.commit();
    }

    alteracoesPorAluno.forEach((_, mat) => invalidatePortalCache(mat));
    if (alteracoesPorAluno.size > 0) {
      invalidateAdminAlunosCache();
    }

    return NextResponse.json({
      status: "sucesso",
      mensagem:
        novosCertificados > 0
          ? `${novosCertificados} novo(s) certificado(s) vinculados em ${alteracoesPorAluno.size} estudante(s) de ${anoAlvo}!`
          : `Pasta verificada (${pdfs.length} PDFs). Todos os certificados elegíveis de ${anoAlvo} já estavam vinculados.`,
      resumo: {
        anoAlvo,
        totalPdfs: pdfs.length,
        alunosAtualizados: alteracoesPorAluno.size,
        novosCertificados,
        naoAssociados: naoAssociados.slice(0, 20),
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error("[Sincronizar Certificados Drive API] Erro:", err.message);
    return NextResponse.json({ status: "erro", mensagem: err.message }, { status: 500 });
  }
}
