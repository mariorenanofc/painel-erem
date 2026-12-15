import { ChangeEvent } from "react";
import { Badge, DadosParaBadges } from "../utils/badges";

// ==========================================
// 1. MODELOS DE DADOS GERAIS
// ==========================================
export interface Aluno {
  matricula: string;
  nome: string;
  dataNasc: string;
  email: string;
  turma: string;
  telefoneAluno: string;
  telefoneResponsavel: string;
  obs: string;
  turmaTrilha?: string;
  statusTrilha?: string;
  whatsapp?: boolean;
  certificadosPFT?: CertificadoPFT[];
}

// ==========================================
// 2. MODELOS DO PORTAL DO ALUNO
// ==========================================
export interface DadosAluno {
  matricula: string;
  nome: string;
  turma: string;
  statusTrilha?: string;
  saldoCarteira: number;
  certificadosPFT?: CertificadoPFT[];
}

export interface Atividade {
  id: string;
  titulo: string;
  descricao: string;
  dataLimite: string;
  xp: string | number;
  tipo: string;
  opcaoA?: string;
  opcaoB?: string;
  opcaoC?: string;
  opcaoD?: string;
  status?: string;
  respostaEnviada?: string;
  xpGanho?: number;
  statusPrazo?: string;
  turmaAlvo?: string;
  respostaCorreta?: string;
  feedback?: string;
  linkClassroom?: string;
  statusPublicacao?: string;
  imagemUrl?: string;
  modulo?: string;
  dataEnvio?: number;
  gabarito?: string;
  gabaritoLiberado?: boolean;
  resolucaoTyping?: string;
  limiteTempoTyping?: number;
  pendentes?: number;
  aguardandoValidacao?: number;
  validadasAVA?: number;
  statusModulo?: string;
}

export interface PerfilAluno {
  nome: string;
  dataNasc: string;
  matricula: string;
  email: string;
  turma: string;
  telefoneAluno: string;
  telefoneResponsavel: string;
}

export interface PerfilPublico {
  matricula: string;
  nome: string;
  turma: string;
  xpTotal: number;
  nivel: string;
  avatar: string;
  totalCurtidas: number;
  jaCurtiuHoje: boolean;
  missoesConcluidas: number;
  pixEnviado: number;
  pixRecebido: number;
  badges: string[];
  ofensivaDias: number;
}

export interface AlunoRanking {
  matricula: string;
  nome: string;
  turma: string;
  xp: number;
  nivel: string;
  posicao: number;
}

export interface ColegaPix {
  matricula: string;
  nome: string;
}

// ==========================================
// 3. TIPAGENS DOS COMPONENTES (PROPS GESTÃO)
// ==========================================
export interface HeaderProps {
  carregando: boolean;
  nomeUsuario: string;
  onLogout: () => void;
}

export interface LoginScreenProps {
  onLoginSuccess: (nome: string) => void;
  apiUrl: string;
}

export interface SearchFilterProps {
  turmaSelecionada: string;
  setTurmaSelecionada: (val: string) => void;
  busca: string;
  setBusca: (val: string) => void;
  mostrarSemEmail: boolean;
  setMostrarSemEmail: (val: boolean) => void;
  mostrarComObs: boolean;
  setMostrarComObs: (val: boolean) => void;
  abrirModalNovoAluno: () => void;
  exportarDados: () => void;
}

export interface StudentTableProps {
  alunosFiltrados: Aluno[];
  preencherEdicao: (aluno: Aluno) => void;
}

export interface StudentFormProps {
  formData: Aluno;
  handleChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  salvarAluno: () => void;
  salvando: boolean;
}

export interface StudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  formData: Aluno;
  handleChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  salvarAluno: () => void;
  salvando: boolean;
  isEditing: boolean;
  inscreverNoTrilha?: (matricula: string, turmaCurso: string) => Promise<void>;
  mudarStatusTrilha?: (matricula: string, novaStatus: string) => Promise<void>;
}

export interface TrilhaFiltersProps {
  busca: string;
  setBusca: (val: string) => void;
  filtroTurma: string;
  setFiltroTurma: (val: string) => void;
  filtroStatus: string;
  setFiltroStatus: (val: string) => void;
  exportarListaFrequencia: () => void;
  mostrarComObs: boolean;
  setMostrarComObs: (val: boolean) => void;
}

