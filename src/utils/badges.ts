import { Atividade } from "../types";

export interface Badge {
  id: string;
  nome: string;
  icone: string;
  descricao: string;
  desbloqueada: boolean;
  progresso: number;
  meta: number;
  recompensa: number;
  permanente?: boolean;
  categoria:
    | "Permanentes"
    | "Missoes"
    | "Acertos"
    | "Disciplina"
    | "XP"
    | "Social"
    | "Frequencia"
    | "Secretas";
}

export interface DadosParaBadges {
  atividades: Atividade[];
  xpTotal: number;
  xpDoado: number;
  xpRecebido: number;
  totalCheckins: number;
  whatsappConfirmado: boolean;
  aniversarioResgatado: boolean;
  totalCurtidas: number;
  statusTrilha?: string;
  certificadosCount?: number;
  historicoAnosCount?: number;
  badgesPermanentesSalvas?: string[];
}

export const calcularBadges = (dados: DadosParaBadges): Badge[] => {
  const {
    atividades,
    xpTotal,
    xpDoado,
    xpRecebido,
    totalCheckins,
    whatsappConfirmado,
    aniversarioResgatado,
    totalCurtidas,
    statusTrilha,
    certificadosCount = 0,
    historicoAnosCount = 0,
    badgesPermanentesSalvas = [],
  } = dados;

  const isVeteranoStatus = String(statusTrilha || "").toLowerCase() === "veterano";
  const temPermVeterano = isVeteranoStatus || badgesPermanentesSalvas.includes("perm_veterano");
  const temPermCertificado = certificadosCount >= 1 || badgesPermanentesSalvas.includes("perm_certificado");
  const temPermTemporada = historicoAnosCount >= 1 || badgesPermanentesSalvas.includes("perm_pioneiro");

  const missoesConcluidas = atividades.filter(
    (a) => a.status !== "Pendente",
  ).length;
  const missoesNoPrazo = atividades.filter(
    (a) => a.status !== "Pendente" && a.statusPrazo !== "Atrasada",
  ).length;
  const missoesAcertadas = atividades.filter(
    (a) => Number(a.xpGanho) > 0,
  ).length;

  return [
    // === EIXO 1: O EXECUTOR (Missões Concluídas) ===
    {
      id: "exec_1",
      nome: "Primeiro Passo",
      icone: "🥚",
      descricao: "Concluiu a sua 1ª missão.",
      desbloqueada: missoesConcluidas >= 1,
      progresso: Math.min(missoesConcluidas, 1),
      meta: 1,
      recompensa: 10,
      categoria: "Missoes",
    },
    {
      id: "exec_2",
      nome: "Aprendiz Focado",
      icone: "🥉",
      descricao: "Concluiu 20 missões.",
      desbloqueada: missoesConcluidas >= 20,
      progresso: Math.min(missoesConcluidas, 20),
      meta: 20,
      recompensa: 20,
      categoria: "Missoes",
    },
    {
      id: "exec_3",
      nome: "Máquina de Entregas",
      icone: "🥈",
      descricao: "Concluiu 50 missões.",
      desbloqueada: missoesConcluidas >= 50,
      progresso: Math.min(missoesConcluidas, 50),
      meta: 50,
      recompensa: 30,
      categoria: "Missoes",
    },
    {
      id: "exec_4",
      nome: "Veterano de Guerra",
      icone: "🥇",
      descricao: "Concluiu 100 missões.",
      desbloqueada: missoesConcluidas >= 100,
      progresso: Math.min(missoesConcluidas, 100),
      meta: 100,
      recompensa: 60,
      categoria: "Missoes",
    },
    {
      id: "exec_5",
      nome: "Lenda das Missões",
      icone: "💎",
      descricao: "Concluiu 200 missões.",
      desbloqueada: missoesConcluidas >= 200,
      progresso: Math.min(missoesConcluidas, 200),
      meta: 200,
      recompensa: 100,
      categoria: "Missoes",
    },

    // === EIXO 2: O MESTRE (Acertos / Precisão) ===
    {
      id: "acer_1",
      nome: "Mente Brilhante",
      icone: "🧠",
      descricao: "Acertou e garantiu XP em 10 missões.",
      desbloqueada: missoesAcertadas >= 10,
      progresso: Math.min(missoesAcertadas, 10),
      meta: 10,
      recompensa: 20,
      categoria: "Acertos",
    },
    {
      id: "acer_2",
      nome: "Gênio da Turma",
      icone: "💡",
      descricao: "Acertou 30 missões.",
      desbloqueada: missoesAcertadas >= 30,
      progresso: Math.min(missoesAcertadas, 30),
      meta: 30,
      recompensa: 40,
      categoria: "Acertos",
    },
    {
      id: "acer_3",
      nome: "Especialista Tech",
      icone: "🔬",
      descricao: "Acertou 60 missões.",
      desbloqueada: missoesAcertadas >= 60,
      progresso: Math.min(missoesAcertadas, 60),
      meta: 60,
      recompensa: 70,
      categoria: "Acertos",
    },
    {
      id: "acer_4",
      nome: "Sábio Supremo",
      icone: "👑",
      descricao: "Acertou incríveis 100 missões.",
      desbloqueada: missoesAcertadas >= 100,
      progresso: Math.min(missoesAcertadas, 100),
      meta: 100,
      recompensa: 100,
      categoria: "Acertos",
    },

    // === EIXO 3: O PONTUAL (Disciplina e Prazos) ===
    {
      id: "disc_1",
      nome: "Relógio Suíço",
      icone: "⏰",
      descricao: "Entregou 10 missões dentro do prazo.",
      desbloqueada: missoesNoPrazo >= 10,
      progresso: Math.min(missoesNoPrazo, 10),
      meta: 10,
      recompensa: 20,
      categoria: "Disciplina",
    },
    {
      id: "disc_2",
      nome: "Senhor do Tempo",
      icone: "⏳",
      descricao: "Entregou 30 missões dentro do prazo.",
      desbloqueada: missoesNoPrazo >= 30,
      progresso: Math.min(missoesNoPrazo, 30),
      meta: 30,
      recompensa: 50,
      categoria: "Disciplina",
    },
    {
      id: "disc_3",
      nome: "O Flash",
      icone: "⚡",
      descricao: "Entregou 80 missões rigorosamente no prazo.",
      desbloqueada: missoesNoPrazo >= 80,
      progresso: Math.min(missoesNoPrazo, 80),
      meta: 80,
      recompensa: 100,
      categoria: "Disciplina",
    },

    // === EIXO 4: O INABALÁVEL (Check-ins / Frequência) ===
    {
      id: "freq_1",
      nome: "Marcando Presença",
      icone: "📍",
      descricao: "Fez check-in em 10 aulas.",
      desbloqueada: totalCheckins >= 10,
      progresso: Math.min(totalCheckins, 10),
      meta: 10,
      recompensa: 20,
      categoria: "Frequencia",
    },
    {
      id: "freq_2",
      nome: "Cadeira Cativa",
      icone: "🪑",
      descricao: "Esteve presente em 40 aulas.",
      desbloqueada: totalCheckins >= 40,
      progresso: Math.min(totalCheckins, 40),
      meta: 40,
      recompensa: 50,
      categoria: "Frequencia",
    },
    {
      id: "freq_3",
      nome: "Mora na Escola",
      icone: "🏠",
      descricao: "Bateu a marca de 100 aulas frequentadas.",
      desbloqueada: totalCheckins >= 100,
      progresso: Math.min(totalCheckins, 100),
      meta: 100,
      recompensa: 100,
      categoria: "Frequencia",
    },

    // === EIXO 5: O ACUMULADOR (XP Total) ===
    {
      id: "xp_1",
      nome: "Poupador",
      icone: "🪙",
      descricao: "Atingiu 1.000 XP.",
      desbloqueada: xpTotal >= 1000,
      progresso: Math.min(xpTotal, 1000),
      meta: 1000,
      recompensa: 10,
      categoria: "XP",
    },
    {
      id: "xp_2",
      nome: "Investidor",
      icone: "💵",
      descricao: "Atingiu 5.000 XP.",
      desbloqueada: xpTotal >= 5000,
      progresso: Math.min(xpTotal, 5000),
      meta: 5000,
      recompensa: 30,
      categoria: "XP",
    },
    {
      id: "xp_3",
      nome: "Magnata",
      icone: "💰",
      descricao: "Atingiu 10.000 XP.",
      desbloqueada: xpTotal >= 10000,
      progresso: Math.min(xpTotal, 10000),
      meta: 10000,
      recompensa: 60,
      categoria: "XP",
    },
    {
      id: "xp_4",
      nome: "Trilionário",
      icone: "🏆",
      descricao: "Atingiu 20.000 XP.",
      desbloqueada: xpTotal >= 20000,
      progresso: Math.min(xpTotal, 20000),
      meta: 20000,
      recompensa: 100,
      categoria: "XP",
    },

    // === EIXO 6: COMUNIDADE (Pix de XP e Influência) ===
    {
      id: "soc_1",
      nome: "Quebrando o Gelo",
      icone: "🧊",
      descricao: "Fez a sua primeira doação de XP.",
      desbloqueada: xpDoado > 0,
      progresso: Math.min(xpDoado, 1),
      meta: 1,
      recompensa: 10,
      categoria: "Social",
    },
    {
      id: "soc_2",
      nome: "Mão Generosa",
      icone: "🤝",
      descricao: "Doou um total de 200 XP para os amigos.",
      desbloqueada: xpDoado >= 200,
      progresso: Math.min(xpDoado, 200),
      meta: 200,
      recompensa: 30,
      categoria: "Social",
    },
    {
      id: "soc_3",
      nome: "Filantropo",
      icone: "🕊️",
      descricao: "Doou 500 XP no total.",
      desbloqueada: xpDoado >= 500,
      progresso: Math.min(xpDoado, 500),
      meta: 500,
      recompensa: 60,
      categoria: "Social",
    },
    {
      id: "soc_4",
      nome: "Ídolo da Turma",
      icone: "🌟",
      descricao: "Recebeu mais de 300 XP de doações.",
      desbloqueada: xpRecebido >= 300,
      progresso: Math.min(xpRecebido, 300),
      meta: 300,
      recompensa: 50,
      categoria: "Social",
    },

    // AS NOVAS BADGES DE INFLUENCIADOR 🔥
    {
      id: "inf_1",
      nome: "Influenciador",
      icone: "👍",
      descricao: "Recebeu 100 curtidas no perfil.",
      desbloqueada: totalCurtidas >= 100,
      progresso: Math.min(totalCurtidas, 100),
      meta: 100,
      recompensa: 10,
      categoria: "Social",
    },
    {
      id: "inf_2",
      nome: "Estrela da Turma",
      icone: "⭐",
      descricao: "Recebeu 500 curtidas no perfil.",
      desbloqueada: totalCurtidas >= 500,
      progresso: Math.min(totalCurtidas, 500),
      meta: 500,
      recompensa: 20,
      categoria: "Social",
    },
    {
      id: "inf_3",
      nome: "Ícone Tech",
      icone: "💎",
      descricao: "Recebeu 1.000 curtidas no perfil.",
      desbloqueada: totalCurtidas >= 1000,
      progresso: Math.min(totalCurtidas, 1000),
      meta: 1000,
      recompensa: 50,
      categoria: "Social",
    },
    {
      id: "inf_4",
      nome: "Celebridade",
      icone: "📸",
      descricao: "Recebeu 5.000 curtidas no perfil.",
      desbloqueada: totalCurtidas >= 5000,
      progresso: Math.min(totalCurtidas, 5000),
      meta: 5000,
      recompensa: 100,
      categoria: "Social",
    },
    {
      id: "inf_5",
      nome: "Lenda Aclamada",
      icone: "👑",
      descricao: "Alcançou 20.000 curtidas!",
      desbloqueada: totalCurtidas >= 20000,
      progresso: Math.min(totalCurtidas, 20000),
      meta: 20000,
      recompensa: 150,
      categoria: "Social",
    },

    // === EIXO 7: CONQUISTAS SECRETAS ===
    {
      id: "sec_1",
      nome: "Conectado",
      icone: "📱",
      descricao: "Entrou no WhatsApp da turma.",
      desbloqueada: whatsappConfirmado,
      progresso: whatsappConfirmado ? 1 : 0,
      meta: 1,
      recompensa: 20,
      categoria: "Secretas",
    },
    {
      id: "sec_2",
      nome: "Festeiro",
      icone: "🥳",
      descricao: "Fez login no aniversário e pegou o presente.",
      desbloqueada: aniversarioResgatado,
      progresso: aniversarioResgatado ? 1 : 0,
      meta: 1,
      recompensa: 20,
      categoria: "Secretas",
    },

    // === EIXO 8: CONQUISTAS PERMANENTES (Legado & Formatura) ===
    {
      id: "perm_veterano",
      nome: "Veterano TrilhaTech",
      icone: "🎓",
      descricao: "Concluiu com mérito a jornada do TrilhaTech e ingressou no Hall da Fama.",
      desbloqueada: temPermVeterano,
      progresso: temPermVeterano ? 1 : 0,
      meta: 1,
      recompensa: 0,
      permanente: true,
      categoria: "Permanentes",
    },
    {
      id: "perm_certificado",
      nome: "Certificado Oficial PFT",
      icone: "📜",
      descricao: "Conquistou certificação oficial emitida pelo Programa Florescendo Talentos.",
      desbloqueada: temPermCertificado,
      progresso: temPermCertificado ? 1 : 0,
      meta: 1,
      recompensa: 0,
      permanente: true,
      categoria: "Permanentes",
    },
    {
      id: "perm_pioneiro",
      nome: "Veterano de Temporada",
      icone: "🏅",
      descricao: "Completou um ciclo letivo no TrilhaTech e avançou para a nova temporada.",
      desbloqueada: temPermTemporada,
      progresso: temPermTemporada ? 1 : 0,
      meta: 1,
      recompensa: 0,
      permanente: true,
      categoria: "Permanentes",
    },
  ];
};

