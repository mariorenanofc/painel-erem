export type StatusTrilhaNormalizado =
  | "ativo"
  | "veterano"
  | "reserva"
  | "desistente"
  | "transferido"
  | "bloqueado";

export interface StatusTrilhaInfo {
  statusOriginal: string;
  statusNormalizado: StatusTrilhaNormalizado;
  isAtivo: boolean;
  isVeterano: boolean;
  isReserva: boolean;
  isDesistente: boolean;
  isTransferido: boolean;
  isBloqueado: boolean;
  mensagemBloqueio: string;
}

/**
 * Avalia o statusTrilha do estudante de forma uniforme para governança de XP,
 * economia (Pix/Rifa) e exibição no Portal do Aluno.
 */
export function avaliarStatusTrilha(statusRaw: unknown): StatusTrilhaInfo {
  const statusOriginal = String(statusRaw || "Ativo").trim();
  const lower = statusOriginal.toLowerCase();

  let statusNormalizado: StatusTrilhaNormalizado = "ativo";
  if (lower === "veterano" || lower === "formado") {
    statusNormalizado = "veterano";
  } else if (lower === "reserva" || lower.includes("reserva")) {
    statusNormalizado = "reserva";
  } else if (lower === "desistente") {
    statusNormalizado = "desistente";
  } else if (lower === "transferido") {
    statusNormalizado = "transferido";
  } else if (lower === "bloqueado") {
    statusNormalizado = "bloqueado";
  }

  const isAtivo = statusNormalizado === "ativo";
  const isVeterano = statusNormalizado === "veterano";
  const isReserva = statusNormalizado === "reserva";
  const isDesistente = statusNormalizado === "desistente";
  const isTransferido = statusNormalizado === "transferido";
  const isBloqueado = statusNormalizado === "bloqueado";

  let mensagemBloqueio = "";
  if (isVeterano) {
    mensagemBloqueio =
      "🎓 Conta de Veterano Formado: você pode jogar para se divertir, ver seu histórico, curtir o ranking e baixar certificados, mas não acumula mais XP nem movimenta a economia da temporada atual.";
  } else if (isReserva) {
    mensagemBloqueio =
      "⏳ Sua conta está no Cadastro Reserva. Você tem acesso de visualização ao portal, mas ações de XP e pontuação exigem vaga ativa.";
  } else if (isDesistente) {
    mensagemBloqueio =
      "⚠️ Conta marcada como Desistente no TrilhaTech. Procure o tutor para reativação.";
  } else if (isTransferido) {
    mensagemBloqueio =
      "🏫 Conta marcada como Transferida da escola.";
  } else if (isBloqueado) {
    mensagemBloqueio =
      "🔒 Conta bloqueada pela administração.";
  }

  return {
    statusOriginal,
    statusNormalizado,
    isAtivo,
    isVeterano,
    isReserva,
    isDesistente,
    isTransferido,
    isBloqueado,
    mensagemBloqueio,
  };
}
