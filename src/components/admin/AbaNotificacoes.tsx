"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Bell, Send, Sparkles, Clock, Users, ShieldCheck } from "lucide-react";
import { useToast } from "@/src/contexts/ToastContext";
import type { RegrasNotificacoesConfig } from "@/src/types";

interface EstatisticasPush {
  totalAlunosAtivos: number;
  alunosComPush: number;
  totalDispositivos: number;
  vapidConfigurado: boolean;
}

const DIAS_SEMANA = [
  { id: 0, label: "Dom" },
  { id: 1, label: "Seg" },
  { id: 2, label: "Ter" },
  { id: 3, label: "Qua" },
  { id: 4, label: "Qui" },
  { id: 5, label: "Sex" },
  { id: 6, label: "Sáb" },
];

export default function AbaNotificacoes() {
  const { toast } = useToast();
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [disparandoAviso, setDisparandoAviso] = useState(false);
  const [executandoCobranca, setExecutandoCobranca] = useState(false);

  const [regras, setRegras] = useState<RegrasNotificacoesConfig>({
    ativo: true,
    notificarXpBadges: true,
    notificarCorrecoes: true,
    notificarNovasAtividades: true,
    modoIncentivo: true,
    cobrancaAutomatica: {
      ativo: true,
      diasSemana: [3, 5],
      horaDisparo: "18:00",
    },
  });

  const [stats, setStats] = useState<EstatisticasPush>({
    totalAlunosAtivos: 0,
    alunosComPush: 0,
    totalDispositivos: 0,
    vapidConfigurado: false,
  });

  const [avisoTurma, setAvisoTurma] = useState("TODAS");
  const [avisoTitulo, setAvisoTitulo] = useState("");
  const [avisoMensagem, setAvisoMensagem] = useState("");

  const carregarDados = useCallback(async () => {
    try {
      const res = await fetch("/api/tutor/notificacoes", { cache: "no-store" });
      const data = (await res.json()) as {
        status: string;
        regras?: RegrasNotificacoesConfig;
        estatisticas?: EstatisticasPush;
      };
      if (data.status === "sucesso") {
        if (data.regras) setRegras(data.regras);
        if (data.estatisticas) setStats(data.estatisticas);
      }
    } catch {
      toast("Erro ao carregar configurações de notificações.", "error");
    } finally {
      setCarregando(false);
    }
  }, [toast]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const salvarRegras = async () => {
    setSalvando(true);
    try {
      const res = await fetch("/api/tutor/notificacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "salvar_regras", regras }),
      });
      const data = (await res.json()) as { status: string; mensagem?: string };
      if (data.status === "sucesso") {
        toast(data.mensagem || "Regras de notificações salvas!", "success");
      } else {
        toast(data.mensagem || "Erro ao salvar regras.", "error");
      }
    } catch {
      toast("Falha de conexão ao salvar.", "error");
    } finally {
      setSalvando(false);
    }
  };

  const toggleDia = (diaId: number) => {
    setRegras((prev) => {
      const existe = prev.cobrancaAutomatica.diasSemana.includes(diaId);
      const dias = existe
        ? prev.cobrancaAutomatica.diasSemana.filter((d) => d !== diaId)
        : [...prev.cobrancaAutomatica.diasSemana, diaId].sort((a, b) => a - b);
      return {
        ...prev,
        cobrancaAutomatica: { ...prev.cobrancaAutomatica, diasSemana: dias },
      };
    });
  };

  const handleDispararAviso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avisoMensagem.trim()) {
      toast("Escreva a mensagem do aviso antes de enviar.", "warning");
      return;
    }
    setDisparandoAviso(true);
    try {
      const res = await fetch("/api/tutor/notificacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disparar_aviso",
          turmaAlvo: avisoTurma,
          titulo: avisoTitulo.trim() || "📢 Aviso do Tutor",
          mensagem: avisoMensagem.trim(),
        }),
      });
      const data = (await res.json()) as { status: string; mensagem?: string };
      if (data.status === "sucesso") {
        toast(data.mensagem || "Aviso enviado!", "success");
        setAvisoTitulo("");
        setAvisoMensagem("");
      } else {
        toast(data.mensagem || "Não foi possível enviar o aviso.", "error");
      }
    } catch {
      toast("Erro ao disparar aviso.", "error");
    } finally {
      setDisparandoAviso(false);
    }
  };

  const handleExecutarCobrancaAgora = async () => {
    setExecutandoCobranca(true);
    try {
      const res = await fetch("/api/cron/lembrete-entregas?forcar=1");
      const data = (await res.json()) as {
        status: string;
        notificados?: number;
        pushEnviados?: number;
        mensagem?: string;
        motivo?: string;
      };
      if (data.status === "sucesso") {
        toast(
          `Cobrança executada: ${data.notificados || 0} aluno(s) notificado(s) (${data.pushEnviados || 0} push).`,
          "success"
        );
      } else {
        toast(data.motivo || data.mensagem || "Cobrança não executada.", "warning");
      }
    } catch {
      toast("Erro ao executar cobrança manual.", "error");
    } finally {
      setExecutandoCobranca(false);
    }
  };

  if (carregando) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPIs Web Push */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Alunos com Push Ativo
            </p>
            <p className="text-2xl font-black text-slate-800 dark:text-white">
              {stats.alunosComPush}{" "}
              <span className="text-sm font-semibold text-slate-400">
                / {stats.totalAlunosAtivos}
              </span>
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Bell className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Dispositivos Conectados
            </p>
            <p className="text-2xl font-black text-slate-800 dark:text-white">
              {stats.totalDispositivos}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center gap-4 shadow-sm">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              stats.vapidConfigurado
                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400"
            }`}
          >
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Motor Web Push (VAPID)
            </p>
            <p className="text-sm font-black text-slate-800 dark:text-white mt-0.5">
              {stats.vapidConfigurado ? "✅ Chaves Ativas" : "⚠️ Configurar .env"}
            </p>
          </div>
        </div>
      </div>

      {/* Automação e Gatilhos */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-500" />
              Automação de Notificações (In-App + Push)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Controle quais eventos disparam notificações no sininho e no celular/PC dos alunos.
            </p>
          </div>

          <label className="inline-flex items-center gap-3 cursor-pointer select-none">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Sistema Geral {regras.ativo ? "Ligado" : "Pausado"}
            </span>
            <input
              type="checkbox"
              checked={regras.ativo}
              onChange={(e) => setRegras({ ...regras, ativo: e.target.checked })}
              className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={regras.notificarXpBadges}
              onChange={(e) =>
                setRegras({ ...regras, notificarXpBadges: e.target.checked })
              }
              className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
            />
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                XP, Bônus & Badges
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Avisa ao ganhar XP manual, conquistas ou premiação de ranking.
              </p>
            </div>
          </label>

          <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={regras.notificarCorrecoes}
              onChange={(e) =>
                setRegras({ ...regras, notificarCorrecoes: e.target.checked })
              }
              className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
            />
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                Correções & Devoluções
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Avisa na hora quando uma entrega é avaliada ou devolvida para ajuste.
              </p>
            </div>
          </label>

          <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={regras.notificarNovasAtividades}
              onChange={(e) =>
                setRegras({
                  ...regras,
                  notificarNovasAtividades: e.target.checked,
                })
              }
              className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
            />
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                Atividades da Semana
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dispara aviso para a turma ao publicar novas missões no portal.
              </p>
            </div>
          </label>

          <label className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={regras.modoIncentivo !== false}
              onChange={(e) =>
                setRegras({
                  ...regras,
                  modoIncentivo: e.target.checked,
                })
              }
              className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
            />
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                🔥 Modo Incentivo (Duolingo)
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ultrapassagens no ranking, ofensivas, patente próxima e duelos (com trava anti-spam).
              </p>
            </div>
          </label>
        </div>

        {/* Cobrança Automática */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <p className="text-sm font-black text-slate-800 dark:text-white">
                  Cobrança Automática de Entregas Pendentes
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Envia 1 resumo consolidado apenas para alunos com missões abertas ou devolvidas.
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {regras.cobrancaAutomatica.ativo ? "Ativa" : "Desativada"}
              </span>
              <input
                type="checkbox"
                checked={regras.cobrancaAutomatica.ativo}
                onChange={(e) =>
                  setRegras({
                    ...regras,
                    cobrancaAutomatica: {
                      ...regras.cobrancaAutomatica,
                      ativo: e.target.checked,
                    },
                  })
                }
                className="w-5 h-5 accent-amber-500 cursor-pointer"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap gap-2">
              {DIAS_SEMANA.map((dia) => {
                const selecionado = regras.cobrancaAutomatica.diasSemana.includes(
                  dia.id
                );
                return (
                  <button
                    key={dia.id}
                    type="button"
                    onClick={() => toggleDia(dia.id)}
                    className={`cursor-pointer px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                      selecionado
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {dia.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleExecutarCobrancaAgora}
              disabled={executandoCobranca}
              className="cursor-pointer px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-all active:scale-95 disabled:opacity-50"
            >
              {executandoCobranca ? "Enviando..." : "⚡ Executar Cobrança Agora"}
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={salvarRegras}
            disabled={salvando}
            className="cursor-pointer px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold text-sm shadow-md transition-all active:scale-95 disabled:opacity-50"
          >
            {salvando ? "Salvando..." : "Salvar Regras de Notificações"}
          </motion.button>
        </div>
      </div>

      {/* Disparo Manual para Turma */}
      <form
        onSubmit={handleDispararAviso}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4"
      >
        <h3 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
          <Send className="w-4 h-4 text-emerald-500" />
          Disparar Aviso Manual para Turma
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1.5">
              Turma Alvo
            </label>
            <select
              value={avisoTurma}
              onChange={(e) => setAvisoTurma(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="TODAS">Todas as Turmas Ativas</option>
              <option value="1º Ano">Turma 1 - 1º Ano</option>
              <option value="2º Ano">Turma 2 - 2º Ano</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1.5">
              Título do Push
            </label>
            <input
              type="text"
              value={avisoTitulo}
              onChange={(e) => setAvisoTitulo(e.target.value)}
              placeholder="Ex: 📢 Atividades da Semana Liberadas!"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1.5">
            Mensagem
          </label>
          <textarea
            rows={3}
            value={avisoMensagem}
            onChange={(e) => setAvisoMensagem(e.target.value)}
            placeholder="Digite o comunicado que aparecerá no sininho e na notificação do celular..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={disparandoAviso}
            className="cursor-pointer px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-all active:scale-95 disabled:opacity-50"
          >
            {disparandoAviso ? "Enviando..." : "Enviar Aviso Agora"}
          </button>
        </div>
      </form>
    </div>
  );
}
