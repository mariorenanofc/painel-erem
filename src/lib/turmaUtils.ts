import { loadFirestoreConfiguracoes, loadRegrasCiclos } from "./cache";
import { dbAdmin } from "./firebaseAdmin";

/**
 * Verifica se a turma de um estudante é compatível com a turmaAlvo de uma atividade.
 */
export function turmaCorrespondeAtividade(turmaAlunoRaw: unknown, turmaAlvoRaw: unknown): boolean {
  const alvo = String(turmaAlvoRaw || "Todas").trim().toLowerCase();
  if (!alvo || alvo === "todas" || alvo === "geral" || alvo === "ambas") return true;

  const aluno = String(turmaAlunoRaw || "").trim().toLowerCase();
  if (!aluno) return false;

  const alvo1 = alvo.includes("1º") || alvo.includes("1 ano") || alvo.includes("turma 1");
  const alvo2 = alvo.includes("2º") || alvo.includes("2 ano") || alvo.includes("turma 2");
  const aluno1 = aluno.includes("1º") || aluno.includes("1 ano") || aluno.includes("turma 1");
  const aluno2 = aluno.includes("2º") || aluno.includes("2 ano") || aluno.includes("turma 2");

  if (alvo1 && !alvo2) return aluno1;
  if (alvo2 && !alvo1) return aluno2;

  return aluno === alvo || aluno.includes(alvo) || alvo.includes(aluno);
}

/**
 * Verifica se o Ranking Geral está congelado (Ciclo Encerrado) nas regras ou configurações gerais.
 */
export async function isRankingCongelado(): Promise<boolean> {
  const [cfgGeralRaw, regrasCiclos] = await Promise.all([
    loadFirestoreConfiguracoes(dbAdmin),
    loadRegrasCiclos(dbAdmin),
  ]);
  const cfgGeral = cfgGeralRaw as Record<string, unknown> | null;
  return (
    regrasCiclos?.gamificacao?.rankingCongelado === true ||
    cfgGeral?.RANKING_CONGELADO === true ||
    String(cfgGeral?.RANKING_CONGELADO || "").trim().toUpperCase() === "SIM"
  );
}