export interface FrequenciaHistorico {
  data: string;
  status: "presente" | "justificada" | "falta";
}

export interface DadosFrequencia {
  totalAulas: number;
  totalPresencas: number;
  totalFaltas: number;
  taxa: number;
  mensagem: string;
  historico: FrequenciaHistorico[];
}

export interface Notificacao {
  id: string;
  mensagem: string;
  xp: number;
  tempo: number;
  tipo: string;
  atividadeId?: string;
  linkAcao?: string;
  subtitulo?: string;
}

// ==========================================
// 4. MODELOS DO PAINEL DE GESTÃO (TUTOR)
// ==========================================
export interface Entrega {
  feedback: string;
  idEntrega: string;
  matricula: string;
  nomeAluno: string;
  resposta: string;
  status: string;
  xpGanho: number;
  dataEnvio?: number;
}

export interface BilheteRifa {
  id: string;
  matricula: string;
  nome: string;
  turma: string;
  timestamp: number;
  status: "ATIVO" | "SORTEADO_GANHADOR";
  nomeAluno?: string;
}

export interface Transacao {
  id: string;
  matricula: string;
  nome: string;
  turma: string;
  xpGanho: number;
  status: string;
  atividade: string;
  dataEnvio: number | string;
  feedback?: string;
  resposta?: string;
  timestamp?: number;
  nomeAluno?: string;
  idAtividade?: string;
  respostaFormatada?: string;
}

export interface ModuloConfig {
  id: string;
  nomeMod: string;
  turmaMod: string;
  statusMod: string;
}

export interface UsuarioConfig {
  id: string;
  usuario: string;
  nome: string;
}

export interface LogSeguranca {
  id: string;
  dataHora: string;
  matricula: string;
  nome: string;
  acao: string;
  detalhes: string;
}

export interface FrequenciaHoje {
  matricula: string;
  nome: string;
  presencasTotais: number;
  faltasTotais: number;
  presenteHoje: boolean;
  horaHoje: string;
}

// Já deve existir no seu index.ts, mas garanta que tem estas propriedades:
export interface AlunoRankingTutor {
  matricula: string;
  nome: string;
  turma: string;
  nivel: string | number; // O back manda string ("Iniciante"), mas o front antigo esperava number
  xp: number;
  posicao?: number;
  avatar?: string;
}

// Tipagem para a Frequência do Diário (Mensal)
export interface RegistroDiario {
  matricula: string;
  nome: string;
  frequencia: Record<
    string,
    { status: string; justificativa?: string; idFalta?: string }
  >;
}

export interface AlunoSimples {
  matricula: string;
  nome: string;
  turma: string;
}

export interface AlunoRisco {
  matricula: string;
  nome: string;
  turma: string;
  telefone: string;
  taxaPresenca: number;
  missoesAtrasadas: number;
}

export interface FichaAluno {
  dadosPessoais: {
    nome: string;
    email: string;
    telefone: string;
    responsavel: string;
    obs: string;
  };
  statusProjeto: string;
  turmaProjeto: string;
  xpTotal: number;
  nivel: string;
  frequencia: {
    taxa: number;
    totalPresencas: number;
    totalAulas: number;
  };
  historicoXP: HistoricoXP[];
}

interface HistoricoXP {
  id: string;
  data: string;
  atividade: string;
  xp: number;
  status: string;
}

export interface CorrecaoMissoesModalProps {
  missaoAberta: Atividade | null;
  entregas: Entrega[];
  carregando: boolean;
  notasTemp: Record<string, number>;
  onClose: () => void;
  onSetNotasTemp: (notas: Record<string, number>) => void;
  onAvaliar: (
    entrega: Entrega,
    statusAvaliacao: "Avaliado" | "Devolvida",
    feedbackTutor: string,
  ) => void;
  onReverter?: (entrega: Entrega) => Promise<void> | void;
  onExcluirEntrega?: (entrega: Entrega) => Promise<void> | void;
}

