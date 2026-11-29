"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Sparkles,
  Copy,
  ExternalLink,
  RefreshCw,
  MessageSquare,
  Code2,
  Cpu,
  Save,
  Bell,
  Calendar,
  ArrowLeft,
} from "lucide-react";
import Header from "@/src/components/Header";
import PftBackgroundPattern from "@/src/components/PftBackgroundPattern";
import { useToast } from "@/src/contexts/ToastContext";
import type {
  CodePenBundle,
  EncontroCronograma,
  PacotePlanejamentoSemanal,
} from "@/src/types";

function parseDataBr(dataStr: string): number {
  const [d, m, a] = dataStr.split("/").map(Number);
  if (!d || !m || !a) return 0;
  return new Date(a, m - 1, d).getTime();
}

function abrirNoCodePen(bundle: CodePenBundle) {
  const form = document.createElement("form");
  form.action = "https://codepen.io/pen/define";
  form.method = "POST";
  form.target = "_blank";

  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "data";
  input.value = JSON.stringify({
    title: bundle.titulo || "TrilhaTech CodePen",
    html: bundle.html || "",
    css: bundle.css || "",
    js: bundle.js || "",
  });

  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
  document.body.removeChild(form);
}

function montarSrcDoc(bundle: CodePenBundle): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<style>${bundle.css || ""}</style>
</head>
<body>
${bundle.html || ""}
<script>
try {
${bundle.js || ""}
} catch (e) { console.error(e); }
</script>
</body>
</html>`;
}

export default function PlanejamentoPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [nomeUsuario] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("usuarioLogado") || "" : ""
  );
  const [montado, setMontado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [atualizandoCrono, setAtualizandoCrono] = useState(false);

  const [encontros, setEncontros] = useState<EncontroCronograma[]>([]);
  const [pacotesSalvos, setPacotesSalvos] = useState<Record<string, PacotePlanejamentoSemanal>>({});
  const [filtroTurma, setFiltroTurma] = useState<"TODAS" | "1" | "2">("TODAS");
  const [encontroSelecionadoId, setEncontroSelecionadoId] = useState<string>("");

  const [abaAtiva, setAbaAtiva] = useState<"whatsapp" | "miniprojeto" | "laboratorio">("whatsapp");
  const [subAbaCode, setSubAbaCode] = useState<"preview" | "html" | "css" | "js" | "roteiro">("preview");

  const [horarioAula, setHorarioAula] = useState("13h");
  const [observacaoExtra, setObservacaoExtra] = useState("");
  const [modeloLab, setModeloLab] = useState<"mindmap_ide" | "simulador_abas">("mindmap_ide");
  const [gerandoEtapa, setGerandoEtapa] = useState<string | null>(null);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  const [whatsappEdit, setWhatsappEdit] = useState("");

  const carregarCronograma = useCallback(
    async (refresh = false) => {
      if (refresh) setAtualizandoCrono(true);
      try {
        const res = await fetch(`/api/tutor/planejamento${refresh ? "?refresh=1" : ""}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          status: string;
          encontros?: EncontroCronograma[];
          pacotesSalvos?: Record<string, PacotePlanejamentoSemanal>;
          mensagem?: string;
        };

        if (data.status === "sucesso" && data.encontros) {
          setEncontros(data.encontros);
          setPacotesSalvos(data.pacotesSalvos || {});

          if (!encontroSelecionadoId && data.encontros.length > 0) {
            const hojeTs = Date.now() - 86400000;
            const proximo =
              data.encontros.find((e) => parseDataBr(e.data) >= hojeTs) ||
              data.encontros[data.encontros.length - 1];
            setEncontroSelecionadoId(proximo.id);
          }
        } else {
          toast(data.mensagem || "Erro ao carregar cronograma.", "error");
        }
      } catch {
        toast("Falha ao conectar com a API de planejamento.", "error");
      } finally {
        setCarregando(false);
        setAtualizandoCrono(false);
      }
    },
    [encontroSelecionadoId, toast]
  );

  useEffect(() => {
    setMontado(true);
    if (!nomeUsuario) {
      window.location.href = "/";
      return;
    }
    carregarCronograma(false);
  }, [nomeUsuario, carregarCronograma]);

  const encontrosFiltrados = useMemo(() => {
    return encontros.filter((e) => {
      if (filtroTurma === "1") return e.turma.includes("1");
      if (filtroTurma === "2") return e.turma.includes("2");
      return true;
    });
  }, [encontros, filtroTurma]);

  const encontroAtual = useMemo(
    () => encontros.find((e) => e.id === encontroSelecionadoId) || null,
    [encontros, encontroSelecionadoId]
  );

  const pacoteAtual = useMemo(
    () => (encontroSelecionadoId ? pacotesSalvos[encontroSelecionadoId] || null : null),
    [encontroSelecionadoId, pacotesSalvos]
  );

  useEffect(() => {
    setWhatsappEdit(pacoteAtual?.whatsappMensagem || "");
  }, [pacoteAtual]);

  const gerarEtapa = async (etapa: "whatsapp" | "miniprojeto" | "laboratorio") => {
    if (!encontroAtual) return;
    setGerandoEtapa(etapa);
    try {
      const res = await fetch("/api/tutor/planejamento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          encontroId: encontroAtual.id,
          etapa,
          horarioAula,
          observacaoExtra,
          modeloLab,
        }),
      });
      const data = (await res.json()) as {
        status: string;
        pacote?: PacotePlanejamentoSemanal;
        mensagem?: string;
      };
      if (data.status === "sucesso" && data.pacote) {
        setPacotesSalvos((prev) => ({
          ...prev,
          [encontroAtual.id]: data.pacote as PacotePlanejamentoSemanal,
        }));
        toast(`Etapa "${etapa}" gerada com sucesso!`, "success");
      } else {
        toast(data.mensagem || "Erro ao gerar conteúdo com IA.", "error");
      }
    } catch {
      toast("Erro de conexão ao gerar conteúdo.", "error");
    } finally {
      setGerandoEtapa(null);
    }
  };

  const salvarWhatsappEditado = async () => {
    if (!encontroAtual) return;
    setSalvandoEdicao(true);
    try {
      const res = await fetch("/api/tutor/planejamento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          encontroId: encontroAtual.id,
          etapa: "salvar_edicao",
          whatsappMensagem: whatsappEdit,
        }),
      });
      const data = (await res.json()) as {
        status: string;
        pacote?: PacotePlanejamentoSemanal;
      };
      if (data.status === "sucesso" && data.pacote) {
        setPacotesSalvos((prev) => ({
          ...prev,
          [encontroAtual.id]: data.pacote as PacotePlanejamentoSemanal,
        }));
        toast("Texto salvo no planejamento da semana!", "success");
      }
    } catch {
      toast("Erro ao salvar edição.", "error");
    } finally {
      setSalvandoEdicao(false);
    }
  };

  const dispararPushResumo = async () => {
    if (!encontroAtual) return;
    const turmaAlvo = encontroAtual.turma.includes("1") ? "1º Ano" : "2º Ano";
    try {
      const res = await fetch("/api/tutor/notificacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disparar_aviso",
          turmaAlvo,
          titulo: `🚀 Aula de Hoje (${encontroAtual.modulo})`,
          mensagem: `Aulas ${encontroAtual.aulasStr} às ${horarioAula}! Confira o resumo enviado no WhatsApp e prepare-se para codar.`,
        }),
      });
      const data = (await res.json()) as { status: string; mensagem?: string };
      if (data.status === "sucesso") {
        toast(data.mensagem || "Push enviado para a turma!", "success");
      } else {
        toast(data.mensagem || "Erro ao enviar Push.", "error");
      }
    } catch {
      toast("Erro ao disparar Push.", "error");
    }
  };

  const copiarTexto = (texto: string, label: string) => {
    navigator.clipboard.writeText(texto);
    toast(`${label} copiado!`, "success");
  };

  const bundleAtivo: CodePenBundle | undefined =
    abaAtiva === "miniprojeto" ? pacoteAtual?.miniprojeto : pacoteAtual?.laboratorio;

  if (!montado) return null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 relative overflow-x-hidden">
      <PftBackgroundPattern />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 relative z-10">
        <Header
          carregando={carregando}
          nomeUsuario={nomeUsuario}
          onLogout={() => {
            localStorage.removeItem("usuarioLogado");
            router.push("/");
          }}
        />

        {/* Topo */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <button
              type="button"
              onClick={() => router.push("/trilhatech")}
              className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 mb-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Voltar ao Painel Gestão
            </button>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-slate-900 dark:text-white flex items-center gap-2.5">
              <span>🧠</span> Central de Planejamento Semanal IA
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Lê automaticamente o Cronograma, Matriz Instrucional, Slides e Miniprojetos para gerar WhatsApp + CodePen.
            </p>
          </div>

          <button
            type="button"
            onClick={() => carregarCronograma(true)}
            disabled={atualizandoCrono}
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold shadow-xs hover:border-indigo-500/50 transition-all active:scale-95 disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${atualizandoCrono ? "animate-spin" : ""}`} />
            {atualizandoCrono ? "Sincronizando..." : "Atualizar Cronograma"}
          </button>
        </div>

        {carregando ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
            <div className="lg:col-span-4 h-[520px] bg-slate-200 dark:bg-slate-800 rounded-3xl" />
            <div className="lg:col-span-8 h-[520px] bg-slate-200 dark:bg-slate-800 rounded-3xl" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* COLUNA ESQUERDA: LISTA DE ENCONTROS DO CRONOGRAMA */}
            <aside className="lg:col-span-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-white/10 rounded-3xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-indigo-500" />
                  Encontros ({encontrosFiltrados.length})
                </h2>

                <div className="flex gap-1">
                  {(["TODAS", "1", "2"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFiltroTurma(t)}
                      className={`cursor-pointer px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all active:scale-95 ${
                        filtroTurma === t
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {t === "TODAS" ? "Todas" : `${t}º Ano`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[540px] overflow-y-auto space-y-2 pr-1">
                {encontrosFiltrados.map((enc) => {
                  const selecionado = enc.id === encontroSelecionadoId;
                  const salvo = pacotesSalvos[enc.id];
                  const completo =
                    Boolean(salvo?.whatsappMensagem) &&
                    (!enc.temMiniprojeto || Boolean(salvo?.miniprojeto)) &&
                    Boolean(salvo?.laboratorio);

                  return (
                    <button
                      key={enc.id}
                      type="button"
                      onClick={() => setEncontroSelecionadoId(enc.id)}
                      className={`cursor-pointer w-full text-left p-3.5 rounded-2xl border transition-all active:scale-[0.99] ${
                        selecionado
                          ? "bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 shadow-sm"
                          : "bg-slate-50/70 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800 hover:border-indigo-400/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                          {enc.data} • {enc.turma}
                        </span>
                        {completo ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            ✅ Completo
                          </span>
                        ) : salvo ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            ⚡ Parcial
                          </span>
                        ) : null}
                      </div>

                      <p className="text-sm font-bold text-slate-800 dark:text-white mt-1 truncate">
                        {enc.modulo} — Aulas {enc.aulasStr}
                      </p>

                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {enc.temMiniprojeto && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-300">
                            🧩 Miniprojeto (Aula {enc.aulaMiniprojeto})
                          </span>
                        )}
                        {enc.observacao && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate max-w-full">
                            {enc.observacao}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* COLUNA DIREITA: ESTÚDIO DE GERAÇÃO */}
            <section className="lg:col-span-8 space-y-5">
              {!encontroAtual ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-10 text-center text-slate-500">
                  Selecione um encontro na lista ao lado para gerar o material da semana.
                </div>
              ) : (
                <>
                  {/* Resumo do Encontro + Parâmetros */}
                  <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-white/10 rounded-3xl p-5 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {encontroAtual.data} ({encontroAtual.diaSemana}) • {encontroAtual.turma}
                        </span>
                        <h2 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                          {encontroAtual.modulo} — Aulas {encontroAtual.aulasStr}
                        </h2>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          Horário:
                        </label>
                        <input
                          type="text"
                          value={horarioAula}
                          onChange={(e) => setHorarioAula(e.target.value)}
                          className="w-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-bold text-center outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <input
                      type="text"
                      value={observacaoExtra}
                      onChange={(e) => setObservacaoExtra(e.target.value)}
                      placeholder="Observação extra opcional para a IA (ex: Aula presencial no laboratório, foco no projeto...)"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
                    />

                    {/* Abas dos 3 entregáveis */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setAbaAtiva("whatsapp")}
                        className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                          abaAtiva === "whatsapp"
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <MessageSquare className="w-4 h-4" />
                        1. WhatsApp Pré-Aula
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAbaAtiva("miniprojeto");
                          setSubAbaCode("preview");
                        }}
                        className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                          abaAtiva === "miniprojeto"
                            ? "bg-violet-600 text-white shadow-sm"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <Code2 className="w-4 h-4" />
                        2. Miniprojeto (CodePen)
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAbaAtiva("laboratorio");
                          setSubAbaCode("preview");
                        }}
                        className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                          abaAtiva === "laboratorio"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <Cpu className="w-4 h-4" />
                        3. Lab Mapa Mental + IDE
                      </button>
                    </div>
                  </div>

                  {/* CONTEÚDO DA ABA 1: WHATSAPP */}
                  {abaAtiva === "whatsapp" && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 rounded-3xl p-5 shadow-sm space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-black text-slate-800 dark:text-white">
                          Mensagem Pronta para o Grupo da Turma
                        </h3>

                        <button
                          type="button"
                          onClick={() => gerarEtapa("whatsapp")}
                          disabled={gerandoEtapa !== null}
                          className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50"
                        >
                          <Sparkles className="w-4 h-4" />
                          {gerandoEtapa === "whatsapp"
                            ? "Analisando Slides & Gerando..."
                            : whatsappEdit
                              ? "Regenerar com IA"
                              : "Gerar Resumo WhatsApp"}
                        </button>
                      </div>

                      <textarea
                        rows={14}
                        value={whatsappEdit}
                        onChange={(e) => setWhatsappEdit(e.target.value)}
                        placeholder="Clique em 'Gerar Resumo WhatsApp' para a IA ler o cronograma, a matriz e os slides automaticamente..."
                        className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs sm:text-sm font-mono leading-relaxed text-slate-800 dark:text-slate-200 outline-none focus:border-emerald-500"
                      />

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={dispararPushResumo}
                          className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold transition-all active:scale-95"
                        >
                          <Bell className="w-4 h-4" /> Notificar Push no Portal
                        </button>

                        <button
                          type="button"
                          onClick={salvarWhatsappEditado}
                          disabled={salvandoEdicao || !whatsappEdit}
                          className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white text-xs font-bold transition-all active:scale-95 disabled:opacity-50"
                        >
                          <Save className="w-4 h-4" /> {salvandoEdicao ? "Salvando..." : "Salvar Edição"}
                        </button>

                        <button
                          type="button"
                          onClick={() => copiarTexto(whatsappEdit, "Mensagem do WhatsApp")}
                          disabled={!whatsappEdit}
                          className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all active:scale-95 disabled:opacity-50"
                        >
                          <Copy className="w-4 h-4" /> Copiar para WhatsApp
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* CONTEÚDO DAS ABAS 2 E 3: MINIPROJETO & LABORATÓRIO CODEPEN */}
                  {(abaAtiva === "miniprojeto" || abaAtiva === "laboratorio") && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 rounded-3xl p-5 shadow-sm space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-black text-slate-800 dark:text-white">
                            {bundleAtivo?.titulo ||
                              (abaAtiva === "miniprojeto"
                                ? "Resolução do Miniprojeto (CodePen)"
                                : "Laboratório Visual Interativo (Mapa Mental + IDE)")}
                          </h3>
                          {bundleAtivo?.explicacao && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {bundleAtivo.explicacao}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {abaAtiva === "laboratorio" && (
                            <select
                              value={modeloLab}
                              onChange={(e) =>
                                setModeloLab(e.target.value as "mindmap_ide" | "simulador_abas")
                              }
                              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500"
                            >
                              <option value="mindmap_ide">🧠 Mapa Mental + IDE VS Code</option>
                              <option value="simulador_abas">🧪 Simulador em Abas (Painéis)</option>
                            </select>
                          )}

                          {bundleAtivo && (
                            <button
                              type="button"
                              onClick={() => abrirNoCodePen(bundleAtivo)}
                              className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black shadow-sm transition-all active:scale-95"
                            >
                              <ExternalLink className="w-4 h-4" /> Abrir no CodePen
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => gerarEtapa(abaAtiva)}
                            disabled={gerandoEtapa !== null}
                            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4" />
                            {gerandoEtapa === abaAtiva
                              ? "Construindo Código..."
                              : bundleAtivo
                                ? "Regenerar Código"
                                : abaAtiva === "miniprojeto"
                                  ? "Gerar Miniprojeto"
                                  : "Gerar Laboratório Visual"}
                          </button>
                        </div>
                      </div>

                      {!bundleAtivo ? (
                        <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                          Clique no botão acima para a IA ler os slides e o `.docx` e montar o código HTML, CSS e JS pronto para o CodePen.
                        </div>
                      ) : (
                        <>
                          {/* Sub-abas do CodePen */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                            <div className="flex flex-wrap gap-1.5">
                              {(["preview", "html", "css", "js", "roteiro"] as const).map((sub) => (
                                <button
                                  key={sub}
                                  type="button"
                                  onClick={() => setSubAbaCode(sub)}
                                  className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-all active:scale-95 ${
                                    subAbaCode === sub
                                      ? "bg-indigo-600 text-white"
                                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                  }`}
                                >
                                  {sub === "preview" ? "👁️ Preview" : sub === "roteiro" ? "🎙️ Roteiro Sala" : sub}
                                </button>
                              ))}
                            </div>

                            {(subAbaCode === "html" || subAbaCode === "css" || subAbaCode === "js") && (
                              <button
                                type="button"
                                onClick={() =>
                                  copiarTexto(bundleAtivo[subAbaCode] || "", subAbaCode.toUpperCase())
                                }
                                className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold active:scale-95"
                              >
                                <Copy className="w-3.5 h-3.5" /> Copiar {subAbaCode.toUpperCase()}
                              </button>
                            )}
                          </div>

                          {subAbaCode === "preview" ? (
                            <iframe
                              title="Preview CodePen"
                              srcDoc={montarSrcDoc(bundleAtivo)}
                              sandbox="allow-scripts"
                              className="w-full h-[520px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950"
                            />
                          ) : subAbaCode === "roteiro" ? (
                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed">
                              {bundleAtivo.roteiroSala || "Nenhum roteiro gerado."}
                            </div>
                          ) : (
                            <pre className="p-4 rounded-2xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-[520px] leading-relaxed">
                              <code>{bundleAtivo[subAbaCode] || "// Sem código nesta aba"}</code>
                            </pre>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
