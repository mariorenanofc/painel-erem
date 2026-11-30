/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PortalHeaderProps } from "../types";
import Tooltip from "./ui/Tooltip";
import { useToast } from "../contexts/ToastContext";
import PushGuiaModal, { PlataformaPushGuia } from "./PushGuiaModal";

function detectarIsIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1)
  );
}

function detectarIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function detectarPlataformaGuia(): PlataformaPushGuia {
  if (typeof window === "undefined") return "desktop";
  if (detectarIsIos()) {
    return detectarIsStandalone() ? "ios_bloqueado" : "ios_safari";
  }
  if (/Android/i.test(window.navigator.userAgent)) {
    return "android";
  }
  return "desktop";
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function PortalHeader({
  matricula,
  nomeAluno,
  turma,
  nomeProjeto = "Portal Educacional",
  notificacoes,
  onAbrirRanking,
  onAbrirFrequencia,
  onAbrirCalendario,
  onAbrirPerfil,
  onAbrirCertificados,
  totalCertificados = 0,
  onLogout,
  onAbrirNovidades,
  versaoAtualizacao = "v2.2.1",
  onAbrirMissaoPorId,
  temNovidadeNaoLida = false,
}: PortalHeaderProps) {
  const { toast } = useToast();
  const [menuAberto, setMenuAberto] = useState(false);
  const [notificacoesAbertas, setNotificacoesAbertas] = useState(false);
  const [ultimoVisto, setUltimoVisto] = useState<number>(0);

  const [isDarkMode, setIsDarkMode] = useState(false);
  const [pushStatus, setPushStatus] = useState<
    "carregando" | "indisponivel" | "ios_precisa_instalar" | "negado" | "ativo" | "inativo"
  >("carregando");
  const [processandoPush, setProcessandoPush] = useState(false);
  const [guiaPushAberto, setGuiaPushAberto] = useState(false);
  const [plataformaGuia, setPlataformaGuia] = useState<PlataformaPushGuia>("desktop");
  const [vapidPublicKey, setVapidPublicKey] = useState<string>(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ""
  );

  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node))
        setMenuAberto(false);
      if (notifRef.current && !notifRef.current.contains(event.target as Node))
        setNotificacoesAbertas(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const salvo = localStorage.getItem(`notif_vistas_${matricula}`);
    if (salvo) setUltimoVisto(Number(salvo));
  }, [matricula]);

  useEffect(() => {
    if (document.documentElement.classList.contains("dark")) {
      setIsDarkMode(true);
    }
  }, []);

  useEffect(() => {
    const verificarPush = async () => {
      if (typeof window === "undefined") {
        setPushStatus("indisponivel");
        return;
      }

      let chave = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
      if (!chave) {
        try {
          const res = await fetch("/api/alunos/push");
          const data = (await res.json()) as { publicKey?: string };
          chave = data.publicKey || "";
        } catch {
          chave = "";
        }
      }

      if (!chave) {
        setPushStatus("indisponivel");
        return;
      }
      setVapidPublicKey(chave);

      if (detectarIsIos() && !detectarIsStandalone()) {
        setPlataformaGuia("ios_safari");
        setPushStatus("ios_precisa_instalar");
        return;
      }

      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setPushStatus("indisponivel");
        return;
      }

      if (Notification.permission === "denied") {
        setPlataformaGuia(detectarPlataformaGuia());
        setPushStatus("negado");
        return;
      }

      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.getSubscription();
        setPushStatus(sub ? "ativo" : "inativo");
      } catch {
        setPushStatus("indisponivel");
      }
    };

    if (matricula) {
      verificarPush();
    }
  }, [matricula]);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        payload?: { title?: string; body?: string };
      };
      if (data?.type === "TRILHATECH_PUSH" && data.payload?.body) {
        toast(data.payload.body, "info", data.payload.title || "Portal TrilhaTech");
      }
    };

    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleSwMessage);
    };
  }, [toast]);

  const ativarPush = async () => {
    const publicKey = vapidPublicKey || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey || !("serviceWorker" in navigator)) return;

    setProcessandoPush(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushStatus(perm === "denied" ? "negado" : "inativo");
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const subJson = sub.toJSON();
      await fetch("/api/alunos/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matricula,
          subscription: {
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime,
            keys: subJson.keys,
          },
        }),
      });
      setPushStatus("ativo");
    } catch {
      setPushStatus("inativo");
    } finally {
      setProcessandoPush(false);
    }
  };

  const desativarPush = async () => {
    if (!("serviceWorker" in navigator)) return;
    setProcessandoPush(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/alunos/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matricula, endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setPushStatus("inativo");
    } finally {
      setProcessandoPush(false);
    }
  };

  const toggleTheme = () => {
    if (isDarkMode) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setIsDarkMode(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
      setIsDarkMode(true);
    }
  };

  const primeiroNome = nomeAluno.split(" ")[0];
  const notificacoesNaoLidas =
    notificacoes.filter((n) => n.tempo > ultimoVisto).length +
    (temNovidadeNaoLida ? 1 : 0);

  const marcarTodasLidas = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const agora = Date.now();
    setUltimoVisto(agora);
    localStorage.setItem(`notif_vistas_${matricula}`, agora.toString());
  };

  const toggleNotificacoes = () => {
    const abrindo = !notificacoesAbertas;
    setNotificacoesAbertas(abrindo);
    setMenuAberto(false);

    if (abrindo && notificacoes.length > 0) {
      const maisRecente = notificacoes[0].tempo;
      setUltimoVisto(maisRecente);
      localStorage.setItem(`notif_vistas_${matricula}`, maisRecente.toString());
    }
  };

  return (
    <header className="bg-white/90 dark:bg-slate-900/85 sticky top-0 z-40 border-b border-slate-200 dark:border-white/10 shadow-sm dark:shadow-2xl backdrop-blur-md transition-colors duration-300">
      <div className="max-w-[1536px] w-full px-6 lg:px-8 py-3.5 mx-auto flex justify-between items-center relative transition-all duration-300">
        
        {/* LOGO E PROJETO */}
        <div className="flex items-center gap-3">
          <span className="text-2xl drop-shadow-md select-none">🚀</span>
          <div>
            <h1 className="font-display font-black text-base leading-tight tracking-tight text-slate-800 dark:text-white">
              {nomeProjeto}
            </h1>
            <p className="text-slate-400 dark:text-slate-500 text-[9px] font-mono font-bold mt-0.5">
              {matricula}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          
          {/* THEME BUTTON */}
          <Tooltip content={isDarkMode ? "☀️ Modo Claro" : "🌙 Modo Escuro"} position="bottom">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={toggleTheme}
              className="cursor-pointer p-2 bg-slate-100/70 dark:bg-slate-900/60 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 hover:border-orange-400/50 text-slate-700 dark:text-white rounded-xl transition-all flex items-center justify-center w-10 h-10 shadow-xs"
              aria-label="Alternar tema"
            >
              <span className="text-lg leading-none block select-none">
                {isDarkMode ? "☀️" : "🌙"}
              </span>
            </motion.button>
          </Tooltip>

          {/* CALENDAR QUICK BUTTON */}
          {onAbrirCalendario && (
            <Tooltip content="📅 Calendário & Prazos" position="bottom">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={onAbrirCalendario}
                className="cursor-pointer p-2 bg-slate-100/70 dark:bg-slate-900/60 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 hover:border-orange-400/50 text-orange-600 dark:text-orange-400 rounded-xl transition-all flex items-center justify-center w-10 h-10 shadow-xs"
                aria-label="Abrir calendário"
              >
                <span className="text-lg leading-none block select-none">📅</span>
              </motion.button>
            </Tooltip>
          )}

          {/* NOTIFICATION CONTROLLER */}
          <div className="relative" ref={notifRef}>
            <Tooltip content={notificacoesNaoLidas > 0 ? `🔔 ${notificacoesNaoLidas} novidade(s)` : "🔔 Notificações"} position="bottom">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={toggleNotificacoes}
                className="cursor-pointer relative p-2 bg-slate-100/70 dark:bg-slate-900/60 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 hover:border-orange-400/50 text-slate-700 dark:text-white rounded-xl transition-all flex items-center justify-center w-10 h-10 shadow-xs"
                aria-label="Notificações"
              >
              <span className="text-lg leading-none block select-none">🔔</span>
              {notificacoesNaoLidas > 0 && (
                <span className="absolute top-[-2px] right-[-2px] flex h-4.5 w-4.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-4.5 w-4.5 bg-red-500 text-[9px] font-black items-center justify-center text-white border-2 border-white dark:border-slate-900">
                    {notificacoesNaoLidas > 9 ? "9+" : notificacoesNaoLidas}
                  </span>
                </span>
              )}
            </motion.button>
          </Tooltip>

            <AnimatePresence>
              {notificacoesAbertas && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.98 }}
                  className="absolute right-0 mt-3 w-80 sm:w-88 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden z-50 select-none"
                >
                  <div className="bg-slate-100/70 dark:bg-slate-950/60 p-3.5 sm:p-4 border-b border-slate-200 dark:border-white/10 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display font-black text-slate-800 dark:text-white text-xs uppercase tracking-wider">
                        Notificações
                      </h3>
                      {notificacoesNaoLidas > 0 && (
                        <span className="bg-red-500/15 text-red-600 dark:text-red-400 text-[9px] font-black uppercase px-2 py-0.5 rounded-full border border-red-500/20">
                          {notificacoesNaoLidas} nova(s)
                        </span>
                      )}
                    </div>
                    {notificacoes.length > 0 && (
                      <button
                        onClick={marcarTodasLidas}
                        className="cursor-pointer text-[10px] font-bold text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
                      >
                        Marcar lidas
                      </button>
                    )}
                  </div>

                  {/* Banner de Destaque da Versão da Plataforma */}
                  {onAbrirNovidades && (
                    <div
                      onClick={() => {
                        onAbrirNovidades();
                        setNotificacoesAbertas(false);
                      }}
                      className="p-3 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 hover:from-indigo-500/15 hover:via-purple-500/15 hover:to-pink-500/15 border-b border-indigo-200/50 dark:border-indigo-500/20 flex items-center justify-between gap-2.5 cursor-pointer transition-all group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-pink-500 flex items-center justify-center text-white text-xs shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                          🚀
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-indigo-950 dark:text-indigo-200 truncate leading-tight">
                            Novidades da Plataforma ({versaoAtualizacao})
                          </p>
                          <p className="text-[10px] text-indigo-700 dark:text-indigo-300 font-medium truncate mt-0.5">
                            Toque para ver os novos recursos
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                        →
                      </span>
                    </div>
                  )}

                  {/* Opt-in de Web Push no Celular/PC */}
                  {pushStatus !== "carregando" && pushStatus !== "indisponivel" && (
                    <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                      {pushStatus === "ativo" ? (
                        <>
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            ✅ Avisos no dispositivo ativos
                          </span>
                          <button
                            type="button"
                            onClick={desativarPush}
                            disabled={processandoPush}
                            className="cursor-pointer text-[10px] font-bold text-slate-400 hover:text-red-500 transition-colors"
                          >
                            {processandoPush ? "..." : "Desativar"}
                          </button>
                        </>
                      ) : pushStatus === "ios_precisa_instalar" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPlataformaGuia("ios_safari");
                            setGuiaPushAberto(true);
                            setNotificacoesAbertas(false);
                          }}
                          className="cursor-pointer w-full py-2 px-3 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white text-xs font-bold shadow-sm transition-all active:scale-95"
                        >
                          📱 Instalar App para Avisos (iPhone)
                        </button>
                      ) : pushStatus === "negado" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPlataformaGuia(detectarPlataformaGuia());
                            setGuiaPushAberto(true);
                            setNotificacoesAbertas(false);
                          }}
                          className="cursor-pointer w-full py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-bold transition-all active:scale-95 text-left"
                        >
                          ⚠️ Notificações bloqueadas — Ver como liberar →
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={ativarPush}
                          disabled={processandoPush}
                          className="cursor-pointer w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50"
                        >
                          {processandoPush ? "Ativando..." : "📲 Ativar avisos no celular/PC"}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="max-h-72 overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800">
                    {notificacoes.length === 0 ? (
                      <div className="text-center py-8 px-4">
                        <span className="text-2xl block mb-1">🎉</span>
                        <p className="text-slate-500 dark:text-slate-400 text-xs font-bold">
                          Você está em dia!
                        </p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                          Nenhuma notificação pendente no momento.
                        </p>
                      </div>
                    ) : (
                      notificacoes.map((notif) => {
                        let iconeNotif = "💸";
                        let corBg = "bg-emerald-500/10 border-emerald-500/20";
                        let corTexto = "text-emerald-600 dark:text-emerald-400";
                        const podeClicar = Boolean(onAbrirMissaoPorId && notif.atividadeId);

                        if (notif.tipo === "LIKE") {
                          iconeNotif = "❤️";
                          corBg = "bg-pink-500/10 border-pink-500/20";
                          corTexto = "text-pink-600 dark:text-pink-400";
                        } else if (notif.tipo === "DEVOLVIDA") {
                          iconeNotif = "⚠️";
                          corBg = "bg-red-500/10 border-red-500/20";
                          corTexto = "text-red-600 dark:text-red-400";
                        } else if (notif.tipo === "AVALIADA") {
                          iconeNotif = "⭐";
                          corBg = "bg-amber-500/10 border-amber-500/20";
                          corTexto = "text-amber-600 dark:text-amber-400";
                        }

                        return (
                          <div
                            key={notif.id}
                            onClick={() => {
                              if (podeClicar && onAbrirMissaoPorId && notif.atividadeId) {
                                onAbrirMissaoPorId(notif.atividadeId);
                                setNotificacoesAbertas(false);
                              }
                            }}
                            className={`p-3.5 transition-colors flex gap-3 items-start text-left ${
                              podeClicar
                                ? "cursor-pointer hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20"
                                : "hover:bg-slate-50/50 dark:hover:bg-white/5"
                            }`}
                          >
                            <div className={`p-2 rounded-xl shrink-0 text-sm ${corBg} border ${corTexto} flex items-center justify-center`}>
                              {iconeNotif}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs text-slate-700 dark:text-slate-300 leading-normal font-semibold">
                                {notif.mensagem}
                              </p>
                              <div className="flex items-center justify-between gap-2 mt-1">
                                {notif.xp > 0 && (
                                  <p className="text-[10px] text-orange-600 dark:text-orange-400 font-black uppercase tracking-wider font-mono">
                                    +{notif.xp} XP creditados
                                  </p>
                                )}
                                {podeClicar && (
                                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline ml-auto flex items-center gap-0.5">
                                    Abrir missão ↗
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* PROFILE CONTROL */}
          <div className="relative" ref={menuRef}>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setMenuAberto(!menuAberto);
                setNotificacoesAbertas(false);
              }}
              className="cursor-pointer flex items-center gap-2.5 bg-slate-100/70 dark:bg-slate-900/60 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 p-1.5 pr-3.5 rounded-full transition-colors text-slate-700 dark:text-white shadow-xs"
            >
              <div className="bg-gradient-to-tr from-orange-500 to-slate-900 text-white font-black h-8 w-8 rounded-full flex items-center justify-center shadow-inner relative select-none">
                <div className="absolute inset-0 bg-white/10 rounded-full" />
                {primeiroNome.charAt(0)}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-black leading-tight text-slate-800 dark:text-white">
                  {primeiroNome}
                </p>
                <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold truncate w-20 mt-0.5">
                  {turma}
                </p>
              </div>
              <span className="text-slate-400 font-bold text-[9px] ml-1">
                ▼
              </span>
            </motion.button>

            <AnimatePresence>
              {menuAberto && (
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12, scale: 0.96 }}
                  transition={{ type: "spring", damping: 25, stiffness: 350 }}
                  className="absolute right-0 mt-3 w-80 sm:w-84 bg-white/98 dark:bg-slate-950/98 backdrop-blur-2xl rounded-3xl shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden z-50 select-none transition-colors duration-300"
                >
                  {/* CABEÇALHO DO POPOVER COM IDENTIDADE DO ALUNO */}
                  <div className="p-4 bg-gradient-to-br from-orange-50/80 via-amber-50/30 to-white dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 border-b border-slate-200 dark:border-white/10 flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-slate-900 text-white font-black flex items-center justify-center text-xl shadow-inner shrink-0 relative">
                      <div className="absolute inset-0 bg-white/10 rounded-2xl" />
                      {primeiroNome.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black text-slate-800 dark:text-white truncate leading-tight">
                        {nomeAluno}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate mt-0.5">
                        Matrícula: {matricula}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="px-2 py-0.5 rounded-md bg-orange-500/10 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 text-[10px] font-bold border border-orange-500/20 dark:border-orange-500/30">
                          {turma}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Ativo
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* CORPO DO MENU DIVIDIDO EM SEÇÕES */}
                  <div className="p-3 space-y-3">
                    {/* SEÇÃO 1: JORNADA & CONQUISTAS */}
                    <div>
                      <p className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                        Sua Jornada
                      </p>
                      <div className="space-y-1">
                        <button
                          onClick={() => {
                            onAbrirPerfil();
                            setMenuAberto(false);
                          }}
                          className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-bold hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-all flex items-center gap-3 group"
                        >
                          <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                            👤
                          </span>
                          <span className="flex-1">Meu Perfil Completo</span>
                        </button>

                        <button
                          onClick={() => {
                            onAbrirRanking();
                            setMenuAberto(false);
                          }}
                          className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-bold hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-all flex items-center gap-3 group"
                        >
                          <span className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                            🏆
                          </span>
                          <span className="flex-1">Ranking Geral</span>
                        </button>

                        {onAbrirCertificados && (
                          <button
                            onClick={() => {
                              onAbrirCertificados();
                              setMenuAberto(false);
                            }}
                            className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 font-bold bg-emerald-50/60 dark:bg-emerald-500/10 hover:bg-emerald-100/60 dark:hover:bg-emerald-500/20 rounded-xl transition-all flex items-center justify-between group border border-emerald-200 dark:border-emerald-500/20"
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                                📜
                              </span>
                              <span>Certificados Oficiais PFT</span>
                            </div>
                            {totalCertificados > 0 && (
                              <span className="bg-emerald-600 text-white text-[10px] px-2 py-0.5 rounded-full font-black font-mono shadow-sm">
                                {totalCertificados}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* SEÇÃO 2: SALA DE AULA & EXPLORAÇÃO */}
                    <div className="pt-2 border-t border-slate-100 dark:border-white/5">
                      <p className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                        Sala & Exploração
                      </p>
                      <div className="space-y-1">
                        {onAbrirCalendario && (
                          <button
                            onClick={() => {
                              onAbrirCalendario();
                              setMenuAberto(false);
                            }}
                            className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-bold hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-all flex items-center gap-3 group"
                          >
                            <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                              📅
                            </span>
                            <span className="flex-1">Calendário & Prazos</span>
                          </button>
                        )}

                        <button
                          onClick={() => {
                            onAbrirFrequencia();
                            setMenuAberto(false);
                          }}
                          className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-bold hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-all flex items-center gap-3 group"
                        >
                          <span className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/20 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                            📊
                          </span>
                          <span className="flex-1">Frequência Escolar</span>
                        </button>

                        <button
                          onClick={() => {
                            window.location.href = "/hall-da-fama";
                          }}
                          className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 font-bold hover:bg-amber-50 dark:hover:bg-amber-500/10 rounded-xl transition-all flex items-center gap-3 group"
                        >
                          <span className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                            🏛️
                          </span>
                          <span className="flex-1">Hall da Fama</span>
                        </button>

                        {onAbrirNovidades && (
                          <button
                            onClick={() => {
                              onAbrirNovidades();
                              setMenuAberto(false);
                            }}
                            className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-indigo-700 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 font-bold bg-indigo-50/60 dark:bg-indigo-500/10 hover:bg-indigo-100/60 dark:hover:bg-indigo-500/20 rounded-xl transition-all flex items-center justify-between group border border-indigo-200/60 dark:border-indigo-500/20"
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                                🚀
                              </span>
                              <span>Novidades da Plataforma</span>
                            </div>
                            <span className="bg-indigo-600 text-white text-[10px] px-2 py-0.5 rounded-full font-black font-mono shadow-xs">
                              {versaoAtualizacao}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RODAPÉ DO MENU COM LOGOUT */}
                  <div className="p-2.5 bg-slate-50/80 dark:bg-slate-950/60 border-t border-slate-100 dark:border-white/5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        onLogout();
                      }}
                      className="cursor-pointer w-full text-left px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-bold hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all flex items-center gap-3 group"
                    >
                      <span className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
                        🚪
                      </span>
                      <span>Encerrar Sessão</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <PushGuiaModal
        isOpen={guiaPushAberto}
        onClose={() => setGuiaPushAberto(false)}
        plataformaInicial={plataformaGuia}
        onVerificarNovamente={async () => {
          if (typeof Notification !== "undefined" && Notification.permission !== "denied") {
            await ativarPush();
            setGuiaPushAberto(false);
          } else {
            toast(
              "Ainda aparece bloqueado no navegador. Siga os 3 passos e recarregue a página.",
              "warning"
            );
          }
        }}
      />
    </header>
  );
}
