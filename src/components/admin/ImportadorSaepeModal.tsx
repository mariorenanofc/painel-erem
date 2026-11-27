"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMotionConfig } from "@/src/lib/motion";
import { useToast } from "@/src/contexts/ToastContext";
import { apiTutor } from "@/src/services/api";

export interface AlunoBaseLocal {
  matricula: string;
  nome: string;
  turma: string;
  statusTrilha: string;
}

interface AlunoParseado {
  matricula: string;
  nome: string;
  turma: string;
  dataNasc?: string;
}

interface ImportadorSaepeModalProps {
  isOpen: boolean;
  onClose: () => void;
  alunosAtuais: AlunoBaseLocal[];
  onSuccess: () => Promise<void>;
}

/**
 * Faz o parse de linhas CSV/TSV (copiadas do Excel/SAEPE ou arquivo .csv).
 * Aceita separadores ";", "," ou TAB.
 */
function parsearLinhasSaepe(texto: string): AlunoParseado[] {
  const linhas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const resultado: AlunoParseado[] = [];
  const vistos = new Set<string>();

  for (const linha of linhas) {
    const separador = linha.includes("\t") ? "\t" : linha.includes(";") ? ";" : ",";
    const cols = linha.split(separador).map((c) => c.replace(/^["']|["']$/g, "").trim());
    if (cols.length < 2) continue;

    // Ignorar linha de cabeçalho comum
    const primeiraLower = cols[0].toLowerCase();
    if (
      primeiraLower.includes("matr") ||
      primeiraLower === "id" ||
      primeiraLower === "codigo" ||
      primeiraLower === "nome"
    ) {
      continue;
    }

    // Identificar qual coluna é matrícula (apenas dígitos, 4-12 chars)
    let matricula = "";
    let nome = "";
    let turma = "";
    let dataNasc = "";

    const col0Digits = cols[0].replace(/\D/g, "");
    const col1Digits = cols[1] ? cols[1].replace(/\D/g, "") : "";

    if (col0Digits.length >= 4 && !/[a-zA-Z]/.test(cols[0])) {
      matricula = col0Digits;
      nome = (cols[1] || "").toUpperCase();
      turma = cols[2] || "1º ANO";
      dataNasc = cols[3] || "";
    } else if (col1Digits.length >= 4 && !/[a-zA-Z]/.test(cols[1] || "")) {
      nome = cols[0].toUpperCase();
      matricula = col1Digits;
      turma = cols[2] || "1º ANO";
      dataNasc = cols[3] || "";
    } else {
      continue;
    }

    if (!matricula || !nome || vistos.has(matricula)) continue;
    vistos.add(matricula);
    resultado.push({ matricula, nome, turma, dataNasc });
  }

  return resultado;
}

export default function ImportadorSaepeModal({
  isOpen,
  onClose,
  alunosAtuais,
  onSuccess,
}: ImportadorSaepeModalProps) {
  const { toast } = useToast();
  const { modalVariants, backdropVariants } = useMotionConfig();

  const [textoBruto, setTextoBruto] = useState("");
  const [marcarAusentesTransferidos, setMarcarAusentesTransferidos] = useState(true);
  const [importando, setImportando] = useState(false);

  const alunosParseados = useMemo(() => parsearLinhasSaepe(textoBruto), [textoBruto]);

  // Pré-visualização inteligente calculada 100% em memória (+0 leituras no Firestore)
  const preview = useMemo(() => {
    const mapaAtual = new Map<string, AlunoBaseLocal>();
    alunosAtuais.forEach((a) => mapaAtual.set(String(a.matricula).trim(), a));

    const matriculasEntrada = new Set(alunosParseados.map((a) => a.matricula));
    let novos = 0;
    let atualizados = 0;
    let possiveisRepetentes = 0;
    let transferidos = 0;
    let egressosEM = 0;

    alunosParseados.forEach((item) => {
      const ex = mapaAtual.get(item.matricula);
      if (!ex) {
        novos++;
      } else {
        atualizados++;
        const tSaepe = item.turma.toLowerCase();
        const tAtual = (ex.turma || "").toLowerCase();
        if ((tSaepe.includes("1º") || tSaepe.includes("1 ano")) && tAtual.includes("2")) {
          possiveisRepetentes++;
        }
      }
    });

    if (marcarAusentesTransferidos && alunosParseados.length > 0) {
      alunosAtuais.forEach((ex) => {
        if (ex.matricula === "1234567" || matriculasEntrada.has(ex.matricula)) return;
        const stLower = String(ex.statusTrilha || "").trim().toLowerCase();
        if (stLower === "veterano" || stLower === "egresso em" || stLower === "transferido") return;

        const tLower = (ex.turma || "").toLowerCase();
        if (tLower.includes("3º") || tLower.includes("3 ano") || tLower.includes("terceiro")) {
          egressosEM++;
        } else {
          transferidos++;
        }
      });
    }

    return { novos, atualizados, possiveisRepetentes, transferidos, egressosEM };
  }, [alunosParseados, alunosAtuais, marcarAusentesTransferidos]);

  const handleUploadArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || "");
      setTextoBruto(content);
    };
    reader.readAsText(file, "UTF-8");
  };

  const handleConfirmar = async () => {
    if (alunosParseados.length === 0) {
      toast("Cole os dados ou carregue um arquivo CSV válido do SAEPE.", "warning");
      return;
    }

    setImportando(true);
    try {
      const res = await apiTutor.importarAlunosSaepe(alunosParseados, marcarAusentesTransferidos);
      if (res.status === "sucesso") {
        toast(res.mensagem || "Importação SAEPE concluída!", "success", "Base Atualizada");
        setTextoBruto("");
        await onSuccess();
        onClose();
      } else {
        toast(res.mensagem || "Erro ao importar alunos.", "error");
      }
    } catch {
      toast("Falha de comunicação ao importar alunos.", "error");
    } finally {
      setImportando(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        <motion.div
          variants={backdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/75 backdrop-blur-md"
        />

        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="relative w-full max-w-3xl bg-pft-sand dark:bg-[#08172e] border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden z-10 flex flex-col max-h-[90vh]"
        >
          {/* Cabeçalho */}
          <div className="bg-gradient-to-r from-orange-600 via-amber-600 to-blue-900 dark:from-[#0e2442] dark:to-[#08172e] p-6 text-white flex items-center justify-between gap-4 border-b border-white/10">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-white/15 border border-white/20">
                100% Nativo • Zero Apps Script
              </span>
              <h2 className="font-display font-black text-xl sm:text-2xl mt-2">
                📥 Importador Oficial SAEPE / Sisacad
              </h2>
              <p className="text-xs text-orange-100/90 dark:text-slate-300 mt-0.5">
                Atualize séries, detecte repetentes, egressos do 3º ano e transferidos com pré-visualização.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white active:scale-95 transition-all"
              aria-label="Fechar"
            >
              ✕
            </button>
          </div>

          {/* Corpo */}
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-white/10">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <p className="font-bold text-slate-800 dark:text-white">
                  Formato esperado das colunas:
                </p>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Matrícula ; Nome Completo ; Turma/Série ; Data Nasc (opcional)
                </p>
              </div>
              <label className="cursor-pointer shrink-0 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shadow-md active:scale-95 transition-all text-center">
                📄 Carregar CSV
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleUploadArquivo}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                Ou cole aqui as linhas copiadas do Excel / SAEPE:
              </label>
              <textarea
                rows={6}
                value={textoBruto}
                onChange={(e) => setTextoBruto(e.target.value)}
                placeholder={"3183600;MARIA CLARA SILVA;1º ANO A;15/03/2010\n2908059;JOAO PEDRO SANTOS;2º ANO B;22/08/2009"}
                className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-4 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
              />
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={marcarAusentesTransferidos}
                onChange={(e) => setMarcarAusentesTransferidos(e.target.checked)}
                className="mt-0.5 accent-orange-500 w-4 h-4 cursor-pointer"
              />
              <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                <strong>Detectar ausentes automaticamente:</strong> alunos do 1º/2º Ano que não constarem nesta lista serão marcados como <strong>Transferidos</strong> (e do 3º Ano como <strong>Egresso EM</strong>). <em>Desmarque se estiver importando apenas uma turma isolada.</em>
              </span>
            </label>

            {/* Pré-visualização em Tempo Real */}
            {alunosParseados.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  📊 Pré-visualização ({alunosParseados.length} matrículas válidas detectadas):
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30">
                    <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300 block">
                      🆕 Novos
                    </span>
                    <span className="text-xl font-black text-emerald-800 dark:text-white">
                      {preview.novos}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-500/30">
                    <span className="text-[10px] font-black uppercase text-sky-700 dark:text-sky-300 block">
                      🔄 Repetentes
                    </span>
                    <span className="text-xl font-black text-sky-800 dark:text-white">
                      {preview.possiveisRepetentes}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30">
                    <span className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-300 block">
                      🏫 Transferidos
                    </span>
                    <span className="text-xl font-black text-rose-800 dark:text-white">
                      {preview.transferidos}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30">
                    <span className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-300 block">
                      🎓 Egressos EM
                    </span>
                    <span className="text-xl font-black text-amber-800 dark:text-white">
                      {preview.egressosEM}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Rodapé */}
          <div className="p-5 bg-white/80 dark:bg-[#08172e]/90 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 font-bold text-xs active:scale-95 transition-all"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={importando || alunosParseados.length === 0}
              onClick={handleConfirmar}
              className="cursor-pointer px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-orange-500/25 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-all"
            >
              {importando ? "Processando..." : `Confirmar Importação (${alunosParseados.length})`}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
