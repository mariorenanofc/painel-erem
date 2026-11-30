"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Smartphone, X, BellRing } from "lucide-react";
import { useMotionConfig } from "../lib/motion";
import PushGuiaModal from "./PushGuiaModal";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "pwa_banner_dispensado_ate";

function isIosDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1)
  );
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

export default function PwaInstallBanner() {
  const { springTransition, prefersReduced } = useMotionConfig();
  const [visivel, setVisivel] = useState(false);
  const [modoIos, setModoIos] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [guiaIosAberto, setGuiaIosAberto] = useState(false);
  const [dicaAndroidAberta, setDicaAndroidAberta] = useState(false);
  const [instalando, setInstalando] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandaloneMode()) return;

    const dispensadoAte = Number(localStorage.getItem(DISMISS_KEY) || "0");
    if (dispensadoAte > Date.now()) return;

    if (isIosDevice()) {
      setModoIos(true);
      setVisivel(true);
      return;
    }

    // No Android ou Desktop, exibe o card imediatamente (não depende só do beforeinstallprompt)
    if (/Android/i.test(window.navigator.userAgent)) {
      setVisivel(true);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisivel(true);
    };

    const handleInstalled = () => {
      setVisivel(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const dispensar = () => {
    const seteDias = Date.now() + 7 * 24 * 60 * 60 * 1000;
    localStorage.setItem(DISMISS_KEY, String(seteDias));
    setVisivel(false);
  };

  const handleInstalar = async () => {
    if (modoIos) {
      setGuiaIosAberto(true);
      return;
    }
    if (!deferredPrompt) {
      setDicaAndroidAberta((prev) => !prev);
      return;
    }
    setInstalando(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setVisivel(false);
      }
      setDeferredPrompt(null);
    } finally {
      setInstalando(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {visivel && (
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={springTransition}
            className="max-w-[1536px] w-full mx-auto px-4 md:px-8 mt-5 relative z-10"
          >
            <div className="relative overflow-hidden rounded-3xl border border-indigo-300/60 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-500/10 via-sky-500/10 to-emerald-500/10 backdrop-blur-md p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow-md">
                  {modoIos ? (
                    <Smartphone className="w-6 h-6" />
                  ) : (
                    <Download className="w-6 h-6" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                      App Oficial TrilhaTech
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      <BellRing className="w-3 h-3" /> Acesso rápido + Avisos
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1">
                    Instale o Portal TrilhaTech no seu {modoIos ? "iPhone" : "aparelho"}!
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {modoIos
                      ? "Adicione à Tela de Início para abrir em 1 toque e liberar as notificações de XP, ranking e missões."
                      : "Instale como aplicativo leve (sem ocupar espaço) para abrir direto da tela inicial e receber avisos em tempo real."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleInstalar}
                  disabled={instalando}
                  className="cursor-pointer px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap"
                >
                  {instalando
                    ? "Instalando..."
                    : modoIos
                      ? "📱 Ver Como Instalar"
                      : "📲 Instalar App"}
                </button>

                <button
                  type="button"
                  onClick={dispensar}
                  aria-label="Dispensar sugestão"
                  className="cursor-pointer p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {dicaAndroidAberta && !deferredPrompt && !modoIos && (
              <div className="mt-2 p-3.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-indigo-200 dark:border-indigo-500/30 text-xs text-slate-700 dark:text-slate-200 shadow-md">
                <p className="font-black text-indigo-600 dark:text-indigo-400 mb-1">
                  📲 Como instalar pelo Chrome no Android:
                </p>
                <p className="leading-relaxed">
                  Toque nos <strong>3 pontinhos (⋮)</strong> no canto superior direito do Chrome e selecione <strong>&ldquo;Adicionar à tela inicial&rdquo;</strong> (ou <strong>&ldquo;Instalar aplicativo&rdquo;</strong>).
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <PushGuiaModal
        isOpen={guiaIosAberto}
        onClose={() => setGuiaIosAberto(false)}
        plataformaInicial="ios_safari"
      />
    </>
  );
}
