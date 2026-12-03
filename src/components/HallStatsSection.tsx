"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Crown,
  Flame,
  Heart,
  Send,
  Sparkles,
  Swords,
  Ticket,
  Trophy,
  Users,
  Zap,
  ArrowDownLeft,
} from "lucide-react";
import { useMotionConfig } from "@/src/lib/motion";
import { abreviarNomeLGPD } from "@/src/lib/lgpdUtils";
import type {
  HallRankingsPorEscopo,
  HallStatsTemporada,
  HallTopItem,
} from "@/src/types";

type EscopoFiltro = "geral" | "turma1" | "turma2";

interface TemaEscopo {
  label: string;
  titulo: string;
  subtitulo: string;
  containerClass: string;
  pillClass: string;
  textActiveClass: string;
  badgeClass: string;
}

const TEMAS_ESCOPO: Record<EscopoFiltro, TemaEscopo> = {
  geral: {
    label: "Geral",
    titulo: "Pódio Geral da Escola",
    subtitulo: "Top 3 consolidado somando 1º e 2º Ano",
    containerClass: "from-amber-500/10 via-slate-900/90 to-orange-500/10 border-amber-500/30",
    pillClass: "bg-gradient-to-r from-amber-500 to-orange-500",
    textActiveClass: "text-slate-950",
    badgeClass: "bg-amber-500/15 border-amber-500/30 text-amber-300",
  },
  turma1: {
    label: "1º Ano",
    titulo: "Destaques Exclusivos • 1º Ano",
    subtitulo: "Rankings filtrados apenas para estudantes do 1º Ano",
    containerClass: "from-sky-500/15 via-slate-900/90 to-cyan-500/10 border-sky-500/40",
    pillClass: "bg-gradient-to-r from-sky-500 to-cyan-400",
    textActiveClass: "text-slate-950",
    badgeClass: "bg-sky-500/15 border-sky-500/30 text-sky-300",
  },
  turma2: {
    label: "2º Ano",
    titulo: "Destaques Exclusivos • 2º Ano",
    subtitulo: "Rankings filtrados apenas para estudantes do 2º Ano",
    containerClass: "from-violet-500/15 via-slate-900/90 to-fuchsia-500/10 border-violet-500/40",
    pillClass: "bg-gradient-to-r from-violet-500 to-fuchsia-500",
    textActiveClass: "text-white",
    badgeClass: "bg-violet-500/15 border-violet-500/30 text-violet-300",
  },
};

interface CategoriaConfig {
  key: keyof HallRankingsPorEscopo;
  titulo: string;
  subtitulo: string;
  unidade: string;
  icon: React.ReactNode;
  accentClass: string;
}

const CATEGORIAS: CategoriaConfig[] = [
  {
    key: "entregas",
    titulo: "Top Entregas",
    subtitulo: "Missões concluídas no ano",
    unidade: "entregas",
    icon: <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />,
    accentClass: "border-emerald-500/30 bg-emerald-500/5",
  },
  {
    key: "presencas",
    titulo: "Mais Frequentes",
    subtitulo: "Dias letivos presentes",
    unidade: "dias",
    icon: <CalendarCheck className="w-5 h-5 text-sky-400 shrink-0" />,
    accentClass: "border-sky-500/30 bg-sky-500/5",
  },
  {
    key: "curtidas",
    titulo: "Mais Curtidos",
    subtitulo: "Popularidade no perfil",
    unidade: "curtidas",
    icon: <Heart className="w-5 h-5 text-rose-400 shrink-0" />,
    accentClass: "border-rose-500/30 bg-rose-500/5",
  },
  {
    key: "pixEnviado",
    titulo: "Mais Generosos",
    subtitulo: "XP enviado via PIX",
    unidade: "XP",
    icon: <Send className="w-5 h-5 text-amber-400 shrink-0" />,
    accentClass: "border-amber-500/30 bg-amber-500/5",
  },
  {
    key: "pixRecebido",
    titulo: "Mais Premiados",
    subtitulo: "XP recebido via PIX",
    unidade: "XP",
    icon: <ArrowDownLeft className="w-5 h-5 text-lime-400 shrink-0" />,
    accentClass: "border-lime-500/30 bg-lime-500/5",
  },
  {
    key: "duelosVencidos",
    titulo: "Reis dos Duelos",
    subtitulo: "Vitórias na arena",
    unidade: "vitórias",
    icon: <Swords className="w-5 h-5 text-orange-400 shrink-0" />,
    accentClass: "border-orange-500/30 bg-orange-500/5",
  },
  {
    key: "podiosCiclo",
    titulo: "Assíduos no Pódio",
    subtitulo: "Presenças no Top 10",
    unidade: "pódios",
    icon: <Crown className="w-5 h-5 text-yellow-400 shrink-0" />,
    accentClass: "border-yellow-500/30 bg-yellow-500/5",
  },
  {
    key: "conquistas",
    titulo: "Caçadores de Conquistas",
    subtitulo: "Badges e certificações",
    unidade: "conquistas",
    icon: <Award className="w-5 h-5 text-violet-400 shrink-0" />,
    accentClass: "border-violet-500/30 bg-violet-500/5",
  },
  {
    key: "aplausos",
    titulo: "Mais Aplaudidos",
    subtitulo: "Aplausos no santuário",
    unidade: "aplausos",
    icon: <Sparkles className="w-5 h-5 text-fuchsia-400 shrink-0" />,
    accentClass: "border-fuchsia-500/30 bg-fuchsia-500/5",
  },
];

