import { gerarOgImageResponse, OG_SIZE } from "@/src/lib/ogTemplate";

export const runtime = "nodejs";
export const alt = "Hall da Fama & Wrapped 2026 | Trilha Tech";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return gerarOgImageResponse({
    badge: "SANTUÁRIO OFICIAL • LGPD",
    titulo: "Hall da Fama & Wrapped 2026",
    subtitulo:
      "Confira as lendas formadas, a batalha 1º Ano vs 2º Ano e os recordes reais da temporada.",
    tags: ["Lendas Formadas", "9 Rankings Top 3", "Batalha de Turmas"],
    accentHex: "#fbbf24",
    rotaLabel: "/hall-da-fama",
  });
}
