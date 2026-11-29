"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Smartphone,
  Monitor,
  Share,
  PlusSquare,
  BellRing,
  Lock,
  Settings,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import { useMotionConfig } from "../lib/motion";

export type PlataformaPushGuia =
  | "ios_safari"
  | "ios_bloqueado"
  | "android"
  | "desktop";

interface PushGuiaModalProps {
  isOpen: boolean;
  onClose: () => void;
  plataformaInicial: PlataformaPushGuia;
  onVerificarNovamente?: () => Promise<void> | void;
}

interface PassoItem {
  numero: number;
  titulo: string;
  descricao: string;
  icone: React.ReactNode;
}

const PASSOS_POR_PLATAFORMA: Record<
  PlataformaPushGuia,
  {
    titulo: string;
    subtitulo: string;
    alerta?: string;
    passos: PassoItem[];
  }
> = {
  ios_safari: {
    titulo: "Ativar Avisos no iPhone / iPad",
    subtitulo:
      "No iPhone, a Apple só libera notificações quando o portal é adicionado à Tela de Início.",
    alerta: "Leva menos de 15 segundos e não ocupa memória!",
    passos: [
      {
        numero: 1,
        titulo: "Toque em Compartilhar no Safari",
        descricao:
          "Na barra do Safari (embaixo ou no topo), toque no ícone do quadrado com uma seta para cima.",
        icone: <Share className="w-5 h-5 text-sky-500" />,
      },
      {
        numero: 2,
        titulo: 'Escolha "Adicionar à Tela de Início"',
        descricao:
          'Role o menu para baixo, toque em "Adicionar à Tela de Início" e depois confirme em "Adicionar" no canto superior direito.',
        icone: <PlusSquare className="w-5 h-5 text-indigo-500" />,
      },
      {
        numero: 3,
        titulo: "Abra pelo ícone e ative o sino",
        descricao:
          "Feche o Safari, abra o app TrilhaTech que apareceu na sua tela inicial, toque no sininho 🔔 e clique em Ativar avisos.",
        icone: <BellRing className="w-5 h-5 text-emerald-500" />,
      },
    ],
  },
  ios_bloqueado: {
    titulo: "Liberar Notificações no iPhone",
    subtitulo:
      "As notificações do app TrilhaTech estão bloqueadas nos Ajustes do seu iPhone.",
    passos: [
      {
        numero: 1,
        titulo: "Abra os Ajustes do iPhone",
        descricao: "Toque no aplicativo Ajustes (ícone de engrenagem cinza).",
        icone: <Settings className="w-5 h-5 text-slate-600 dark:text-slate-300" />,
      },
      {
        numero: 2,
        titulo: "Entre em Notificações → Portal TrilhaTech",
        descricao:
          'Toque em "Notificações", role a lista de aplicativos e toque em "Portal TrilhaTech".',
        icone: <BellRing className="w-5 h-5 text-indigo-500" />,
      },
      {
        numero: 3,
        titulo: 'Ative "Permitir Notificações"',
        descricao:
          'Ligue a chave verde "Permitir Notificações", volte para o app e toque no botão abaixo para verificar.',
        icone: <CheckCircle2 className="w-5 h-5 text-emerald-500" />,
      },
    ],
  },
  android: {
    titulo: "Liberar Notificações no Android",
    subtitulo:
      "Você bloqueou a permissão no navegador. Siga estes 3 toques rápidos no Chrome:",
    passos: [
      {
        numero: 1,
        titulo: "Toque no ícone ao lado do endereço",
        descricao:
          "No topo do navegador, à esquerda de painel-erem.vercel.app, toque no ícone de Ajustes/Cadeado.",
        icone: <Lock className="w-5 h-5 text-amber-500" />,
      },
      {
        numero: 2,
        titulo: "Vá em Permissões → Notificações",
        descricao:
          'Toque em "Permissões" (ou "Configurações do site") e depois toque em "Notificações".',
        icone: <Settings className="w-5 h-5 text-indigo-500" />,
      },
      {
        numero: 3,
        titulo: 'Mude para "Permitir" e recarregue',
        descricao:
          "Ative a chave para Permitir, volte para a página e toque em Verificar agora.",
        icone: <RefreshCw className="w-5 h-5 text-emerald-500" />,
      },
    ],
  },
  desktop: {
    titulo: "Liberar Notificações no Computador",
    subtitulo:
      "As notificações foram bloqueadas neste navegador. Libere em 3 cliques:",
    passos: [
      {
        numero: 1,
        titulo: "Clique no ícone à esquerda da URL",
        descricao:
          "Na barra de endereço no topo do navegador, clique no ícone de Ajustes/Cadeado ao lado de painel-erem.vercel.app.",
        icone: <Lock className="w-5 h-5 text-amber-500" />,
      },
      {
        numero: 2,
        titulo: 'Mude "Notificações" para Permitir',
        descricao:
          'Localize a opção "Notificações" no menu que abrir e altere para "Permitir".',
        icone: <BellRing className="w-5 h-5 text-indigo-500" />,
      },
      {
        numero: 3,
        titulo: "Recarregue a página",
        descricao:
          "Atualize o portal (F5) ou clique em Verificar agora abaixo.",
        icone: <RefreshCw className="w-5 h-5 text-emerald-500" />,
      },
    ],
  },
};

