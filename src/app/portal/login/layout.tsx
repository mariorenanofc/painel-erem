import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Entrar no Portal do Aluno | Trilha Tech",
  description:
    "Acesse sua conta de estudante na Trilha Tech com matrícula e data de nascimento para acompanhar missões, XP e ranking.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Portal do Aluno • Trilha Tech",
    description:
      "Entre com sua matrícula para acessar suas missões, XP, badges e ranking.",
    url: "https://painel-erem.vercel.app/portal/login",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Portal do Aluno • Trilha Tech",
    description:
      "Acesso do estudante às missões, XP, badges e ranking da Trilha Tech.",
  },
};

export default function PortalLoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