export interface GestaoFrequenciaModalProps {
  isOpen: boolean;
  onClose: () => void;
  abaDiario: "mensal" | "hoje";
  setAbaDiario: (aba: "mensal" | "hoje") => void;
  turmaDiario: string;
  setTurmaDiario: (val: string) => void;
  mesDiario: string;
  setMesDiario: (val: string) => void;
  anoDiario: string;
  setAnoDiario: (val: string) => void;
  carregandoFreq: boolean;
  diasComAula: string[];
  alunosDiario: RegistroDiario[];
  carregandoFreqHoje: boolean;
  freqHojeFiltrada: FrequenciaHoje[];
  dadosFreqHoje: FrequenciaHoje[];
  totalAulasTurma: number;
  filtroStatusHoje: "Todos" | "Presentes" | "Faltantes";
  setFiltroStatusHoje: (val: "Todos" | "Presentes" | "Faltantes") => void;
  ordenacaoFreq: "alfabetica" | "mais_faltas";
  setOrdenacaoFreq: (val: "alfabetica" | "mais_faltas") => void;

  // Justificativas
  modalJustificativaAberto: {
    matricula: string;
    nome: string;
    dia: string;
    idFalta?: string;
  } | null;
  setModalJustificativaAberto: (
    val: {
      matricula: string;
      nome: string;
      dia: string;
      idFalta?: string;
    } | null,
  ) => void;
  textoJustificativa: string;
  setTextoJustificativa: (val: string) => void;
  salvarJustificativa: () => void;
}

export interface AlunoGodMode {
  matricula: string;
  nome: string;
  turma: string;
  turmaTrilha?: string;
  statusTrilha?: string;
}

export interface GodModeModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export interface MissoesListProps {
  atividades: Atividade[];
  isLoading: boolean;
  turmasDisponiveis: string[];
  onEdit: (ativ: Atividade) => void;
  onDelete: (id: string) => void;
  onViewEntregas: (ativ: Atividade) => void;
  onAuditarEntregas?: (ativ: Atividade) => void;
  onSyncAula?: (missoes: Partial<Atividade>[], nomeAula: string) => void;
}

export interface NovaConquistaModalProps {
  badge: Badge;
  loading: boolean;
  onResgatar: (badge: Badge) => void;
}

export interface PerfilModalProps {
  dadosPerfil: PerfilAluno | null;
  carregando: boolean;
  salvando: boolean;
  onClose: () => void;
  onSalvar: (dadosAtualizados: PerfilAluno) => void;
  setDadosPerfil: (dados: PerfilAluno) => void;
  dadosBadges: DadosParaBadges | null;
  avatarAtual: string;
  totalCurtidas: number;
  onSalvarAvatar: (avatarId: string) => void;
  ofensivaDias: number; // NOVO: Dias restantes para a ofensiva, se aplicável
}

export interface PerfilPublicoModalProps {
  matriculaAlvo: string;
  matriculaVisualizador: string;
  onClose: () => void;
}

export interface PixModalProps {
  aluno: DadosAluno;
  onClose: () => void;
  onSuccess: () => void;
  alunoAlvoInicial?: string | null;
}

export interface ItemExtrato {
  id: string;
  mensagem: string;
  xp: number;
  tempo: number;
  tipo: "ENVIOU" | "RECEBEU";
}

export interface PortalHeaderProps {
  matricula: string;
  nomeAluno: string;
  turma: string;
  avatarUrl?: string;
  nomeProjeto?: string; // NOVO: Recebe o nome dinâmico da planilha
  notificacoes: Notificacao[];
  onAbrirRanking: () => void;
  onAbrirFrequencia: () => void;
  onAbrirCalendario?: () => void;
  onAbrirPerfil: () => void;
  onAbrirCertificados?: () => void;
  totalCertificados?: number;
  onLogout: () => void;
  onAbrirNovidades?: () => void;
  versaoAtualizacao?: string;
  onAbrirMissaoPorId?: (atividadeId: string) => void;
  temNovidadeNaoLida?: boolean;
}

export interface PortalCockpitProps {
  nomeAluno: string;
  statusTrilha?: string;
  missoesPendentes: number;
  ofensivaDias: number;
  checkinRealizado: boolean;
  nivelSistema: string;
  xpTotalSistema: number;
  totalCertificados: number;
  progressoNivel: {
    porcentagem: number;
    faltam: number;
    nomeProximo: string;
    isMaximo: boolean;
  };
  onFazerCheckin: () => void;
  onAbrirPix: () => void;
  onAbrirGabaritos: () => void;
  onAbrirJogos: () => void;
  onAbrirArena: () => void;
  onAbrirRifa: () => void;
  onAbrirBilhetes: () => void;
  onAbrirRegulamento: () => void;
  onAbrirCertificados: () => void;
  proximaMissao?: Atividade | null;
  missoesDevolvidas?: Atividade[];
  onAbrirMissao?: (atividade: Atividade) => void;
}

