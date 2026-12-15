"use client";

import { useState } from "react";
import { useToast } from "@/src/contexts/ToastContext";

interface ValidacaoDriveInfo {
  folderId: string;
  nomePasta: string;
  totalPdfs: number;
  totalSubpastas: number;
  subpastas: string[];
}

interface PdfNaoAssociado {
  id: string;
  nomeArquivo: string;
  modulo: string;
  motivo: string;
  urlPreview: string;
}

interface AlunoElegivelResumo {
  matricula: string;
  nome: string;
}

interface ResumoSyncCertificados {
  anoAlvo: number;
  dryRun: boolean;
  totalPdfs: number;
  alunosAtualizados: number;
  novosCertificados: number;
  jaVinculados: number;
  naoAssociados: PdfNaoAssociado[];
  alunosElegiveis: AlunoElegivelResumo[];
}

interface CertificadosDriveCardProps {
  rankingCongelado: string;
  driveFolderId: string;
  anoCertificadosAlvo: string;
  onChangeCampo: (campo: string, valor: string) => void;
}

export default function CertificadosDriveCard({
  rankingCongelado,
  driveFolderId,
  anoCertificadosAlvo,
  onChangeCampo,
}: CertificadosDriveCardProps) {
  const { toast } = useToast();

  const [acaoEmCurso, setAcaoEmCurso] = useState<"" | "validar" | "simular" | "sincronizar">("");
  const [erroDiagnostico, setErroDiagnostico] = useState<{
    mensagem: string;
    passos: string[];
  } | null>(null);
  const [validacaoOk, setValidacaoOk] = useState<ValidacaoDriveInfo | null>(null);
  const [resumo, setResumo] = useState<ResumoSyncCertificados | null>(null);
  const [selecaoManual, setSelecaoManual] = useState<Record<string, string>>({});
  const [vinculandoPdfId, setVinculandoPdfId] = useState<string | null>(null);

  const executarModo = async (modo: "validar" | "simular" | "sincronizar") => {
    setAcaoEmCurso(modo);
    setErroDiagnostico(null);
    if (modo === "validar") {
      setValidacaoOk(null);
    }

    try {
      const res = await fetch("/api/tutor/sincronizar-certificados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modo,
          folderId: driveFolderId,
          anoLetivo: Number(anoCertificadosAlvo) || new Date().getFullYear(),
        }),
      });

      const json = (await res.json()) as {
        status?: string;
        mensagem?: string;
        passosResolucao?: string[];
        validacao?: ValidacaoDriveInfo;
        resumo?: ResumoSyncCertificados;
      };

      if (!res.ok || json.status !== "sucesso") {
        setErroDiagnostico({
          mensagem: json.mensagem || "Não foi possível acessar a pasta do Google Drive.",
          passos: Array.isArray(json.passosResolucao) ? json.passosResolucao : [],
        });
        toast(json.mensagem || "Erro na validação da pasta.", "error");
        return;
      }

      if (json.validacao) {
        setValidacaoOk(json.validacao);
      }
      if (json.resumo) {
        setResumo(json.resumo);
      }

      toast(json.mensagem || "Operação concluída!", "success");
    } catch {
      setErroDiagnostico({
        mensagem: "Falha de comunicação com o servidor ao consultar o Google Drive.",
        passos: ["1. Verifique sua conexão com a internet e tente novamente."],
      });
      toast("Erro de conexão ao consultar o Drive.", "error");
    } finally {
      setAcaoEmCurso("");
    }
  };

  const handleVincularManual = async (pdf: PdfNaoAssociado) => {
    const matEscolhida = selecaoManual[pdf.id];
    if (!matEscolhida) {
      toast("Selecione um estudante na lista antes de vincular.", "error");
      return;
    }

    setVinculandoPdfId(pdf.id);
    try {
      const res = await fetch("/api/tutor/sincronizar-certificados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modo: "vincular_manual",
          matricula: matEscolhida,
          anoLetivo: Number(anoCertificadosAlvo) || new Date().getFullYear(),
          pdf: {
            id: pdf.id,
            nomeArquivo: pdf.nomeArquivo,
            modulo: pdf.modulo,
          },
        }),
      });
      const json = (await res.json()) as { status?: string; mensagem?: string };

      if (res.ok && json.status === "sucesso") {
        toast(json.mensagem || "Certificado vinculado!", "success");
        setResumo((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            novosCertificados: prev.novosCertificados + 1,
            naoAssociados: prev.naoAssociados.filter((item) => item.id !== pdf.id),
          };
        });
      } else {
        toast(json.mensagem || "Erro ao vincular certificado.", "error");
      }
    } catch {
      toast("Erro de conexão ao vincular certificado.", "error");
    } finally {
      setVinculandoPdfId(null);
    }
  };

  return (
    <div className="md:col-span-2 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-5">
      <div>
        <h4 className="text-sm font-black text-slate-800 dark:text-amber-300 flex items-center gap-2">
          <span>🔒</span> Integridade do Ranking &amp; Certificados (Google Drive)
        </h4>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
          Congele o Ranking Geral após o encerramento das aulas para impedir que sincronizações do AVA injetem XP, e valide/sincronize certificados do Drive sem alterar notas.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
            Congelar Ranking Geral
          </label>
          <select
            value={rankingCongelado}
            onChange={(e) => onChangeCampo("RANKING_CONGELADO", e.target.value)}
            className="cursor-pointer w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-3.5 font-bold outline-none focus:border-amber-500"
          >
            <option value="NAO">NÃO (AVA pode pontuar)</option>
            <option value="SIM">SIM (Bloqueia XP do AVA)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
            Pasta de Certificados (Link ou ID Drive)
          </label>
          <input
            type="text"
            value={driveFolderId}
            onChange={(e) => {
              onChangeCampo("DRIVE_CERTIFICADOS_FOLDER_ID", e.target.value);
              setValidacaoOk(null);
              setErroDiagnostico(null);
            }}
            placeholder="https://drive.google.com/drive/folders/..."
            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:border-amber-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
            Ano Letivo dos Certificados
          </label>
          <input
            type="number"
            value={anoCertificadosAlvo}
            onChange={(e) => onChangeCampo("ANO_CERTIFICADOS_ALVO", e.target.value)}
            placeholder="2026"
            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 text-slate-800 dark:text-slate-100 font-bold focus:border-amber-500 outline-none"
          />
        </div>
      </div>

      {/* Barra de Ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Clique em <strong>Salvar Alterações</strong> no topo após mudar o link ou o bloqueio.
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={acaoEmCurso !== ""}
            onClick={() => executarModo("validar")}
            className="cursor-pointer px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-sky-300 border border-sky-500/30 font-bold text-xs transition-all active:scale-95 flex items-center gap-1.5"
          >
            <span>🔍</span>
            <span>{acaoEmCurso === "validar" ? "Validando..." : "Validar Pasta"}</span>
          </button>

          <button
            type="button"
            disabled={acaoEmCurso !== ""}
            onClick={() => executarModo("simular")}
            className="cursor-pointer px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-violet-300 border border-violet-500/30 font-bold text-xs transition-all active:scale-95 flex items-center gap-1.5"
          >
            <span>👁️</span>
            <span>{acaoEmCurso === "simular" ? "Simulando..." : "Simular (Prévia)"}</span>
          </button>

          <button
            type="button"
            disabled={acaoEmCurso !== ""}
            onClick={() => executarModo("sincronizar")}
            className="cursor-pointer px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider transition-all active:scale-95 flex items-center gap-2 shadow-md"
          >
            <span>🎓</span>
            <span>{acaoEmCurso === "sincronizar" ? "Sincronizando..." : "Sincronizar Certificados"}</span>
          </button>
        </div>
      </div>

      {/* Diagnóstico de Erro com Passo a Passo */}
      {erroDiagnostico && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-2">
          <p className="text-xs font-black text-rose-600 dark:text-rose-300">
            ❌ {erroDiagnostico.mensagem}
          </p>
          {erroDiagnostico.passos.length > 0 && (
            <div className="space-y-1 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Como resolver passo a passo:
              </p>
              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                {erroDiagnostico.passos.map((passo, i) => (
                  <li key={i}>{passo}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Sucesso na Validação da Pasta */}
      {validacaoOk && !erroDiagnostico && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-black text-emerald-700 dark:text-emerald-300">
              ✅ Pasta validada: {validacaoOk.nomePasta}
            </span>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              {validacaoOk.totalPdfs} arquivo(s) PDF encontrado(s) em {validacaoOk.totalSubpastas} subpasta(s).
            </p>
          </div>
          {validacaoOk.subpastas.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {validacaoOk.subpastas.slice(0, 6).map((sub) => (
                <span
                  key={sub}
                  className="px-2 py-0.5 rounded-md bg-slate-900/60 border border-emerald-500/20 text-[10px] font-bold text-emerald-300"
                >
                  📁 {sub}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Relatório Real da Simulação ou Sincronização */}
      {resumo && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h5 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {resumo.dryRun
                ? `👁️ Prévia da Simulação (${resumo.anoAlvo})`
                : `📊 Relatório da Sincronização (${resumo.anoAlvo})`}
            </h5>
            <div className="flex flex-wrap gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                PDFs: {resumo.totalPdfs}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                Novos: {resumo.novosCertificados}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300">
                Já vinculados: {resumo.jaVinculados}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                Não associados: {resumo.naoAssociados.length}
              </span>
            </div>
          </div>

          {resumo.naoAssociados.length === 0 ? (
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              🎉 Todos os certificados encontrados foram associados com sucesso!
            </p>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-amber-600 dark:text-amber-300">
                ⚠️ Arquivos pendentes de revisão ({resumo.naoAssociados.length}):
              </p>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {resumo.naoAssociados.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 break-all">
                          📄 {item.nomeArquivo}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                          {item.modulo}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300/90">
                        Motivo: {item.motivo}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={item.urlPreview}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                      >
                        Abrir PDF
                      </a>

                      <select
                        value={selecaoManual[item.id] || ""}
                        onChange={(e) =>
                          setSelecaoManual((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-100 max-w-[200px]"
                      >
                        <option value="">Selecionar aluno ({resumo.anoAlvo})...</option>
                        {resumo.alunosElegiveis.map((al) => (
                          <option key={al.matricula} value={al.matricula}>
                            {al.nome}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={vinculandoPdfId === item.id || !selecaoManual[item.id]}
                        onClick={() => handleVincularManual(item)}
                        className="cursor-pointer px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-[11px] font-black transition-all active:scale-95 whitespace-nowrap"
                      >
                        {vinculandoPdfId === item.id ? "Vinculando..." : "Vincular"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