const DADOS_CATALOGO_ESTATICO: DadosParaBadges = {
  atividades: [],
  xpTotal: 0,
  xpDoado: 0,
  xpRecebido: 0,
  totalCheckins: 0,
  whatsappConfirmado: false,
  aniversarioResgatado: false,
  totalCurtidas: 0,
};

// Mapa estático indexado por ID para lookup O(1) de qualquer badge do sistema
export const MAPA_BADGES_SISTEMA: Map<string, { id: string; nome: string; icone: string; descricao: string }> = new Map(
  calcularBadges(DADOS_CATALOGO_ESTATICO).map((b) => [
    b.id,
    { id: b.id, nome: b.nome, icone: b.icone, descricao: b.descricao },
  ])
);

export interface InfoBadgeFormatada {
  id: string;
  nome: string;
  icone: string;
  label: string;
  descricao: string;
}

/**
 * Traduz identificadores técnicos de badges (ex: "acer_1", "exec_2")
 * para sua apresentação visual oficial com ícone e nome (ex: "🧠 Mente Brilhante").
 */
export function obterInfoBadge(badgeIdOuNome: string): InfoBadgeFormatada {
  const limpo = badgeIdOuNome.replace(/["']/g, "").trim();
  const encontrada = MAPA_BADGES_SISTEMA.get(limpo);
  if (encontrada) {
    return {
      id: encontrada.id,
      nome: encontrada.nome,
      icone: encontrada.icone,
      label: `${encontrada.icone} ${encontrada.nome}`,
      descricao: encontrada.descricao,
    };
  }

  // Se já for uma certificação ou badge com título/emoji (ex: "⚛️ React Specialist")
  return {
    id: limpo,
    nome: limpo,
    icone: "🏆",
    label: limpo,
    descricao: "Conquista Memorável da Trilha Tech",
  };
}