// ==========================================
// 5. FECHAMENTO DE CICLO (NOVO)
// ==========================================
export interface FechamentoCheckResult {
  mesDezembro: boolean;
  sorteioRealizado: boolean;
  modulosEncerrados: boolean;
  missaoPendenteCount: number;
}

// ==========================================
// 6. HALL DA FAMA & MEMORIAL DE FORMATURA
// ==========================================
export interface ProjetoConclusao {
  titulo: string;
  descricao: string;
  linkDeploy?: string;
  linkGithub?: string;
  aprovadoPeloTutor: boolean;
}

export interface CertificacaoTech {
  tech: string;
  nota: number; // 0 a 10
  aprovado: boolean; // nota >= 7
  dataTeste: number; // timestamp
  tentativas: number;
  badgeConcedida: string;
}

export interface QuestaoTechPublica {
  id: number;
  pergunta: string;
  opcoes: string[];
}

export interface MemorialFormatura {
  fraseFormatura: string;
  techStack: string[];
  fotoUrl?: string;
  certificacoesTech?: CertificacaoTech[];
  projetoDestaque: ProjetoConclusao;
  linkedinUrl?: string;
  githubUrl?: string;
  especialidadeOficial: string;
  seloHonorifico?: string;
  parecerTutor?: string;
  publicadoNoHall: boolean;
  anoFormacao: number;
  xpFinal: number;
  nivelFinal: string;
  totalAplausos: number;
  dataGraduacao?: number;
  consentimentoLGPD?: boolean;
  consentimentoLGPDData?: number;
}

// ==========================================
// 7. REGRAS DINÂMICAS DE CICLOS E PREMIAÇÃO
// ==========================================
export interface RegraCicloSemanal {
  ativo: boolean;
  diaFechamento: number; // 0 = Domingo, 1 = Segunda, 5 = Sexta
  horaFechamento: string; // "23:59"
  xpTop1: number;
  xpTop2_3: number;
  xpTop4_10: number;
  modoExecucao: "automatico" | "manual_com_alerta";
  brindeFisicoTop1?: boolean;
}

export interface RegraCicloMensal {
  ativo: boolean;
  diaFechamento: "ultimo_dia_mes";
  horaFechamento: string; // "23:59"
  xpTop1: number;
  xpTop2_3: number;
  xpTop4_10: number;
  modoExecucao: "automatico" | "manual_com_alerta";
  brindeFisicoTop1?: boolean;
}


// ==========================================
// 8. POLÍTICAS DE PONTUAÇÃO E GAMIFICAÇÃO
// ==========================================
export interface RegrasGamificacaoConfig {
  descontoAtrasoAtivo: boolean;
  xpDescontoPorDia: number;
  descontoGabaritoAtivo: boolean;
  percentualDescontoGabarito: number; // ex: 30
  pisoMinimoAtivo: boolean;
  percentualPisoMinimo: number; // ex: 10
  tetoAtrasoRankingAtivo: boolean;
  tetoSemanalAtraso: number; // ex: 50
  tetoMensalAtraso: number; // ex: 150
  badgesContamRanking: boolean;
  xpManualContaRanking: boolean;
  pixContaRanking: boolean;
  rankingCongelado?: boolean;
}

export interface RegrasCiclosConfig {
  semanal: RegraCicloSemanal;
  mensal: RegraCicloMensal;
  gamificacao?: RegrasGamificacaoConfig;
}

export interface CicloHistoricoItem {
  id: string; // Ex: "mensal_2026_10" ou "semanal_2026_W44"
  tipo: "semanal" | "mensal";
  chave: string;
  dataFechamento: number; // timestamp
  fechadoPor: string; // "automacao" | "tutor:nome"
  regrasAplicadas: {
    xpTop1: number;
    xpTop2_3: number;
    xpTop4_10: number;
  };
  totalPremiados: number;
  premiados: Array<{
    matricula: string;
    nome: string;
    turma: string;
    posicao: number;
    xpAcumulado: number;
    xpBonus: number;
  }>;
  mensagens: {
    turma1: string;
    turma2: string;
    geral: string;
  };
  status: "FECHADO" | "ESTORNADO";
  estornadoEm?: number;
  estornadoPor?: string;
}
// ==========================================
// 9. CERTIFICADOS OFICIAIS DO PFT
// ==========================================
export interface CertificadoPFT {
  id: string; // ID do arquivo no Google Drive
  modulo: string; // Nome oficial do módulo (ex: "CSS Essencial Cores, Tipografia e Layout Básico")
  titulo: string; // Título legível do certificado
  arquivoNome: string;
  urlPreview: string; // Link para visualizar direto no Google Drive
  urlDownload: string; // Link direto para download do PDF
  dataImportacao?: string;
}

