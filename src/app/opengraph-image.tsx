import { gerarOgImageResponse, OG_SIZE } from "@/src/lib/ogTemplate";

export const runtime = "nodejs";
export const alt = "Trilha Tech | Plataforma Educacional Gamificada";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return gerarOgImageResponse({
    badge: "PROJETO FLORESCENDO TALENTOS",
    titulo: "Trilha Tech • Programação Web Gamificada",
    subtitulo:
      "Plataforma educacional com missões, XP, duelos, ranking em tempo real e certificações oficiais.",
    tags: ["Missões & XP", "Ranking & Duelos", "Certificados PFT"],
    accentHex: "#f97316",
    rotaLabel: "painel-erem.vercel.app",
  });
}
