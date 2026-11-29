import { google, sheets_v4 } from "googleapis";
import JSZip from "jszip";
import { dbAdmin } from "./firebaseAdmin";
import { loadFirestoreConfiguracoes } from "./cache";
import type { EncontroCronograma } from "@/src/types";

const DEFAULT_CRONOGRAMA_ID = "1l3B3xa9CKB1PK33WPqWSv_0OMzdooAo_PJBCj8skk08";
const DEFAULT_MATRIZ_ID = "19h6QLT4ep2RvDI_OFsx2RUcNeEYiNYeVJPviL_n29ls";
const DEFAULT_ABA_CRONOGRAMA = "Turmas EM 06-04";

export interface AulaMatrizInfo {
  numeroAula: number;
  objetoConhecimento: string;
  habilidades: string;
  conteudos: string;
  oeds: string;
  slideUrl: string;
  desafioUrl: string;
  miniprojetoUrl: string;
}

function getGoogleOAuth() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.replace(/^["']|["']$/g, "").trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.replace(/^["']|["']$/g, "").trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.replace(/^["']|["']$/g, "").trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Credenciais OAuth do Google ausentes no servidor.");
  }

  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });
  return auth;
}

export async function getPlanilhasConfig(): Promise<{
  cronogramaId: string;
  matrizId: string;
  abaCronograma: string;
}> {
  const cfg = await loadFirestoreConfiguracoes(dbAdmin);
  return {
    cronogramaId: String(cfg.PLANILHA_CRONOGRAMA_ID || DEFAULT_CRONOGRAMA_ID).trim(),
    matrizId: String(cfg.PLANILHA_MATRIZ_ID || DEFAULT_MATRIZ_ID).trim(),
    abaCronograma: String(cfg.ABA_CRONOGRAMA_EM || DEFAULT_ABA_CRONOGRAMA).trim(),
  };
}

function parseNumerosAulas(raw: string): number[] {
  const matches = raw.match(/\d+/g);
  if (!matches) return [];
  return matches.map((n) => Number(n)).filter((n) => !Number.isNaN(n) && n > 0);
}

function extrairAulaMiniprojeto(metodologia: string, aulasNumeros: number[]): number | undefined {
  const lower = metodologia.toLowerCase();
  if (!lower.includes("miniprojeto")) return undefined;

  const match = metodologia.match(/miniprojeto[\s\S]{0,40}?aula\s*(\d+)/i);
  if (match && match[1]) {
    const num = Number(match[1]);
    if (!Number.isNaN(num)) return num;
  }
  return aulasNumeros[0];
}

export async function listarEncontrosCronograma(): Promise<EncontroCronograma[]> {
  const auth = getGoogleOAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const { cronogramaId, abaCronograma } = await getPlanilhasConfig();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: cronogramaId,
    range: `'${abaCronograma}'!A1:H500`,
  });

  const rows = (res.data.values || []) as string[][];
  const encontros: EncontroCronograma[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const data = String(row[0] || "").trim();
    const diaSemana = String(row[1] || "").trim();
    const turma = String(row[2] || "").trim();
    const aulasStr = String(row[3] || "").trim();
    const modulo = String(row[4] || "").trim();
    const observacao = String(row[5] || "").trim();
    const metodologia = String(row[6] || "").trim();

    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(data)) continue;
    if (!turma || (!turma.includes("1") && !turma.includes("2"))) continue;

    const aulasNumeros = parseNumerosAulas(aulasStr);
    if (aulasNumeros.length === 0) continue;

    const temMiniprojeto = metodologia.toLowerCase().includes("miniprojeto");
    const aulaMiniprojeto = extrairAulaMiniprojeto(metodologia, aulasNumeros);
    const turmaSlug = turma.includes("1") ? "1ano" : "2ano";

    encontros.push({
      id: `${data.replace(/\//g, "-")}_${turmaSlug}`,
      data,
      diaSemana,
      turma,
      aulasStr,
      aulasNumeros,
      modulo,
      observacao,
      metodologia,
      temMiniprojeto,
      ...(aulaMiniprojeto !== undefined ? { aulaMiniprojeto } : {}),
    });
  }

  return encontros;
}

export function resolverAbaMatriz(modulo: string): string {
  const m = modulo.toLowerCase();
  if (m.includes("javascript") || m.includes("js")) return "2. Javascript1";
  if (m.includes("html")) return "3. HTML";
  if (m.includes("css")) return "4.CSS";
  return "1. Lógica matemática e de programação";
}

function extrairHyperlinkCelula(cell: sheets_v4.Schema$CellData | undefined): string {
  if (!cell) return "";
  if (cell.hyperlink) return cell.hyperlink;
  if (Array.isArray(cell.textFormatRuns)) {
    for (const run of cell.textFormatRuns) {
      const uri = run.format?.link?.uri;
      if (uri) return uri;
    }
  }
  const formula = cell.userEnteredValue?.formulaValue;
  if (formula) {
    const m = formula.match(/HYPERLINK\("([^"]+)"/i);
    if (m && m[1]) return m[1];
  }
  return "";
}

