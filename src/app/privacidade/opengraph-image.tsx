import { gerarOgImageResponse, OG_SIZE } from "@/src/lib/ogTemplate";

export const runtime = "nodejs";
export const alt = "Política de Privacidade & LGPD | Trilha Tech";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return gerarOgImageResponse({
    badge: "CONFORMIDADE LGPD • LEI 13.709/2018",
    titulo: "Política de Privacidade & Proteção de Dados",
    subtitulo:
      "Transparência, finalidade exclusivamente educacional e proteção de estudantes no Portal Trilha Tech.",
    tags: ["Uso Pedagógico", "Proteção de Menores", "Direitos do Titular"],
    accentHex: "#10b981",
    rotaLabel: "/privacidade",
  });
}
