import { gerarOgImageResponse, OG_SIZE } from "@/src/lib/ogTemplate";

export const runtime = "nodejs";
export const alt = "Acesso ao Portal do Aluno | Trilha Tech";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return gerarOgImageResponse({
    badge: "ACESSO DO ESTUDANTE",
    titulo: "Portal do Aluno • Trilha Tech",
    subtitulo:
      "Entre com sua matrícula para acompanhar missões, XP, ofensiva, badges e certificados.",
    tags: ["Login Rápido", "PWA Instalável", "Notificações Push"],
    accentHex: "#38bdf8",
    rotaLabel: "/portal/login",
  });
}