const MEDALHAS = ["🥇", "🥈", "🥉"];

function formatarNumero(valor: number): string {
  return new Intl.NumberFormat("pt-BR").format(valor);
}

function getIniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 0 || !partes[0]) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

const AVATAR_GRADIENTES = [
  "bg-gradient-to-br from-sky-500 to-indigo-600 border-sky-400/40",
  "bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400/40",
  "bg-gradient-to-br from-amber-500 to-orange-600 border-amber-400/40",
  "bg-gradient-to-br from-violet-500 to-fuchsia-600 border-violet-400/40",
  "bg-gradient-to-br from-rose-500 to-pink-600 border-rose-400/40",
  "bg-gradient-to-br from-cyan-500 to-blue-600 border-cyan-400/40",
];

function getGradienteAvatar(nome: string): string {
  let hash = 0;
  for (let i = 0; i < nome.length; i += 1) {
    hash = (hash * 31 + nome.charCodeAt(i)) % AVATAR_GRADIENTES.length;
  }
  return AVATAR_GRADIENTES[Math.abs(hash) % AVATAR_GRADIENTES.length];
}

function AvatarWrapped({ src, nome }: { src: string; nome: string }) {
  const [falhou, setFalhou] = useState(false);
  const s = (src || "").trim();
  const urlValida =
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("data:image/") ||
    s.startsWith("/");

  if (!urlValida || falhou) {
    return (
      <div
        className={`w-8 h-8 rounded-full border flex items-center justify-center text-[11px] font-black text-white shadow-inner shrink-0 ${getGradienteAvatar(nome)}`}
        title={nome}
      >
        {getIniciais(nome)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={nome}
      onError={() => setFalhou(true)}
      className="w-8 h-8 rounded-full object-cover border border-slate-700 shrink-0"
    />
  );
}

export default function HallStatsSection({
  ano = 2026,
  modoLgpd = false,
}: {
  ano?: number;
  modoLgpd?: boolean;
}) {
  const [stats, setStats] = useState<HallStatsTemporada | null>(null);
  const [carregando, setCarregando] = useState<boolean>(true);
  const [erro, setErro] = useState<string | null>(null);
  const [escopo, setEscopo] = useState<EscopoFiltro>("geral");

  const { springTransition, staggerContainer, staggerItem, prefersReduced } = useMotionConfig();

  useEffect(() => {
    let ativo = true;

    async function carregarStats() {
      try {
        setCarregando(true);
        setErro(null);
        const res = await fetch(`/api/hall-da-fama/stats?ano=${ano}`);
        if (!res.ok) {
          throw new Error("Não foi possível carregar os recordes da temporada.");
        }
        const data = (await res.json()) as {
          status: string;
          stats?: HallStatsTemporada;
          erro?: string;
        };
        if (ativo && data.stats) {
          setStats(data.stats);
        } else if (ativo) {
          setErro(data.erro ?? "Dados indisponíveis no momento.");
        }
      } catch (err: unknown) {
        if (ativo) {
          const msg = err instanceof Error ? err.message : "Erro ao carregar estatísticas.";
          setErro(msg);
        }
      } finally {
        if (ativo) setCarregando(false);
      }
    }

    carregarStats();
    return () => {
      ativo = false;
    };
  }, [ano]);

  if (carregando) {
    return (
      <section className="w-full max-w-6xl mx-auto px-4 py-10 space-y-6">
        <div className="h-8 w-72 rounded-lg bg-slate-800/80 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl bg-slate-900/70 border border-slate-800 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl bg-slate-900/70 border border-slate-800 animate-pulse"
            />
          ))}
        </div>
      </section>
    );
  }

  if (erro || !stats) {
    return null;
  }

  const { placarGeral, batalhaTurmas, ganhadorRifa, rankings } = stats;
  const rankingAtual = rankings[escopo];
  const temaAtual = TEMAS_ESCOPO[escopo];

  const xpTotalBatalha = Math.max(
    1,
    batalhaTurmas.turma1.xpTotal + batalhaTurmas.turma2.xpTotal
  );
  const pctTurma1 = Math.round((batalhaTurmas.turma1.xpTotal / xpTotalBatalha) * 100);
  const pctTurma2 = 100 - pctTurma1;

  return (
    <section className="w-full max-w-6xl mx-auto px-4 py-12 space-y-10">
      {/* Cabeçalho da Retrospectiva */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold uppercase tracking-wider">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>TrilhaTech Wrapped {ano}</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-50 tracking-tight">
            Recordes & Números Reais da Temporada
          </h2>
          <p className="text-sm text-slate-400">
            Consolidado oficial do desempenho coletivo e dos líderes em cada categoria.
          </p>
        </div>

        {/* Seletor de Escopo */}
        <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800 self-start md:self-auto">
          {(
            [
              { id: "geral", label: "Geral" },
              { id: "turma1", label: "1º Ano" },
              { id: "turma2", label: "2º Ano" },
            ] as const
          ).map((tab) => {
            const ativo = escopo === tab.id;
            const temaTab = TEMAS_ESCOPO[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEscopo(tab.id)}
                className={`relative px-4 py-2 rounded-lg text-xs font-bold transition-colors active:scale-95 whitespace-nowrap ${ativo ? temaTab.textActiveClass : "text-slate-400 hover:text-slate-100"}`}
              >
                {ativo && (
                  <motion.span
                    layoutId={!prefersReduced ? "hall-escopo-pill-top" : undefined}
                    transition={springTransition}
                    className={`absolute inset-0 rounded-lg shadow-lg ${temaTab.pillClass}`}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Placar Coletivo da Escola */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.1 }}
        className="grid grid-cols-2 sm:grid-cols-4 gap-4"
      >
        {[
          {
            label: "Alunos Ativos",
            valor: formatarNumero(placarGeral.totalAlunosAtivos),
            icon: <Users className="w-4 h-4 text-sky-400 shrink-0" />,
          },
          {
            label: "XP Acumulado",
            valor: formatarNumero(placarGeral.totalXpEscola),
            icon: <Zap className="w-4 h-4 text-amber-400 shrink-0" />,
          },
          {
            label: "Missões Entregues",
            valor: formatarNumero(placarGeral.totalEntregas),
            icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
          },
          {
            label: "Presenças Registradas",
            valor: formatarNumero(placarGeral.totalPresencas),
            icon: <CalendarCheck className="w-4 h-4 text-cyan-400 shrink-0" />,
          },
          {
            label: "Duelos Realizados",
            valor: formatarNumero(placarGeral.totalDuelos),
            icon: <Swords className="w-4 h-4 text-orange-400 shrink-0" />,
          },
          {
            label: "Curtidas Trocadas",
            valor: formatarNumero(placarGeral.totalCurtidas),
            icon: <Heart className="w-4 h-4 text-rose-400 shrink-0" />,
          },
          {
            label: "XP em PIX",
            valor: formatarNumero(placarGeral.totalPixMovimentado),
            icon: <Send className="w-4 h-4 text-lime-400 shrink-0" />,
          },
          {
            label: "Bilhetes da Rifa",
            valor: formatarNumero(placarGeral.totalBilhetesRifa),
            icon: <Ticket className="w-4 h-4 text-violet-400 shrink-0" />,
          },
        ].map((kpi) => (
          <motion.div
            key={kpi.label}
            variants={staggerItem}
            transition={springTransition}
            className="rounded-2xl bg-slate-900/70 border border-slate-800/90 p-4 flex flex-col justify-between gap-2 hover:-translate-y-1 transition-transform"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-medium">
              <span className="truncate">{kpi.label}</span>
              {kpi.icon}
            </div>
            <p className="text-xl md:text-2xl font-black text-slate-50 tracking-tight">
              {kpi.valor}
            </p>
          </motion.div>
        ))}
      </motion.div>

      {/* Batalha das Turmas: 1º Ano vs 2º Ano */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <h3 className="text-base md:text-lg font-bold text-slate-100">
              Batalha das Turmas: 1º Ano vs 2º Ano
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            Comparativo direto de XP, entregas e frequência
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-sky-400">
              1º Ano • {formatarNumero(batalhaTurmas.turma1.xpTotal)} XP ({pctTurma1}%)
            </span>
            <span className="text-amber-400">
              2º Ano • {formatarNumero(batalhaTurmas.turma2.xpTotal)} XP ({pctTurma2}%)
            </span>
          </div>
          <div className="w-full h-3.5 rounded-full bg-slate-800 overflow-hidden flex">
            <div
              className="h-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-500"
              style={{ width: `${pctTurma1}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
              style={{ width: `${pctTurma2}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-1 text-xs">
          <div className="rounded-xl bg-slate-950/60 border border-sky-500/20 p-3 space-y-1">
            <p className="font-bold text-sky-300">1º Ano ({batalhaTurmas.turma1.totalAlunos} alunos)</p>
            <p className="text-slate-400">
              Entregas: <strong className="text-slate-200">{formatarNumero(batalhaTurmas.turma1.entregasTotal)}</strong> • Presenças:{" "}
              <strong className="text-slate-200">{formatarNumero(batalhaTurmas.turma1.presencasTotal)}</strong>
            </p>
          </div>
          <div className="rounded-xl bg-slate-950/60 border border-amber-500/20 p-3 space-y-1">
            <p className="font-bold text-amber-300">2º Ano ({batalhaTurmas.turma2.totalAlunos} alunos)</p>
            <p className="text-slate-400">
              Entregas: <strong className="text-slate-200">{formatarNumero(batalhaTurmas.turma2.entregasTotal)}</strong> • Presenças:{" "}
              <strong className="text-slate-200">{formatarNumero(batalhaTurmas.turma2.presencasTotal)}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* Destaque Ganhador da Rifa Anual */}
      {ganhadorRifa && (
        <div className="rounded-2xl bg-gradient-to-r from-violet-950/70 via-slate-900 to-fuchsia-950/60 border border-violet-500/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5 text-violet-300" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-violet-300">
                Vencedor da Rifa Anual {ano}
              </p>
              <p className="text-base md:text-lg font-extrabold text-slate-50">
                {modoLgpd ? abreviarNomeLGPD(ganhadorRifa.nome) : ganhadorRifa.nome}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/80 border border-violet-500/30 text-xs font-bold text-violet-200 self-start sm:self-auto">
            <span>Bilhete Sorteado:</span>
            <span className="text-amber-300 font-mono">#{ganhadorRifa.bilhete}</span>
          </div>
        </div>
      )}

      {/* Container Temático dos 9 Rankings Top 3 com Transição Visual */}
      <div
        className={`rounded-3xl border bg-gradient-to-br p-5 md:p-7 space-y-6 transition-colors duration-500 ${temaAtual.containerClass}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div className="space-y-1">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider transition-colors duration-300 ${temaAtual.badgeClass}`}
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span>Filtro: {temaAtual.label}</span>
            </span>
            <h3 className="text-lg md:text-xl font-extrabold text-slate-50">
              {temaAtual.titulo}
            </h3>
            <p className="text-xs text-slate-400">{temaAtual.subtitulo}</p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-950/80 border border-slate-800 self-start sm:self-auto">
            {(
              [
                { id: "geral", label: "Geral" },
                { id: "turma1", label: "1º Ano" },
                { id: "turma2", label: "2º Ano" },
              ] as const
            ).map((tab) => {
              const ativo = escopo === tab.id;
              const temaTab = TEMAS_ESCOPO[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEscopo(tab.id)}
                  className={`relative px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors active:scale-95 whitespace-nowrap ${ativo ? temaTab.textActiveClass : "text-slate-400 hover:text-slate-100"}`}
                >
                  {ativo && (
                    <motion.span
                      layoutId={!prefersReduced ? "hall-escopo-pill-grid" : undefined}
                      transition={springTransition}
                      className={`absolute inset-0 rounded-lg shadow-md ${temaTab.pillClass}`}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={escopo}
            variants={staggerContainer}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {CATEGORIAS.map((cat) => {
              const itens: HallTopItem[] = rankingAtual[cat.key] ?? [];
              return (
                <motion.div
                  key={cat.key}
                  variants={staggerItem}
                  transition={springTransition}
                  className={`rounded-2xl border p-5 space-y-4 bg-slate-900/75 hover:-translate-y-1 transition-transform ${cat.accentClass}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-100">{cat.titulo}</h3>
                      <p className="text-xs text-slate-400">{cat.subtitulo}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800 shrink-0">
                      {cat.icon}
                    </div>
                  </div>

                  {itens.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      Nenhum registro computado nesta categoria.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {itens.slice(0, 3).map((item, idx) => {
                        const nomeExibido = modoLgpd ? abreviarNomeLGPD(item.nome) : item.nome;
                        const avatarExibido = modoLgpd ? "" : item.avatar;
                        return (
                        <div
                          key={`${cat.key}-${item.matricula}-${idx}`}
                          className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-base shrink-0" aria-hidden="true">
                              {MEDALHAS[idx] ?? `${idx + 1}º`}
                            </span>
                            <AvatarWrapped src={avatarExibido} nome={nomeExibido} />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-100 truncate">
                                {nomeExibido}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {item.turma}
                                {item.detalhe ? ` • ${item.detalhe}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-black text-amber-300">
                              {formatarNumero(item.valor)}
                            </p>
                            <p className="text-[10px] text-slate-500">{cat.unidade}</p>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
