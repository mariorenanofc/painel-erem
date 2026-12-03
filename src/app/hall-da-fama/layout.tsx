import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Hall da Fama & Wrapped 2026 | Trilha Tech",
  description:
    "Santuário oficial dos formandos e Retrospectiva 2026 com placar coletivo, batalha de turmas e Top 3 por categoria (protegido pela LGPD).",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Hall da Fama & Wrapped 2026 | Trilha Tech",
    description:
      "Veja os recordes da temporada 2026, a batalha 1º Ano vs 2º Ano e os projetos em destaque.",
    url: "https://painel-erem.vercel.app/hall-da-fama",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Hall da Fama & Wrapped 2026 | Trilha Tech",
    description:
      "Recordes reais da temporada 2026 e santuário de formandos da Trilha Tech.",
  },
};

export default function HallDaFamaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