const ABAS: Array<{ id: PlataformaPushGuia; label: string; isMobile: boolean }> = [
  { id: "ios_safari", label: "iPhone (Safari)", isMobile: true },
  { id: "ios_bloqueado", label: "iPhone (Ajustes)", isMobile: true },
  { id: "android", label: "Android", isMobile: true },
  { id: "desktop", label: "Computador", isMobile: false },
];

export default function PushGuiaModal({
  isOpen,
  onClose,
  plataformaInicial,
  onVerificarNovamente,
}: PushGuiaModalProps) {
  const { modalVariants, backdropVariants } = useMotionConfig();
  const [aba, setAba] = useState<PlataformaPushGuia>(plataformaInicial);
  const [verificando, setVerificando] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAba(plataformaInicial);
    }
  }, [isOpen, plataformaInicial]);

  const conteudo = PASSOS_POR_PLATAFORMA[aba];

  const handleVerificar = async () => {
    if (!onVerificarNovamente) {
      onClose();
      return;
    }
    setVerificando(true);
    try {
      await onVerificarNovamente();
    } finally {
      setVerificando(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
          />

          <motion.div
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden z-10"
          >
            {/* Cabeçalho */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 text-white flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center shrink-0">
                  <BellRing className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="font-display font-black text-base sm:text-lg leading-tight">
                    {conteudo.titulo}
                  </h2>
                  <p className="text-xs text-white/85 mt-1 leading-snug">
                    {conteudo.subtitulo}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0 active:scale-95"
                aria-label="Fechar guia"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Seletor de aparelho */}
            <div className="px-5 pt-4 flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3 bg-slate-50/70 dark:bg-slate-950/40">
              {ABAS.map((item) => {
                const ativo = aba === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAba(item.id)}
                    className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all active:scale-95 ${
                      ativo
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:border-indigo-400/50"
                    }`}
                  >
                    {item.isMobile ? (
                      <Smartphone className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Monitor className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Passos */}
            <div className="p-5 sm:p-6 space-y-3 max-h-[60vh] overflow-y-auto">
              {conteudo.alerta && (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  ✨ {conteudo.alerta}
                </div>
              )}

              {conteudo.passos.map((passo) => (
                <div
                  key={passo.numero}
                  className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex items-start gap-3.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0 shadow-xs">
                    {passo.icone}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-800 dark:text-white">
                      <span className="text-indigo-600 dark:text-indigo-400 mr-1.5">
                        Passo {passo.numero}:
                      </span>
                      {passo.titulo}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      {passo.descricao}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Rodapé */}
            <div className="px-5 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors active:scale-95"
              >
                Fechar
              </button>
              {aba !== "ios_safari" && (
                <button
                  type="button"
                  onClick={handleVerificar}
                  disabled={verificando}
                  className="cursor-pointer px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50"
                >
                  {verificando ? "Verificando..." : "Já liberei — Verificar agora"}
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