export async function buscarAulasNaMatriz(
  modulo: string,
  numerosAulas: number[]
): Promise<AulaMatrizInfo[]> {
  const auth = getGoogleOAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const { matrizId } = await getPlanilhasConfig();
  const aba = resolverAbaMatriz(modulo);

  const res = await sheets.spreadsheets.get({
    spreadsheetId: matrizId,
    ranges: [`'${aba}'!A1:H150`],
    includeGridData: true,
  });

  const grid = res.data.sheets?.[0]?.data?.[0];
  const rowData = grid?.rowData || [];
  const alvoSet = new Set(numerosAulas);
  const encontradas: AulaMatrizInfo[] = [];

  for (const row of rowData) {
    const values = row.values || [];
    const aulaTexto = String(values[0]?.formattedValue || "").trim();
    const nums = parseNumerosAulas(aulaTexto);
    if (nums.length === 0) continue;

    const numAula = nums[0];
    if (!alvoSet.has(numAula)) continue;

    encontradas.push({
      numeroAula: numAula,
      objetoConhecimento: String(values[1]?.formattedValue || "").trim(),
      habilidades: String(values[2]?.formattedValue || "").trim(),
      conteudos: String(values[3]?.formattedValue || "").trim(),
      oeds: String(values[4]?.formattedValue || "").trim(),
      slideUrl: extrairHyperlinkCelula(values[5]),
      desafioUrl: extrairHyperlinkCelula(values[6]),
      miniprojetoUrl: extrairHyperlinkCelula(values[7]),
    });
  }

  return encontradas.sort((a, b) => a.numeroAula - b.numeroAula);
}

export function extrairDriveFileId(url: string): string | null {
  if (!url) return null;
  const matchD = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD && matchD[1]) return matchD[1];
  const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId && matchId[1]) return matchId[1];
  return null;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extrairTextoPptxXml(xml: string): string {
  const matches = xml.match(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g) || [];
  return matches
    .map((m) => decodeXmlEntities(m.replace(/<[^>]+>/g, "")).trim())
    .filter(Boolean)
    .join(" ");
}

function extrairTextoDocxXml(xml: string): string {
  const paragrafos = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [];
  const linhas: string[] = [];
  for (const p of paragrafos) {
    const runs = p.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
    const texto = runs
      .map((r) => decodeXmlEntities(r.replace(/<[^>]+>/g, "")))
      .join("")
      .trim();
    if (texto) linhas.push(texto);
  }
  return linhas.join("\n");
}

export async function extrairTextoArquivoDrive(url: string): Promise<string> {
  const fileId = extrairDriveFileId(url);
  if (!fileId) return "";

  try {
    const auth = getGoogleOAuth();
    const drive = google.drive({ version: "v3", auth });

    const meta = await drive.files.get({
      fileId,
      fields: "name,mimeType",
      supportsAllDrives: true,
    });

    const mimeType = String(meta.data.mimeType || "");

    if (mimeType.startsWith("application/vnd.google-apps.")) {
      const exported = await drive.files.export(
        { fileId, mimeType: "text/plain" },
        { responseType: "text" }
      );
      return String(exported.data || "").slice(0, 12000);
    }

    const media = await drive.files.get(
      { fileId, alt: "media", supportsAllDrives: true },
      { responseType: "arraybuffer" }
    );

    const buffer = Buffer.from(media.data as ArrayBuffer);
    const zip = await JSZip.loadAsync(buffer);

    if (mimeType.includes("presentation") || String(meta.data.name || "").endsWith(".pptx")) {
      const slideFiles = Object.keys(zip.files)
        .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
        .sort((a, b) => {
          const numA = Number(a.match(/slide(\d+)\.xml/)?.[1] || 0);
          const numB = Number(b.match(/slide(\d+)\.xml/)?.[1] || 0);
          return numA - numB;
        });

      const textos: string[] = [];
      for (const sFile of slideFiles) {
        const xml = await zip.files[sFile].async("string");
        const txt = extrairTextoPptxXml(xml);
        if (txt) {
          const num = sFile.match(/slide(\d+)\.xml/)?.[1] || "?";
          textos.push(`[Slide ${num}] ${txt}`);
        }
      }
      return textos.join("\n").slice(0, 14000);
    }

    if (mimeType.includes("wordprocessingml") || String(meta.data.name || "").endsWith(".docx")) {
      const docXml = zip.files["word/document.xml"];
      if (!docXml) return "";
      const xml = await docXml.async("string");
      return extrairTextoDocxXml(xml).slice(0, 12000);
    }

    return "";
  } catch (err: unknown) {
    console.error(`[PlanejamentoService] Erro ao extrair arquivo ${fileId}:`, err);
    return "";
  }
}
