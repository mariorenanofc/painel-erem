/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useState, useEffect, useMemo } from "react";
import confetti from "canvas-confetti";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { useMotionConfig } from "../lib/motion";

interface NovidadesModalProps {
  onClose: () => void;
  versao?: string;
  markdown?: string;
  matricula?: string;
}

interface ItemNovidade {
  texto: string;
}

interface SlideNovidade {
  id: string;
  icone: string;
  badge: string;
  badgeCor: string;
  titulo: string;
  subtitulo: string;
  itens: ItemNovidade[];
}

// Remove formatação bruta de markdown (como **, *, `, #) de títulos
function limparTextoMarkdown(str: string): string {
  return str
    .replace(/^#+\s*/, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .trim();
}

// Extrai emoji inicial se houver
function extrairEmoji(str: string): { emoji: string; texto: string } {
  const match = str.match(/^([\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF]|\p{Emoji_Presentation}|\p{Extended_Pictographic})/u);
  if (match) {
    const emoji = match[0];
    const texto = str.slice(emoji.length).trim();
    return { emoji, texto };
  }
  return { emoji: "🚀", texto: str };
}

export const VERSAO_ATUAL_PLATAFORMA = "v2.6.0";

/**
 * Compara duas versões semver (ex: "v2.6.0" vs "v2.5.0").
 * Retorna > 0 se `a > b`, < 0 se `a < b`, e 0 se forem iguais.
 */
export function compararVersoes(a: string, b: string): number {
  const limpar = (v: string) =>
    v
      .trim()
      .replace(/^v/i, "")
      .split(".")
      .map((n) => parseInt(n.replace(/\D/g, ""), 10) || 0);

  const pa = limpar(a);
  const pb = limpar(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export const SLIDES_PADRAO_V2_5: SlideNovidade[] = [
  {
    id: "wrapped-2026-v2-6",
    icone: "🏛️",
    badge: "Novidade no Hall da Fama",
    badgeCor: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    titulo: "TrilhaTech Wrapped 2026 (Recordes Reais)!",
    subtitulo: "A retrospectiva oficial com os números coletivos e os campeões da temporada",
    itens: [
      { texto: "📊 **Placar Coletivo & Batalha de Turmas:** Veja o total de XP, entregas, presenças, duelos, PIX e o comparativo direto entre **1º Ano vs 2º Ano**." },
      { texto: "🏆 **9 Rankings Top 3 (🥇🥈🥉):** Descubra quem liderou em Entregas, Frequência, Curtidas, PIX Enviado/Recebido, Duelos, Pódios no Top 10, Conquistas e Aplausos." },
      { texto: "🎨 **Filtros Animados & Avatares:** Alterne entre **Geral**, **1º Ano** e **2º Ano** com transição visual temática e avatares estilizados para todos os estudantes!" },
      { texto: "🎟️ **Vencedor da Rifa Anual:** Confira o destaque oficial do bilhete sorteado na temporada 2026." }
    ]
  },
  {
    id: "push-notificacoes-v2-6",
    icone: "🔔",
    badge: "Notificações em Tempo Real",
    badgeCor: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    titulo: "Avisos no Celular & PC (Web Push)!",
    subtitulo: "Receba alertas instantâneos de XP, badges, correções e novas missões",
    itens: [
      { texto: "📲 **Ative no Sininho:** Abra o sino de notificações no topo do Portal e toque em **Ativar avisos no celular/PC** para receber alertas mesmo com o site fechado." },
      { texto: "⚡ **XP, Badges & Devoluções:** Seja avisado na hora quando ganhar XP, conquistar uma badge ou quando uma tarefa precisar de ajuste." },
      { texto: "🔥 **Modo Incentivo Inteligente:** Receba alertas quando subir ou for ultrapassado no Ranking Semanal, bater marcos de ofensiva, estiver perto de nova patente ou for desafiado em Duelos!" },
      { texto: "⏰ **Lembretes Inteligentes:** Receba um resumo automático quando tiver missões pendentes ou novas atividades da semana liberadas!" }
    ]
  },
  {
    id: "ux-fase-7",
    icone: "⚡",
    badge: "Nova Experiência de Uso",
    badgeCor: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    titulo: "Portal Mais Rápido, Fluido e Inteligente!",
    subtitulo: "Carregamento com esqueletos visuais, foco no próximo passo e celebrações",
    itens: [
      { texto: "🎯 **Card Próximo Passo & Alertas:** Seu próximo desafio aberto aparece em destaque direto no Cockpit, além de alertas imediatos para missões que precisem de correção." },
      { texto: "🔥 **Barra de Evolução Reta Final:** Acompanhe exatamente sua porcentagem e quantos XP faltam para desbloquear a próxima patente." },
      { texto: "✨ **Transições Fluidas & Skeletons:** Fim das telas de espera giratórias, entrada em cascata nas missões, expansão suave dos cards e celebração ao concluir entregas e certificados!" }
    ]
  },
  {
    id: "ranking-semanal-w46",
    icone: "🏆",
    badge: "Resultado Oficial da Semana",
    badgeCor: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    titulo: "Ranking Semanal Apurado (Semana 46)!",
    subtitulo: "O ciclo semanal foi encerrado e os bônus de XP já foram creditados",
    itens: [
      { texto: "⚡ **Fechamento Automático:** Apuração oficial da Semana 46 consolidada com sincronização direta do Google Classroom." },
      { texto: "🎁 **Bônus de XP no Top 10:** Os estudantes com melhor desempenho na semana já receberam seus pontos extras na conta!" },
      { texto: "📊 **Consulte sua Posição:** Acesse a aba Ranking no Portal para ver o pódio da sua turma e o ranking geral." }
    ]
  },
  {
    id: "identidade-pft",
    icone: "🎨",
    badge: "Nova Identidade Visual",
    badgeCor: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    titulo: "Projeto Florescendo Talentos (PFT)",
    subtitulo: "O portal agora veste as cores e elementos oficiais do PFT",
    itens: [
      { texto: "✨ **Paleta Oficial PFT:** Novo design harmônico com Laranja Vibrante, Azul Marinho Noturno, Areia Suave e Verde Broto para status de conclusão." },
      { texto: "🌐 **Grafismo Tubular Exclusivo:** Fundo dinâmico com circuitos e nós digitais inspirados nas trilhas tecnológicas do projeto." },
      { texto: "🌗 **Modo Claro e Modo Escuro:** Adaptação completa de alto contraste em 100% das telas, botões, modais e relatórios." }
    ]
  },
  {
    id: "portal-cockpit",
    icone: "🚀",
    badge: "Experiência do Estudante",
    badgeCor: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    titulo: "Cockpit & Telas Docentes Revitalizadas",
    subtitulo: "Navegação mais suave, contrastada e sem pontos cegos de leitura",
    itens: [
      { texto: "🌟 **Portal do Aluno:** Cockpit e cards de missões com gradientes canônicos e legibilidade reforçada em ambos os temas." },
      { texto: "🛡️ **Painel Docente / Tutor:** Dashboards, frequências, analytics e gabaritos alinhados à mesma linguagem visual moderna." },
      { texto: "⚡ **Zero Textos Ocultos:** Correções completas em estados de foco, hover e transições de tema." }
    ]
  },
  {
    id: "hall-da-fama",
    icone: "🏛️",
    badge: "Hall da Fama & Modais",
    badgeCor: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    titulo: "Santuário PFT & Leaderboards",
    subtitulo: "Lendas formadas e rankings com estética refinada",
    itens: [
      { texto: "👏 **Aplausos e Stories:** Efeitos de celebração e geração de cards 9:16 integrados à nova atmosfera PFT." },
      { texto: "🏆 **Leaderboards e Certificados:** Visual refinado para honras escolares e certificados oficiais de conclusão." },
      { texto: "🏎️ **Performance e Fluidez:** Zero leituras extras no banco de dados e transição CSS instantânea." }
    ]
  }
];

export default function NovidadesModal({
  onClose,
  versao = VERSAO_ATUAL_PLATAFORMA,
  markdown = "",
  matricula = ""
}: NovidadesModalProps) {
  const [slideAtual, setSlideAtual] = useState(0);

  // Converte markdown inteligente em slides enxutos ou usa os slides padrão
  const slides: SlideNovidade[] = useMemo(() => {
    if (!markdown || !markdown.trim()) {
      return SLIDES_PADRAO_V2_5;
    }

    // Normaliza divisões de seções (divide por cabeçalhos ### ou divisores ---)
    let blocosBrutos = markdown.split(/(?:^|\n)(?:---|(?=###\s*))/g).map((b) => b.trim()).filter(Boolean);

    // Se houver apenas 1 bloco grande com vários ### internos, divide por ###
    if (blocosBrutos.length <= 1 && markdown.includes("###")) {
      blocosBrutos = markdown.split(/(?=###\s*)/g).map((b) => b.trim()).filter(Boolean);
    }

    if (blocosBrutos.length === 0) {
      return SLIDES_PADRAO_V2_5;
    }

    const resultado: SlideNovidade[] = [];

    blocosBrutos.forEach((bloco, idx) => {
      const linhas = bloco.split("\n").map((l) => l.trim()).filter(Boolean);
      if (linhas.length === 0) return;

      // Procura linha de título (começando com ### ou a primeira linha)
      const indiceTitulo = linhas.findIndex((l) => l.startsWith("###"));
      let linhaTitulo = indiceTitulo !== -1 ? linhas[indiceTitulo] : linhas[0];
      linhaTitulo = linhaTitulo.replace(/^###\s*/, "").trim();

      let { emoji, texto: tituloPuro } = extrairEmoji(limparTextoMarkdown(linhaTitulo));

      // Blindagem contra títulos que na verdade são parágrafos longos (> 55 caracteres)
      let subtituloPersonalizado = "Confira as melhorias implementadas na plataforma";
      if (tituloPuro.length > 55) {
        subtituloPersonalizado = tituloPuro.slice(0, 110) + "...";
        tituloPuro = `Novidade #${idx + 1}`;
      }

      // As demais linhas viram itens curtos
      const itensLinhas = linhas
        .filter((_, i) => i !== (indiceTitulo !== -1 ? indiceTitulo : 0))
        .map((l) => l.replace(/^[*•-]\s*/, "").trim())
        .filter((l) => l.length > 0 && !l.startsWith("###"))
        .slice(0, 4); // Limita a no máximo 4 itens para nunca poluir a tela

      resultado.push({
        id: `slide-${idx}`,
        icone: emoji,
        badge: `Novidade ${idx + 1}`,
        badgeCor: idx === 0 ? "bg-amber-500/15 text-amber-300 border-amber-500/30" : idx === 1 ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
        titulo: tituloPuro || `Novidade #${idx + 1}`,
        subtitulo: subtituloPersonalizado,
        itens: itensLinhas.length > 0 ? itensLinhas.map((t) => ({ texto: t })) : [{ texto: "Melhorias gerais de estabilidade e interface." }]
      });
    });

    return resultado.length > 0 ? resultado : SLIDES_PADRAO_V2_5;
  }, [markdown]);

  const totalSlides = slides.length;
  const slide = slides[slideAtual] || slides[0];

  const { prefersReduced, modalVariants, backdropVariants } = useMotionConfig();

  useEffect(() => {
    if (prefersReduced) return;
    confetti({
      particleCount: 70,
      spread: 60,
      origin: { y: 0.3 },
      colors: ["#6366f1", "#a855f7", "#fbbf24", "#10b981", "#ffffff"],
      zIndex: 99999
    });
  }, [prefersReduced]);

  const avancar = () => {
    if (slideAtual < totalSlides - 1) {
      setSlideAtual((prev) => prev + 1);
    } else {
      if (matricula) {
        fetch("/api/alunos/novidades/visualizar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matricula, versao })
        }).catch(() => {});
      }
      onClose();
    }
  };

  const voltar = () => {
    if (slideAtual > 0) {
      setSlideAtual((prev) => prev - 1);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 selection:bg-indigo-500 selection:text-white">
        {/* Backdrop com desfoque profundo */}
        <motion.div
          variants={backdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="absolute inset-0 bg-slate-950/75 backdrop-blur-md"
        />

        {/* Modal Container Compacto e Elegante */}
        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={{ type: "spring", damping: 25, stiffness: 350 }}
          className="bg-white dark:bg-slate-900 rounded-3xl sm:rounded-[2.2rem] shadow-[0_0_50px_rgba(99,102,241,0.22)] border border-slate-200/90 dark:border-white/10 w-full max-w-lg overflow-hidden flex flex-col relative z-10"
        >
          {/* Header Superior Limpo com Gradiente */}
          <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 px-6 py-5 text-center relative overflow-hidden shrink-0">
            <div className="flex items-center justify-between mb-3 relative z-10">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-100 bg-white/20 px-3 py-0.5 rounded-full border border-white/25">
                🚀 Atualização {versao}
              </span>

              {/* Botão Fechar */}
              <button
                onClick={onClose}
                className="w-7 h-7 rounded-full bg-black/20 hover:bg-black/40 text-white flex items-center justify-center transition-colors cursor-pointer text-xs font-bold"
                title="Fechar"
              >
                ✕
              </button>
            </div>

            {/* Stepper / Indicador de Telas */}
            <div className="flex items-center justify-center gap-1.5 relative z-10">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setSlideAtual(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === slideAtual ? "w-7 bg-white shadow-xs" : "w-2 bg-white/40 hover:bg-white/60"
                  }`}
                  title={`Ir para novidade ${idx + 1}`}
                />
              ))}
            </div>

            <p className="text-white/80 text-[10px] font-bold mt-2 relative z-10 uppercase tracking-widest">
              Passo {slideAtual + 1} de {totalSlides}
            </p>
          </div>

          {/* Conteúdo Dinâmico do Slide */}
          <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -15 }}
                transition={{ duration: 0.18 }}
                className="space-y-3.5"
              >
                {/* Ícone e Título Principal (Totalmente Sem Asteriscos) */}
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-slate-800 border border-indigo-200/50 dark:border-white/10 flex items-center justify-center text-2xl shrink-0 shadow-xs">
                    {slide.icone}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className={`inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border mb-1 ${slide.badgeCor}`}>
                      {slide.badge}
                    </span>
                    <h3 className="font-display font-black text-lg sm:text-xl text-slate-900 dark:text-white leading-snug truncate">
                      {slide.titulo}
                    </h3>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
                  {slide.subtitulo}
                </p>

                {/* Lista de Tópicos Objetivos */}
                <div className="space-y-2 pt-1">
                  {slide.itens.map((item, iIdx) => (
                    <div
                      key={iIdx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-normal flex items-start gap-2.5"
                    >
                      <span className="text-indigo-500 dark:text-indigo-400 mt-0.5 shrink-0 text-sm">✦</span>
                      <div className="flex-1">
                        <ReactMarkdown
                          components={{
                            strong: ({ ...props }) => (
                              <strong className="font-bold text-slate-900 dark:text-white" {...props} />
                            ),
                            code: ({ ...props }) => (
                              <code className="bg-slate-200/80 dark:bg-slate-900 px-1.5 py-0.5 rounded text-[11px] font-mono text-indigo-600 dark:text-indigo-300 font-semibold" {...props} />
                            )
                          }}
                        >
                          {item.texto}
                        </ReactMarkdown>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Rodapé Fixo com Navegação */}
          <div className="px-5 py-4 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-950/40 flex items-center justify-between gap-3 shrink-0">
            <button
              onClick={voltar}
              disabled={slideAtual === 0}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                slideAtual === 0
                  ? "opacity-0 pointer-events-none"
                  : "bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              <span>←</span>
              <span>Anterior</span>
            </button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={avancar}
              className="cursor-pointer px-5 py-2.5 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 hover:brightness-110 text-white font-black text-xs sm:text-sm rounded-xl shadow-md shadow-indigo-500/20 uppercase tracking-wider flex items-center gap-2 select-none"
            >
              <span>{slideAtual === totalSlides - 1 ? "🎉 Entendido!" : "Próxima"}</span>
              <span>{slideAtual === totalSlides - 1 ? "🚀" : "→"}</span>
            </motion.button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
