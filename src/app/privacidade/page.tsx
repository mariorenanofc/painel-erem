import Link from "next/link";

export const metadata = {
  title: "Política de Privacidade & LGPD | Portal Trilha Tech",
  description:
    "Diretrizes de proteção de dados pessoais (Lei nº 13.709/2018) e finalidade educacional do Portal Trilha Tech.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Política de Privacidade & LGPD | Portal Trilha Tech",
    description:
      "Transparência, proteção de menores e uso exclusivamente educacional dos dados no Trilha Tech.",
    url: "https://painel-erem.vercel.app/privacidade",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Política de Privacidade & LGPD | Portal Trilha Tech",
    description:
      "Conformidade com a LGPD (Lei nº 13.709/2018) no Portal Trilha Tech.",
  },
};

export default function PrivacidadePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 md:px-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              🛡️ Conformidade LGPD
            </span>
            <h1 className="text-2xl md:text-3xl font-black text-white mt-3">
              Política de Privacidade &amp; Proteção de Dados
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Portal Educacional Trilha Tech • Lei Geral de Proteção de Dados (Lei nº 13.709/2018)
            </p>
          </div>
          <Link
            href="/hall-da-fama"
            className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-amber-400/50 text-xs font-bold text-slate-200 whitespace-nowrap transition-colors"
          >
            ← Voltar
          </Link>
        </div>

        <section className="space-y-3 rounded-2xl bg-slate-900/70 border border-slate-800 p-6">
          <h2 className="text-base font-bold text-amber-300">
            1. Finalidade Exclusivamente Educacional
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Os dados tratados neste portal (nome escolar, turma, frequência, entregas de atividades,
            pontuação pedagógica gamificada e badges) são utilizados exclusivamente para
            acompanhamento acadêmico, engajamento estudantil e certificação dentro do projeto
            pedagógico Trilha Tech. Não há qualquer finalidade comercial ou compartilhamento com
            terceiros anunciantes.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl bg-slate-900/70 border border-slate-800 p-6">
          <h2 className="text-base font-bold text-amber-300">
            2. Proteção de Crianças e Adolescentes (Art. 14 da LGPD)
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Por padrão, visitantes externos não autenticados na escola visualizam apenas nomes
            abreviados e avatares anônimos por iniciais no Hall da Fama e nos Recordes da Temporada,
            sem exposição de matrícula escolar, e-mail, telefone ou data de nascimento. A exibição de
            foto e nome completo na vitrine pública depende de autorização explícita no perfil do
            estudante, com ciência de seus pais ou responsáveis legais quando menor de 18 anos.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl bg-slate-900/70 border border-slate-800 p-6">
          <h2 className="text-base font-bold text-amber-300">
            3. Segurança, Armazenamento &amp; Direitos dos Titulares
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Os registros são armazenados em infraestrutura protegida com controle de acesso por
            sessão e não são indexados por mecanismos de busca externos. A qualquer momento, o
            estudante ou seu responsável legal pode solicitar a revogação da exibição de imagem,
            correção cadastral ou exclusão do memorial diretamente com o Tutor Responsável da turma.
          </p>
        </section>
      </div>
    </main>
  );
}