// ==========================================
// 10. CARD DE STORY DO HALL DA FAMA (9:16)
// ==========================================
export interface DadosCardStory {
  matricula: string;
  nome: string;
  avatar: string;
  anoFormacao: number;
  xpFinal: number;
  nivelFinal: string;
  especialidade?: string;
  seloHonorifico?: string;
  fraseFormatura?: string;
  techStack?: string[];
  projetosConcluidos?: number;
  totalAplausos?: number;
}

export interface CardCompartilharModalProps {
  isOpen: boolean;
  onClose: () => void;
  formando: DadosCardStory;
}

// ==========================================
// 11. ECOSSISTEMA DE NOTIFICAÇÕES & WEB PUSH
// ==========================================
export interface PushSubscriptionRecord {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  atualizadoEm: number;
}

export interface RegrasNotificacoesConfig {
  ativo: boolean;
  notificarXpBadges: boolean;
  notificarCorrecoes: boolean;
  notificarNovasAtividades: boolean;
  modoIncentivo?: boolean;
  cobrancaAutomatica: {
    ativo: boolean;
    diasSemana: number[];
    horaDisparo: string;
  };
}

export interface AvisoTurmaBroadcast {
  id: string;
  turmaAlvo: string;
  titulo: string;
  mensagem: string;
  tipo: string;
  tempo: number;
  atividadeId?: string;
  linkAcao?: string;
}

// ==========================================
// 12. PLANEJAMENTO SEMANAL INTELIGENTE (IA)
// ==========================================
export interface EncontroCronograma {
  id: string;
  data: string;
  diaSemana: string;
  turma: string;
  aulasStr: string;
  aulasNumeros: number[];
  modulo: string;
  observacao: string;
  metodologia: string;
  temMiniprojeto: boolean;
  aulaMiniprojeto?: number;
}

export interface CodePenBundle {
  titulo: string;
  explicacao: string;
  html: string;
  css: string;
  js: string;
  roteiroSala?: string;
}

export interface PacotePlanejamentoSemanal {
  id: string;
  encontro: EncontroCronograma;
  aulasAnterioresResumo: string[];
  aulasFuturasResumo: string[];
  gabaritosLiberadosCount: number;
  whatsappMensagem?: string;
  miniprojeto?: CodePenBundle;
  laboratorio?: CodePenBundle;
  atualizadoEm: number;
}

// ==========================================
// 13. RETROSPECTIVA / RECORDES DO HALL DA FAMA
// ==========================================
export interface HallTopItem {
  matricula: string;
  nome: string;
  avatar: string;
  turma: string;
  valor: number;
  detalhe?: string;
}

export interface HallTurmaResumo {
  turma: string;
  totalAlunos: number;
  xpTotal: number;
  entregasTotal: number;
  presencasTotal: number;
}

export interface HallRankingsPorEscopo {
  entregas: HallTopItem[];
  presencas: HallTopItem[];
  curtidas: HallTopItem[];
  pixEnviado: HallTopItem[];
  pixRecebido: HallTopItem[];
  duelosVencidos: HallTopItem[];
  podiosCiclo: HallTopItem[];
  conquistas: HallTopItem[];
  aplausos: HallTopItem[];
}

export interface HallStatsTemporada {
  ano: number;
  atualizadoEm: number;
  placarGeral: {
    totalAlunosAtivos: number;
    totalXpEscola: number;
    totalEntregas: number;
    totalPresencas: number;
    totalDuelos: number;
    totalCurtidas: number;
    totalPixMovimentado: number;
    totalBilhetesRifa: number;
  };
  batalhaTurmas: {
    turma1: HallTurmaResumo;
    turma2: HallTurmaResumo;
  };
  ganhadorRifa?: {
    nome: string;
    matricula: string;
    bilhete: string;
  } | null;
  rankings: {
    geral: HallRankingsPorEscopo;
    turma1: HallRankingsPorEscopo;
    turma2: HallRankingsPorEscopo;
  };
}

