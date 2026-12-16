"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  useCallback,
  useMemo,
} from "react";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import {
  DadosAluno,
  Atividade,
  PerfilAluno,
  FrequenciaHistorico,
  DadosFrequencia,
  Notificacao,
  CertificadoPFT,
} from "@/src/types";

import { calcularBadges, Badge } from "@/src/utils/badges";
import OTPCheckIn from "@/src/components/OTPCheckIn";
import PixModal from "@/src/components/PixModal";
import RankingModal from "@/src/components/RankingModal";
import PortalHeader from "@/src/components/PortalHeader";
import PwaInstallBanner from "@/src/components/PwaInstallBanner";
import PerfilModal from "@/src/components/PerfilModal";
import NovaConquistaModal from "@/src/components/NovaConquistaModal";
import NovidadesModal, {
  VERSAO_ATUAL_PLATAFORMA,
  compararVersoes,
} from "@/src/components/NovidadesModal";
import ResponderMissaoModal from "@/src/components/ResponderMissaoModal";
import CalendarioOficial from "@/src/components/CalendarioOficial";
import CertificadosModal from "@/src/components/CertificadosModal";
import PortalCockpit from "@/src/components/PortalCockpit";
import { PerfilAtualizado } from "@/src/components/LojaRifaModal";
import LojaRifaModal from "@/src/components/LojaRifaModal";
import MeusBilhetesModal from "@/src/components/MeusBilhetesModal";
import RegulamentoModal from "@/src/components/RegulamentoModal";
import JogosModal from "@/src/components/JogosModal";
import DuelosPanel from "@/src/components/DuelosPanel";
import { apiAluno, apiGeral } from "@/src/services/api";
import { useToast } from "@/src/contexts/ToastContext";
import ThreeInteractiveBg from "@/src/components/ThreeInteractiveBg";
import { CockpitSkeleton, TableSkeleton } from "@/src/components/Skeletons";
import PftBackgroundPattern from "@/src/components/PftBackgroundPattern";
import { useMotionConfig } from "@/src/lib/motion";

const subscribe = (callback: () => void) => {
  if (typeof window !== "undefined") {
    window.addEventListener("storage", callback);
    return () => window.removeEventListener("storage", callback);
  }
  return () => {};
};

const getSnapshot = () =>
  typeof window !== "undefined" ? localStorage.getItem("alunoLogado") : null;
const getServerSnapshot = () => null;

export default function PortalDashboard() {
  const router = useRouter();
  const { toast } = useToast();

  const [montado, setMontado] = useState(false);
  const dadosSalvos = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const aluno: DadosAluno | null = useMemo(() => {
    return dadosSalvos ? JSON.parse(dadosSalvos) : null;
  }, [dadosSalvos]);

  // ================= ESTADOS =================
  const { staggerContainer, staggerItem, prefersReduced } = useMotionConfig();
  const [progressoNivel, setProgressoNivel] = useState({
    porcentagem: 0,
    faltam: 0,
    nomeProximo: "Bronze",
    isMaximo: false,
  });
  const [nomeProjeto, setNomeProjeto] = useState("Portal Educacional");
  const [carregandoPortal, setCarregandoPortal] = useState(true);
  const [statusTrilhaAtual, setStatusTrilhaAtual] = useState<string>("Ativo");
  const [badgesPermanentesSalvas, setBadgesPermanentesSalvas] = useState<string[]>([]);
  const [historicoAnosCount, setHistoricoAnosCount] = useState<number>(0);
  const [atividades, setAtividades] = useState<Atividade[]>([]);

  const [cursoSelecionado, setCursoSelecionado] = useState<string | null>(null);
  const [modoVisualizacao, setModoVisualizacao] = useState<"grade" | "trilha">("grade");
  const [aulasFechadas, setAulasFechadas] = useState<Record<string, boolean>>(
    {},
  );

  const [xpTotalSistema, setXpTotalSistema] = useState(0);
  const [nivelSistema, setNivelSistema] = useState("Iniciante");
  const [avatarSistema, setAvatarSistema] = useState("avatar-padrao");
  const [curtidasSistema, setCurtidasSistema] = useState(0);
  const [ofensivaDias, setOfensivaDias] = useState(0);
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [estatisticas, setEstatisticas] = useState({
    xpDoado: 0,
    xpRecebido: 0,
    totalCheckins: 0,
  });

  const [badgesResgatadas, setBadgesResgatadas] = useState<string[]>([]);
  const [novasConquistas, setNovasConquistas] = useState<Badge[]>([]);
  const [resgatandoBadge, setResgatandoBadge] = useState(false);
  const [lojaAberta, setLojaAberta] = useState(false);
  const [saldoCarteira, setSaldoCarteira] = useState(0); // 🔥 Novo estado
  const [modalBilhetesAberto, setModalBilhetesAberto] = useState(false);
  const [modalRegulamentoAberto, setModalRegulamentoAberto] = useState(false);
  const [certificados, setCertificados] = useState<CertificadoPFT[]>([]);
  const [modalCertificadosAberto, setModalCertificadosAberto] = useState(false);
  const [certificadoFocadoId, setCertificadoFocadoId] = useState<string | null>(null);

  const abrirCertificadoNoPortal = (cert: CertificadoPFT) => {
    setPerfilAberto(false);
    setCertificadoFocadoId(cert.id);
    setModalCertificadosAberto(true);
  };

  const [abaAtividade, setAbaAtividade] = useState<
    "Pendentes" | "Atrasadas" | "Devolvidas" | "Concluidas"
  >("Pendentes");
  const [buscaAtividade, setBuscaAtividade] = useState("");
  const [ordemAulasPortal, setOrdemAulasPortal] = useState<"asc" | "desc">("asc");

  const [checkinRealizado, setCheckinRealizado] = useState(false);
  const [modalSenhaAberto, setModalSenhaAberto] = useState(false);

  const [missaoAberta, setMissaoAberta] = useState<Atividade | null>(null);
  const [enviando, setEnviando] = useState(false);

  const [zapConfirmado, setZapConfirmado] = useState(true);
  const [zapLink, setZapLink] = useState("");
  const [confirmandoZap, setConfirmandoZap] = useState(false);

  const [perfilAberto, setPerfilAberto] = useState(false);
  const [dadosPerfil, setDadosPerfil] = useState<PerfilAluno | null>(null);
  const [carregandoPerfil, setCarregandoPerfil] = useState(false);
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);

  const [modalFrequenciaAberto, setModalFrequenciaAberto] = useState(false);
  const [modalCalendarioAberto, setModalCalendarioAberto] = useState(false);
  const [diaFechamentoSemanal, setDiaFechamentoSemanal] = useState<number>(0);
  const [carregandoFrequencia, setCarregandoFrequencia] = useState(false);
  const [dadosFrequencia, setDadosFrequencia] =
    useState<DadosFrequencia | null>(null);

  const [modalPresenteAberto, setModalPresenteAberto] = useState(false);
  const [resgatandoPresente, setResgatandoPresente] = useState(false);
  const [aniversarioJaResgatado, setAniversarioJaResgatado] = useState(false);

  const [modalPixAberto, setModalPixAberto] = useState(false);
  const [alvoPix, setAlvoPix] = useState<string | null>(null);
  const [rankingAberto, setRankingAberto] = useState(false);
  const [jogosAberto, setJogosAberto] = useState(false);
  const [arenaAberta, setArenaAberta] = useState(false);

  const [versaoAtualizacao, setVersaoAtualizacao] = useState(VERSAO_ATUAL_PLATAFORMA);
  const [markdownAtualizacao, setMarkdownAtualizacao] = useState("");
  const [modalNovidadesAberto, setModalNovidadesAberto] = useState(false);
  const [cardNotificacaoNovidades, setCardNotificacaoNovidades] = useState(false);

  // ================= EFEITOS =================
  useEffect(() => {
    const handleAbrirPixEvent = (e: CustomEvent) => {
      setAlvoPix(e.detail);
      setModalPixAberto(true);
    };
    window.addEventListener(
      "abrirPixRequest",
      handleAbrirPixEvent as EventListener,
    );
    return () =>
      window.removeEventListener(
        "abrirPixRequest",
        handleAbrirPixEvent as EventListener,
      );
  }, []);

  const carregarPortal = useCallback(async (nocache?: boolean | unknown) => {
    if (!aluno) return;
    const skipCache = nocache === true;
    try {
      const data = await apiAluno.carregarPortal(aluno.matricula, skipCache);
      if (data.status === "sucesso") {
        if (data.statusTrilha) setStatusTrilhaAtual(String(data.statusTrilha));
        setXpTotalSistema(data.xpTotal);
        if (data.progressoNivel) setProgressoNivel(data.progressoNivel);
        setNivelSistema(data.nivel);
        if (data.avatar) setAvatarSistema(data.avatar);
        if (data.totalCurtidas !== undefined)
          setCurtidasSistema(data.totalCurtidas);
        if (data.ofensivaDias !== undefined) setOfensivaDias(data.ofensivaDias);
        setZapConfirmado(data.whatsapp.confirmado);
        setZapLink(data.whatsapp.link);
        setAtividades(data.atividades);
        setNotificacoes(data.notificacoes || []);
        setBadgesResgatadas(data.badgesResgatadas || []);
        if (Array.isArray(data.badgesPermanentesSalvas)) {
          setBadgesPermanentesSalvas(data.badgesPermanentesSalvas);
        }
        if (typeof data.historicoAnosCount === "number") {
          setHistoricoAnosCount(data.historicoAnosCount);
        }
        if (data.stats) setEstatisticas(data.stats);
        if (data.aniversario) {
          const resgatado = Boolean(data.aniversario.jaResgatado);
          setAniversarioJaResgatado(resgatado);
          if (data.aniversario.isAniversario && !resgatado) {
            setModalPresenteAberto(true);
          } else {
            setModalPresenteAberto(false);
          }
        }
        // 🔥 ATUALIZE O SALDO AQUI
        setSaldoCarteira(data.saldoCarteira || 0);
        if (data.certificadosPFT && Array.isArray(data.certificadosPFT)) {
          setCertificados(data.certificadosPFT);
        }
      }
    } catch (e: unknown) {
      console.error("Erro ao carregar o portal:", (e as Error).message);
    } finally {
      setCarregandoPortal(false);
    }
  }, [aluno]);

  useEffect(() => {
    setMontado(true);
    const buscarConfiguracoes = async () => {
      try {
        const data = await apiGeral.buscarConfiguracoes();
        if (data.status === "sucesso") {
          setNomeProjeto(
            data.configuracoes.nomeProjeto || "Portal Educacional",
          );
          const versaoBanco = data.configuracoes.VERSAO_NOVIDADES
            ? String(data.configuracoes.VERSAO_NOVIDADES)
            : "";
          if (versaoBanco && compararVersoes(versaoBanco, VERSAO_ATUAL_PLATAFORMA) > 0) {
            setVersaoAtualizacao(versaoBanco);
            if (data.configuracoes.NOVIDADES_MARKDOWN) {
              setMarkdownAtualizacao(String(data.configuracoes.NOVIDADES_MARKDOWN));
            }
          }
        }
      } catch (e: unknown) {
        console.warn("Erro ao buscar configurações:", (e as Error).message);
      }
    };
    buscarConfiguracoes();
  }, []);

  useEffect(() => {
    if (montado && dadosSalvos === null) router.push("/portal/login");
    else if (montado && aluno) {
      carregarPortal();
      const dataHoje = new Date().toLocaleDateString("pt-BR");
      const ultimoCheckin = localStorage.getItem(`checkin_${aluno.matricula}`);
      if (ultimoCheckin === dataHoje) setCheckinRealizado(true);
    }
  }, [montado, aluno, carregarPortal, router, dadosSalvos]);

  // Efeito exclusivo para o card de novidades (avisa com card flutuante sempre que houver nova versão)
  useEffect(() => {
    if (montado && aluno && versaoAtualizacao) {
      const versaoLida = localStorage.getItem(`novidades_${aluno.matricula}`);
      if (versaoLida !== versaoAtualizacao) {
        const silenciadoRaw = localStorage.getItem(`novidades_silenciado_${aluno.matricula}`);
        const agora = Date.now();
        if (silenciadoRaw) {
          try {
            const parsed = JSON.parse(silenciadoRaw) as { versao?: string; timestamp?: number };
            if (
              parsed.versao === versaoAtualizacao &&
              typeof parsed.timestamp === "number" &&
              agora - parsed.timestamp < 43200000
            ) {
              return;
            }
          } catch {
            // Formato legado (apenas timestamp): ignora para garantir disparo da nova versão
          }
        }
        setCardNotificacaoNovidades(true);
      }
    }
  }, [montado, aluno, versaoAtualizacao]);

  useEffect(() => {
    if (novasConquistas.length > 0)
      confetti({
        particleCount: 200,
        spread: 80,
        origin: { y: 0.5 },
        zIndex: 99999,
      });
  }, [novasConquistas.length]);

  useEffect(() => {
    if (modalPresenteAberto)
      confetti({
        particleCount: 250,
        spread: 100,
        origin: { y: 0.4 },
        zIndex: 99999,
        colors: ["#f59e0b", "#fbbf24", "#fcd34d"],
      });
  }, [modalPresenteAberto]);

  useEffect(() => {
    if (!montado || !aluno || carregandoPortal) return;

    const dadosBadges = {
      atividades: atividades,
      xpTotal: xpTotalSistema,
      xpDoado: estatisticas.xpDoado,
      xpRecebido: estatisticas.xpRecebido,
      totalCheckins: estatisticas.totalCheckins,
      whatsappConfirmado: zapConfirmado,
      aniversarioResgatado: aniversarioJaResgatado,
      totalCurtidas: curtidasSistema,
      statusTrilha: statusTrilhaAtual || aluno.statusTrilha,
      certificadosCount: certificados.length,
      historicoAnosCount,
      badgesPermanentesSalvas,
    };
    const badgesAtuais = calcularBadges(dadosBadges);
    const badgesDesbloqueadas = badgesAtuais.filter((b) => b.desbloqueada);

    const novas = badgesDesbloqueadas.filter(
      (b) => !b.permanente && b.recompensa > 0 && !badgesResgatadas.includes(b.id),
    );

    if (novas.length > 0) {
      setNovasConquistas((prev) => {
        const filaReal = [...prev];
        novas.forEach((n) => {
          if (!filaReal.some((p) => p.id === n.id) && !badgesResgatadas.includes(n.id)) {
            filaReal.push(n);
          }
        });
        return filaReal;
      });
    }
  }, [
    montado,
    aluno,
    carregandoPortal,
    atividades,
    xpTotalSistema,
    estatisticas,
    zapConfirmado,
    badgesResgatadas,
    curtidasSistema,
    aniversarioJaResgatado,
  ]);

  // ================= FUNÇÕES DE AÇÃO =================
  const resgatarRecompensaBadge = async (badge: Badge) => {
    if (!aluno || resgatandoBadge) return;
    setResgatandoBadge(true);
    // Atualização otimista imediata para não reaparecer a mesma badge na tela
    setBadgesResgatadas((prev) => (prev.includes(badge.id) ? prev : [...prev, badge.id]));
    setNovasConquistas((prev) => prev.filter((b) => b.id !== badge.id));

    try {
      const data = await apiAluno.resgatarBadge(
        aluno.matricula,
        badge.id,
        badge.recompensa,
        badge.nome,
      );
      if (data.status === "sucesso") {
        // 🔥 TOAST GAMIFICADO PARA RECOMPENSA
        toast(
          `+${badge.recompensa} XP Resgatado!`,
          "reward",
          "Conquista Épica!",
        );
        carregarPortal(true);
      } else if (data.status === "aviso") {
        setBadgesResgatadas((prev) => (prev.includes(badge.id) ? prev : [...prev, badge.id]));
        setNovasConquistas((prev) => prev.filter((b) => b.id !== badge.id));
        toast(data.mensagem || "Conquista já resgatada anteriormente!", "info", "Já Conquistada");
      } else {
        toast(data.mensagem || "Ops!", "warning", "Atenção");
      }
    } catch {
      toast("Erro de conexão ao resgatar conquista.", "error", "Erro");
    } finally {
      setResgatandoBadge(false);
    }
  };

  const confirmarEntradaGrupo = async () => {
    if (!aluno) return;
    setConfirmandoZap(true);
    try {
      const data = await apiAluno.confirmarWhatsapp(aluno.matricula);
      if (data.status === "sucesso") {
        setZapConfirmado(true);
        toast(
          "Perfeito! Agora você não perde nenhum aviso.",
          "success",
          "WhatsApp Confirmado!",
        );
      }
    } catch {
      toast("Erro ao confirmar entrada no grupo.", "error", "Erro de Conexão");
    } finally {
      setConfirmandoZap(false);
    }
  };

  const fazerLogout = async () => {
    try {
      await fetch("/api/alunos/logout", { method: "POST" });
    } catch {
      // ignora erro de rede no logout
    }
    localStorage.removeItem("alunoLogado");
    router.push("/portal/login");
  };

  const enviarMissao = async (respostaFinal: string, xpCalculado?: number) => {
    if (!aluno || !missaoAberta) return;
    setEnviando(true);
    try {
      const data = await apiAluno.enviarMissao(
        aluno.matricula,
        missaoAberta.id,
        respostaFinal,
        xpCalculado,
      );
      if (data.status === "sucesso") {
        // 🔥 LÓGICA INTELIGENTE DE FEEDBACK PARA QUIZ VS PROJETO (Regra 18: Peak-End Rule)
        if (data.mensagem.includes("Resposta errada")) {
          toast(data.mensagem, "quiz_wrong", "Quase lá...");
        } else if (data.mensagem.includes("Resposta correta")) {
          toast(data.mensagem, "quiz_correct", "Na Mosca!");
          if (!prefersReduced) {
            confetti({
              particleCount: 45,
              spread: 60,
              origin: { y: 0.6 },
              colors: ["#ff5500", "#34c759", "#fbbf24"],
            });
          }
        } else {
          toast(data.mensagem, "success", "Missão Enviada!");
          if (!prefersReduced) {
            confetti({
              particleCount: 40,
              spread: 55,
              origin: { y: 0.6 },
              colors: ["#ff5500", "#34c759", "#fbbf24"],
            });
          }
        }

        setMissaoAberta(null);
        
        if (data.atividadeAtualizada) {
          setAtividades((prev) =>
            prev.map((ativ) =>
              ativ.id === data.atividadeAtualizada.id
                ? {
                    ...ativ,
                    status: data.atividadeAtualizada.status,
                    respostaEnviada: data.atividadeAtualizada.respostaEnviada,
                    xpGanho: data.atividadeAtualizada.xpGanho,
                    dataEnvio: data.atividadeAtualizada.dataEnvio,
                    feedback: data.atividadeAtualizada.feedback
                  }
                : ativ
            )
          );
        }

        if (data.perfilAtualizado) {
          setXpTotalSistema(data.perfilAtualizado.xpTotal);
          setNivelSistema(data.perfilAtualizado.nivel);
          setSaldoCarteira(data.perfilAtualizado.saldoCarteira);
          if (data.perfilAtualizado.progressoNivel) {
            setProgressoNivel(data.perfilAtualizado.progressoNivel);
          }
        }
      } else {
        toast(data.mensagem, "warning", "Atenção!");
      }
    } catch {
      toast("Erro ao tentar enviar a missão.", "error", "Falha na Rede");
    } finally {
      setEnviando(false);
    }
  };


  const abrirPerfil = async () => {
    if (!aluno) return;
    setPerfilAberto(true);
    setCarregandoPerfil(true);
    try {
      const data = await apiAluno.buscarPerfil(aluno.matricula);
      if (data.status === "sucesso") {
        setDadosPerfil(data.perfil);
      } else {
        toast(data.mensagem, "warning", "Ops!");
      }
    } catch {
      toast("Erro ao abrir perfil.", "error", "Erro");
    } finally {
      setCarregandoPerfil(false);
    }
  };

  const salvarPerfil = async (dadosAtualizados: PerfilAluno) => {
    if (!dadosAtualizados) return;
    setSalvandoPerfil(true);
    try {
      const data = await apiAluno.atualizarContatos(
        dadosAtualizados.matricula,
        dadosAtualizados.turma,
        dadosAtualizados.telefoneAluno,
        dadosAtualizados.telefoneResponsavel,
      );
      if (data.status === "sucesso") {
        toast(
          "Seus dados foram atualizados com sucesso.",
          "success",
          "Perfil Salvo!",
        );
        setPerfilAberto(false);
      } else {
        toast(data.mensagem, "warning", "Atenção");
      }
    } catch {
      toast("Erro ao tentar salvar perfil.", "error", "Erro de Rede");
    } finally {
      setSalvandoPerfil(false);
    }
  };

  const abrirMissaoPorId = (id: string) => {
    const ativ = atividades.find((a) => String(a.id) === String(id));
    if (ativ) {
      setMissaoAberta(ativ);
    }
  };

  const abrirMeuCalendario = async () => {
    setModalCalendarioAberto(true);
    if (!dadosFrequencia && aluno) {
      try {
        const data = await apiAluno.minhaFrequencia(aluno.matricula);
        if (data && data.status === "sucesso") setDadosFrequencia(data);
      } catch {
        // Falha silenciosa em background
      }
    }
    try {
      const res = await apiGeral.buscarRegrasCiclos();
      if (res.status === "sucesso" && res.regras?.semanal?.diaFechamento !== undefined) {
        setDiaFechamentoSemanal(Number(res.regras.semanal.diaFechamento));
      }
    } catch {
      // Falha silenciosa
    }
  };

  const abrirMinhaFrequencia = async () => {
    if (!aluno) return;
    setModalFrequenciaAberto(true);
    setCarregandoFrequencia(true);
    try {
      const data = await apiAluno.minhaFrequencia(aluno.matricula);
      if (data.status === "sucesso") setDadosFrequencia(data);
    } catch {
      toast("Erro ao carregar frequência.", "error", "Falha");
    } finally {
      setCarregandoFrequencia(false);
    }
  };

  const resgatarPresente = async () => {
    if (!aluno || resgatandoPresente) return;
    setResgatandoPresente(true);
    // Trava imediata de estado no cliente para impedir novas execuções
    setModalPresenteAberto(false);
    setAniversarioJaResgatado(true);

    try {
      const data = await apiAluno.resgatarAniversario(aluno.matricula);
      if (data.status === "sucesso") {
        confetti({
          particleCount: 150,
          spread: 80,
          origin: { y: 0.6 },
          colors: ["#f59e0b", "#fbbf24", "#10b981"],
        });
        toast(
          "Presente resgatado! Parabéns pelo seu dia!",
          "reward",
          "Feliz Aniversário!",
        );
        carregarPortal(true);
      } else {
        toast(data.mensagem || "Presente já resgatado!", "warning", "Atenção");
      }
    } catch {
      toast("Erro ao tentar resgatar o presente.", "error", "Falha");
    } finally {
      setResgatandoPresente(false);
    }
  };

  const salvarNovoAvatar = async (emoji: string) => {
    if (!aluno) return;
    setAvatarSistema(emoji);
    try {
      await apiAluno.salvarAvatar(aluno.matricula, emoji);
    } catch {}
  };

  const toggleAula = (nomeAula: string) => {
    setAulasFechadas((prev) => ({ ...prev, [nomeAula]: !prev[nomeAula] }));
  };

  // ================= CÁLCULOS E FILTROS =================
  const atividadesAguardandoValidacao = atividades.filter((a) => {
    const st = a.status?.toLowerCase().trim() || "";
    return st === "aguardando validação" || st === "aguardando validacao";
  });

  const missoesPendentes = atividades.filter((a) => {
    const st = a.status?.toLowerCase().trim() || "pendente";
    const stMod = a.statusModulo?.toLowerCase() || "aberto";
    if (stMod === "encerrado" || stMod === "em breve") return false;

    return st === "pendente" || st === "devolvida";
  }).length;

  const qtdPendentes = atividades.filter((a) => {
    const st = a.status?.toLowerCase().trim() || "pendente";
    const stMod = a.statusModulo?.toLowerCase() || "aberto";
    if (stMod === "encerrado" || stMod === "em breve") return false;

    return (
      (st === "pendente" || st === "devolvida") && a.statusPrazo !== "Atrasada"
    );
  }).length;

  const qtdAtrasadas = atividades.filter((a) => {
    const st = a.status?.toLowerCase().trim() || "pendente";
    const stMod = a.statusModulo?.toLowerCase() || "aberto";
    if (stMod === "encerrado" || stMod === "em breve") return false;

    return (
      (st === "pendente" || st === "devolvida") && a.statusPrazo === "Atrasada"
    );
  }).length;

  const qtdConcluidas = atividades.filter((a) => {
    const st = a.status?.toLowerCase().trim() || "pendente";
    return st !== "pendente" && st !== "devolvida" && st !== "aguardando validação" && st !== "aguardando validacao";
  }).length;

  const atividadesFiltradas = atividades.filter((a) => {
    const matchBusca = a.titulo
      .toLowerCase()
      .includes(buscaAtividade.toLowerCase());
    if (!matchBusca) return false;

    const st = a.status?.toLowerCase().trim() || "pendente";
    const stMod = a.statusModulo?.toLowerCase() || "aberto";

    if (abaAtividade === "Devolvidas") {
      return st === "devolvida";
    }
    if (abaAtividade === "Pendentes") {
      if (stMod === "encerrado" || stMod === "em breve") return false;
      return (
        (st === "pendente" || st === "devolvida") &&
        a.statusPrazo !== "Atrasada"
      );
    }
    if (abaAtividade === "Atrasadas") {
      if (stMod === "encerrado" || stMod === "em breve") return false;
      return (
        (st === "pendente" || st === "devolvida") &&
        a.statusPrazo === "Atrasada"
      );
    }
    if (abaAtividade === "Concluidas")
      return st !== "pendente" && st !== "devolvida" && st !== "aguardando validação" && st !== "aguardando validacao";
    return true;
  });

  // 🔥 MOTOR DE CURSOS
  const trilhasDeEstudo = useMemo(() => {
    const grupos: Record<
      string,
      {
        status: string;
        todasMissoes: Atividade[];
        missoesFiltradas: Atividade[];
        concluidas: number;
        xpTotal: number;
      }
    > = {};

    atividades.forEach((ativ) => {
      const nomeMod =
        ativ.modulo && ativ.modulo.trim() !== "" ? ativ.modulo : "Módulo Geral";
      if (!grupos[nomeMod]) {
        grupos[nomeMod] = {
          status: ativ.statusModulo || "Aberto",
          todasMissoes: [],
          missoesFiltradas: [],
          concluidas: 0,
          xpTotal: 0,
        };
      }

      grupos[nomeMod].todasMissoes.push(ativ);
      grupos[nomeMod].xpTotal += Number(ativ.xp) || 0;

      const st = ativ.status?.toLowerCase();
      if (
        st === "avaliado" ||
        st === "avaliada" ||
        st === "aguardando correção"
      ) {
        grupos[nomeMod].concluidas++;
      }
    });

    atividadesFiltradas.forEach((ativ) => {
      const nomeMod =
        ativ.modulo && ativ.modulo.trim() !== "" ? ativ.modulo : "Módulo Geral";
      if (grupos[nomeMod]) {
        grupos[nomeMod].missoesFiltradas.push(ativ);
      }
    });

    return grupos;
  }, [atividades, atividadesFiltradas]);

  const abrirMissaoEspecial = (ativ: Atividade, statusCurso: string) => {
    const missaoAjustada = { ...ativ };
    if (statusCurso.toLowerCase() === "encerrado") {
      missaoAjustada.dataLimite = "01/01/2000";
    }
    setMissaoAberta(missaoAjustada);
  };

  // 🔥 REGRAS 16 & 19: Missões devolvidas (Zeigarnik) e Próxima Missão Recomendada (Von Restorff)
  const missoesDevolvidas = useMemo(() => {
    return atividades.filter((a) => {
      if (a.status?.toLowerCase().trim() !== "devolvida") return false;
      const nomeMod = a.modulo && a.modulo.trim() !== "" ? a.modulo : "Módulo Geral";
      const modStatus = (trilhasDeEstudo[nomeMod]?.status || a.statusModulo || "Aberto").toLowerCase().trim();
      return modStatus === "aberto" || modStatus.includes("recupera");
    });
  }, [atividades, trilhasDeEstudo]);

  const atividadesDevolvidas = missoesDevolvidas;

  const proximaMissao = useMemo(() => {
    return (
      atividades.find((a) => {
        const st = a.status?.toLowerCase().trim() || "pendente";
        if (st !== "pendente") return false;
        const nomeMod = a.modulo && a.modulo.trim() !== "" ? a.modulo : "Módulo Geral";
        const modStatus = (trilhasDeEstudo[nomeMod]?.status || "Aberto").toLowerCase();
        return modStatus === "aberto" || modStatus.includes("recupera");
      }) || null
    );
  }, [atividades, trilhasDeEstudo]);

  // 🔥 MOTOR DE TEMAS DE LINGUAGEM
  const getTemaCurso = (nomeCurso: string) => {
    const n = nomeCurso.toLowerCase();
    if (n.includes("python"))
      return { bg: "from-blue-600 to-cyan-500", icon: "🐍" };
    if (n.includes("javascript") || n.includes("js"))
      return { bg: "from-amber-400 to-orange-500", icon: "🟨" };
    if (n.includes("html"))
      return { bg: "from-orange-500 to-rose-500", icon: "🌐" };
    if (n.includes("css"))
      return { bg: "from-indigo-500 to-blue-500", icon: "🎨" };
    return { bg: "from-slate-700 to-slate-800", icon: "💻" };
  };

  // ================= RENDERIZAÇÃO =================
  if (!montado || !aluno || carregandoPortal)
    return <CockpitSkeleton />;

  return (
    <main className="min-h-screen relative bg-pft-sand dark:bg-pft-navy-deep text-slate-800 dark:text-slate-100 font-sans pb-12 transition-colors duration-300 overflow-hidden">
      {/* Three.js interactive custom background */}
      <ThreeInteractiveBg />

      {/* PFT Authentic Circuit & Nodes Motif */}
      <PftBackgroundPattern />

      {/* Ambient glowing blobs */}
      <div className="absolute top-[-10%] right-[-10%] w-[45vw] h-[45vw] rounded-full aurora-bg-blob-1 animate-float-slow pointer-events-none" />
      <div className="absolute bottom-[-15%] left-[-15%] w-[50vw] h-[50vw] rounded-full aurora-bg-blob-2 animate-float-medium pointer-events-none" />
      <div className="absolute top-[40%] right-[30%] w-[30vw] h-[30vw] rounded-full aurora-bg-blob-3 animate-glow-pulse pointer-events-none" />

      {/* MODAIS GLOBAIS */}
      {modalPixAberto && (
        <PixModal
          aluno={aluno}
          alunoAlvoInicial={alvoPix}
          onClose={() => {
            setModalPixAberto(false);
            setAlvoPix(null);
          }}
          onSuccess={() => carregarPortal(true)}
        />
      )}
      {rankingAberto && (
        <RankingModal aluno={aluno} onClose={() => setRankingAberto(false)} />
      )}
      {novasConquistas.length > 0 && (
        <NovaConquistaModal
          badge={novasConquistas[0]}
          loading={resgatandoBadge}
          onResgatar={resgatarRecompensaBadge}
        />
      )}
      {modalNovidadesAberto && (
        <NovidadesModal
          versao={versaoAtualizacao}
          markdown={markdownAtualizacao}
          matricula={aluno?.matricula}
          onClose={() => {
            if (aluno) {
              localStorage.setItem(
                `novidades_${aluno.matricula}`,
                versaoAtualizacao,
              );
            }
            setModalNovidadesAberto(false);
          }}
        />
      )}

      {/* ═══ CARD FLUTUANTE DE NOTIFICAÇÃO DE NOVIDADES (CONVITE INTERATIVO) ═══ */}
      <AnimatePresence>
        {cardNotificacaoNovidades && !modalNovidadesAberto && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.92 }}
            transition={{ type: "spring", damping: 22, stiffness: 300 }}
            className="fixed bottom-6 right-6 z-50 max-w-sm w-[calc(100vw-3rem)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-indigo-500/30 dark:border-indigo-500/40 rounded-3xl p-5 shadow-[0_12px_45px_rgba(99,102,241,0.28)] flex flex-col gap-3 select-none"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 via-purple-600 to-pink-500 flex items-center justify-center text-xl shrink-0 shadow-md shadow-indigo-500/20">
                  🚀
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-display font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                      Nova Atualização!
                    </h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30">
                      {versaoAtualizacao.startsWith("v") ? versaoAtualizacao : `v${versaoAtualizacao}`}
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                    Aniversários no Calendário, Atalhos Mobile e Stories 9:16 liberados!
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  if (aluno) {
                    localStorage.setItem(
                      `novidades_silenciado_${aluno.matricula}`,
                      JSON.stringify({ versao: versaoAtualizacao, timestamp: Date.now() })
                    );
                  }
                  setCardNotificacaoNovidades(false);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs p-1 rounded-lg transition-colors cursor-pointer"
                title="Fechar notificação"
              >
                ✕
              </button>
            </div>

            {/* Pills temáticas das novidades */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20 flex items-center gap-1">
                🏛️ Wrapped 2026
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-300 border border-sky-500/20 flex items-center gap-1">
                📊 9 Rankings Top 3
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border border-emerald-500/20 flex items-center gap-1">
                🔔 Web Push
              </span>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => {
                  setCardNotificacaoNovidades(false);
                  setModalNovidadesAberto(true);
                }}
                className="cursor-pointer flex-1 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 hover:brightness-110 text-white font-black text-xs py-2.5 px-4 rounded-xl shadow-md shadow-indigo-500/25 transition-all flex items-center justify-center gap-1.5 active:scale-95"
              >
                <span>✨ Ver Novidades</span>
                <span>→</span>
              </button>

              <button
                onClick={() => {
                  if (aluno) {
                    localStorage.setItem(
                      `novidades_silenciado_${aluno.matricula}`,
                      JSON.stringify({ versao: versaoAtualizacao, timestamp: Date.now() })
                    );
                  }
                  setCardNotificacaoNovidades(false);
                }}
                className="cursor-pointer px-3 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 font-bold text-xs rounded-xl border border-slate-200 dark:border-white/10 transition-colors active:scale-95"
              >
                Depois
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {missaoAberta && aluno && (
        <ResponderMissaoModal
          missaoAberta={missaoAberta}
          onClose={() => setMissaoAberta(null)}
          onEnviar={enviarMissao}
          enviando={enviando}
          respostaInicial={missaoAberta.respostaEnviada || ""}
          matricula={aluno.matricula}
          onStatusAtualizado={(atividadeAtualizada: Atividade, perfilAtualizado: PerfilAtualizado) => {
            setAtividades((prev) =>
              prev.map((ativ) =>
                ativ.id === atividadeAtualizada.id
                  ? {
                      ...ativ,
                      status: atividadeAtualizada.status,
                      respostaEnviada: atividadeAtualizada.respostaEnviada,
                      xpGanho: atividadeAtualizada.xpGanho,
                      dataEnvio: atividadeAtualizada.dataEnvio,
                      statusPrazo: atividadeAtualizada.statusPrazo,
                      feedback: atividadeAtualizada.feedback
                    }
                  : ativ
              )
            );
            setXpTotalSistema(perfilAtualizado.xpTotal);
            setNivelSistema(perfilAtualizado.nivel);
            setSaldoCarteira(perfilAtualizado.saldoCarteira);
            if (perfilAtualizado.progressoNivel) {
              setProgressoNivel(perfilAtualizado.progressoNivel);
            }
          }}
        />
      )}

      {aluno && (
        <LojaRifaModal
          isOpen={lojaAberta}
          onClose={() => setLojaAberta(false)}
          matricula={aluno.matricula}
          saldoCarteira={saldoCarteira}
          onCompraSucesso={(perfilAtualizado) => {
            setXpTotalSistema(perfilAtualizado.xpTotal);
            setNivelSistema(perfilAtualizado.nivel);
            setSaldoCarteira(perfilAtualizado.saldoCarteira);
            if (perfilAtualizado.progressoNivel) {
              setProgressoNivel(perfilAtualizado.progressoNivel);
            }
          }}
        />
      )}

      {aluno && (
        <MeusBilhetesModal
          isOpen={modalBilhetesAberto}
          onClose={() => setModalBilhetesAberto(false)}
          matricula={aluno.matricula}
        />
      )}

      {aluno && (
        <JogosModal
          isOpen={jogosAberto}
          onClose={() => setJogosAberto(false)}
          aluno={aluno}
          onXpUpdate={() => carregarPortal(true)}
        />
      )}

      <DuelosPanel 
        isOpen={arenaAberta} 
        onClose={() => setArenaAberta(false)} 
        onXpUpdate={() => carregarPortal(true)}
      />

      <RegulamentoModal
        isOpen={modalRegulamentoAberto}
        onClose={() => setModalRegulamentoAberto(false)}
      />

      <div className="relative z-30">
        <PortalHeader
          matricula={aluno.matricula}
          nomeAluno={aluno.nome}
          turma={aluno.turma}
          avatarUrl={avatarSistema}
          nomeProjeto={nomeProjeto}
          notificacoes={notificacoes}
          onAbrirRanking={() => setRankingAberto(true)}
          onAbrirFrequencia={abrirMinhaFrequencia}
          onAbrirCalendario={abrirMeuCalendario}
          onAbrirPerfil={abrirPerfil}
          onAbrirCertificados={() => setModalCertificadosAberto(true)}
          totalCertificados={certificados.length}
          onLogout={fazerLogout}
          onAbrirNovidades={() => setModalNovidadesAberto(true)}
          versaoAtualizacao={versaoAtualizacao}
          onAbrirMissaoPorId={abrirMissaoPorId}
          temNovidadeNaoLida={cardNotificacaoNovidades}
        />
      </div>

      {/* AVISO DO WHATSAPP */}
      {!zapConfirmado && zapLink && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 backdrop-blur-md text-emerald-950 dark:text-white p-4 shadow-md border-b border-emerald-200 dark:border-emerald-500/20 flex flex-col md:flex-row items-center justify-between gap-4 animate-in slide-in-from-top duration-300 relative z-10">
          <div className="flex items-center gap-3">
            <span className="text-4xl animate-bounce">💬</span>
            <div>
              <h3 className="font-display font-bold text-lg leading-tight">
                Você ainda não está no nosso WhatsApp!
              </h3>
              <p className="text-emerald-700 dark:text-emerald-300 text-sm">
                É obrigatório entrar no grupo da sua turma para receber avisos e
                não perder missões.
              </p>
            </div>
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <a
              href={zapLink}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-emerald-500 text-white font-black py-2 px-6 rounded-xl text-center flex-1 md:flex-none shadow hover:brightness-110 transition-all active:scale-95"
            >
              1. Entrar no Grupo
            </a>
            <button
              onClick={confirmarEntradaGrupo}
              disabled={confirmandoZap}
              className="cursor-pointer bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 font-bold py-2 px-6 rounded-xl shadow-sm transition-all disabled:opacity-50 flex-1 md:flex-none active:scale-95"
            >
              {confirmandoZap ? "..." : "2. Já Entrei!"}
            </button>
          </div>
        </div>
      )}

      {/* BOAS-VINDAS E COCKPIT DO ALUNO (COMPONENTIZADO) */}
      <PortalCockpit
        nomeAluno={aluno.nome}
        statusTrilha={statusTrilhaAtual || aluno.statusTrilha}
        missoesPendentes={missoesPendentes}
        ofensivaDias={ofensivaDias}
        checkinRealizado={checkinRealizado}
        nivelSistema={nivelSistema}
        xpTotalSistema={xpTotalSistema}
        totalCertificados={certificados.length}
        progressoNivel={progressoNivel}
        onFazerCheckin={() => setModalSenhaAberto(true)}
        onAbrirPix={() => {
          setModalPixAberto(true);
          setAlvoPix(null);
        }}
        onAbrirGabaritos={() => router.push("/portal/gabaritos")}
        onAbrirJogos={() => setJogosAberto(true)}
        onAbrirArena={() => setArenaAberta(true)}
        onAbrirRifa={() => setLojaAberta(true)}
        onAbrirBilhetes={() => setModalBilhetesAberto(true)}
        onAbrirRegulamento={() => setModalRegulamentoAberto(true)}
        onAbrirCertificados={() => setModalCertificadosAberto(true)}
        proximaMissao={proximaMissao}
        missoesDevolvidas={missoesDevolvidas}
        onAbrirMissao={(ativ) => {
          const nomeMod = ativ.modulo && ativ.modulo.trim() !== "" ? ativ.modulo : "Módulo Geral";
          abrirMissaoEspecial(ativ, trilhasDeEstudo[nomeMod]?.status || "Aberto");
        }}
      />

      {/* BANNER ÉPICO: HALL DA FAMA */}
      <div className="max-w-[1536px] w-full mx-auto px-4 md:px-8 mt-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden bg-gradient-to-r from-amber-50 via-amber-100/50 to-yellow-50 dark:from-amber-500/15 dark:via-purple-950/30 dark:to-amber-900/15 border border-amber-300 dark:border-amber-500/30 hover:border-amber-400/60 rounded-3xl p-6 md:p-8 shadow-xl dark:shadow-2xl transition-all duration-300 group"
        >
          {/* Efeitos de brilho no fundo */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 blur-[100px] rounded-full pointer-events-none group-hover:bg-amber-500/20 transition-all" />
          <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-purple-600/10 blur-[80px] rounded-full pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="flex items-start md:items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-600 flex items-center justify-center text-3xl shadow-[0_0_25px_rgba(251,191,36,0.4)] shrink-0 border-2 border-amber-200">
                🏛️
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-full border border-amber-300 dark:border-amber-500/30">
                    O Santuário dos Campeões
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">
                    • Ciclo Letivo 2026
                  </span>
                </div>
                <h3 className="text-xl md:text-2xl font-display font-black text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-200 transition-colors">
                  Hall da Fama • As Lendas do Trilha Tech
                </h3>
                <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed font-medium">
                  Os maiores programadores que concluíram a jornada e deixaram sua marca gravada na história. Veja o pódio dos mestres e a pontuação lendária dos formandos!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full lg:w-auto shrink-0">
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => router.push("/hall-da-fama")}
                className="cursor-pointer w-full sm:w-auto px-6 py-3.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-wider rounded-2xl shadow-[0_0_25px_rgba(245,158,11,0.35)] flex items-center justify-center gap-2 transition-all border border-yellow-200"
              >
                <span>Explorar Hall da Fama</span>
                <span className="text-base">🏆 &rarr;</span>
              </motion.button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* BANNER INTELIGENTE DE INSTALAÇÃO PWA */}
      <PwaInstallBanner />

      {/* SEÇÃO: ATIVIDADES DEVOLVIDAS PELO TUTOR */}
      {atividadesDevolvidas.length > 0 && (
        <div className="max-w-[1536px] w-full mx-auto px-4 md:px-8 mt-6 relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="glass-panel p-6 rounded-3xl border border-rose-500/30 bg-rose-500/10 shadow-xl shadow-rose-500/5">
            <h3 className="text-lg font-display font-black text-rose-500 dark:text-rose-400 flex items-center gap-2 mb-2">
              <span className="animate-pulse">⚠️</span> Missões Devolvidas pelo Tutor ({atividadesDevolvidas.length})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mb-4">
              O tutor solicitou correções nas seguintes missões. Clique no card abaixo para ler o feedback e reenviar sua atividade:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {atividadesDevolvidas.map((ativ) => (
                <div 
                  key={ativ.id} 
                  onClick={() => abrirMissaoEspecial(ativ, trilhasDeEstudo[ativ.modulo || ""]?.status || "Aberto")}
                  className="cursor-pointer bg-white dark:bg-slate-900/80 rounded-2xl p-4 border border-rose-500/40 hover:border-rose-500 flex flex-col justify-between shadow-sm relative overflow-hidden group hover:scale-[1.01] transition-all duration-300"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full blur-xl pointer-events-none group-hover:bg-rose-500/15 transition-all"></div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 px-2 py-0.5 bg-rose-500/10 rounded-md border border-rose-500/20">
                        {!!ativ.resolucaoTyping ? "Digitação" : ativ.tipo}
                      </span>
                      <span className="text-[9px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-300 bg-rose-500/20 px-2 py-0.5 rounded-full animate-pulse border border-rose-500/30">
                        Ajuste Necessário
                      </span>
                    </div>
                    <h4 className="font-display font-bold text-sm text-slate-800 dark:text-white mt-1 leading-tight">
                      {ativ.titulo}
                    </h4>
                    {ativ.feedback && (
                      <p className="text-xs text-rose-600 dark:text-rose-300 mt-2 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-xl border border-rose-200 dark:border-rose-900/40 font-medium leading-relaxed">
                        💬 <strong>Feedback:</strong> {ativ.feedback}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Valendo: <strong className="text-slate-200">{ativ.xp} XP</strong></span>
                    <span className="text-rose-500 font-bold flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>Refazer Missão</span> ➔
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SEÇÃO: ATIVIDADES AGUARDANDO VALIDAÇÃO */}
      {atividadesAguardandoValidacao.length > 0 && (
        <div className="max-w-[1536px] w-full mx-auto px-4 md:px-8 mt-6 relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="glass-panel p-6 rounded-3xl border border-amber-500/20 bg-amber-500/5 shadow-xl">
            <h3 className="text-lg font-display font-black text-amber-600 dark:text-amber-400 flex items-center gap-2 mb-4">
              <span>⏳</span> Atividades Enviadas mas Não Validadas ({atividadesAguardandoValidacao.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Estas missões foram entregues no Portal, mas ainda precisam ser validadas no Google Classroom.
              Enquanto não forem validadas, o XP correspondente não será creditado. Se a atividade for validada com atraso,
              descontos de XP serão aplicados regressivamente.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {atividadesAguardandoValidacao.map((ativ) => (
                <div 
                  key={ativ.id} 
                  onClick={() => abrirMissaoEspecial(ativ, trilhasDeEstudo[ativ.modulo || ""]?.status || "Aberto")}
                  className="cursor-pointer bg-white dark:bg-slate-900/60 rounded-2xl p-4 border border-amber-500/30 flex flex-col justify-between shadow-sm relative overflow-hidden group hover:border-amber-500 hover:scale-[1.01] transition-all duration-300"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-xl pointer-events-none group-hover:bg-amber-500/10 transition-all"></div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 px-2 py-0.5 bg-amber-500/10 rounded-md border border-amber-500/20">
                      {!!ativ.resolucaoTyping ? "Digitação" : ativ.tipo}
                    </span>
                    <h4 className="font-display font-bold text-sm text-slate-800 dark:text-white mt-2 leading-tight">
                      {ativ.titulo}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {ativ.descricao}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs">
                    <span className="text-slate-400">XP Estimado: <strong className="text-slate-300">{ativ.xp}</strong></span>
                    <span className="text-amber-500 font-bold animate-pulse flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>⚠️ Pendente AVA</span> ➔
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ÁREA DE CURSOS E MISSÕES */}
      <div className="max-w-[1536px] w-full mx-auto mt-8 relative z-10">
        <div className="glass-panel p-6 md:p-8 rounded-3xl border border-white/10 shadow-2xl">
          {/* Filtros e Busca */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <h3 className="text-xl font-display font-black text-slate-800 dark:text-white flex items-center gap-2">
              🎯 Suas Missões e Trilhas
            </h3>
            <div className="w-full md:w-64">
              <input
                type="text"
                placeholder="Pesquisar missão..."
                value={buscaAtividade}
                onChange={(e) => setBuscaAtividade(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950/50 border border-slate-300 dark:border-slate-700/60 text-slate-800 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-brand-primary shadow-inner transition-all duration-200"
              />
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-2 mb-6 no-scrollbar">
            {atividadesDevolvidas.length > 0 && (
              <button
                onClick={() => setAbaAtividade("Devolvidas")}
                className={`cursor-pointer whitespace-nowrap px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold transition-all border ${abaAtividade === "Devolvidas" ? "bg-rose-500/20 text-rose-500 dark:text-rose-300 border-rose-500/50 shadow-lg shadow-rose-500/10 scale-102 animate-pulse" : "bg-rose-500/10 text-rose-400 border-rose-500/20 hover:bg-rose-500/20"}`}
              >
                ⚠️ Devolvidas ({atividadesDevolvidas.length})
              </button>
            )}
            <button
              onClick={() => setAbaAtividade("Pendentes")}
              className={`cursor-pointer whitespace-nowrap px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold transition-all border ${abaAtividade === "Pendentes" ? "bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-500/40 shadow-lg shadow-amber-500/10 scale-102" : "bg-slate-100 dark:bg-slate-950/30 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5 hover:bg-slate-200 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-white"}`}
            >
              ⏳ No Prazo ({qtdPendentes})
            </button>
            <button
              onClick={() => setAbaAtividade("Atrasadas")}
              className={`cursor-pointer whitespace-nowrap px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold transition-all border ${abaAtividade === "Atrasadas" ? "bg-red-500/20 text-red-600 dark:text-red-300 border-red-500/40 shadow-lg shadow-red-500/10 scale-102" : "bg-slate-100 dark:bg-slate-950/30 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5 hover:bg-slate-200 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-white"}`}
            >
              🚨 Atrasadas ({qtdAtrasadas})
            </button>
            <button
              onClick={() => setAbaAtividade("Concluidas")}
              className={`cursor-pointer whitespace-nowrap px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold transition-all border ${abaAtividade === "Concluidas" ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border-emerald-500/40 shadow-lg shadow-emerald-500/10 scale-102" : "bg-slate-100 dark:bg-slate-950/30 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5 hover:bg-slate-200 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-white"}`}
            >
              ✅ Concluídas ({qtdConcluidas})
            </button>

              <div className="flex-1" />

              <button
                onClick={() => setOrdemAulasPortal(prev => prev === "asc" ? "desc" : "asc")}
                className="cursor-pointer whitespace-nowrap px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold transition-all border bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/20"
              >
                {ordemAulasPortal === "asc" ? "⬇️ Aulas Crescentes" : "⬆️ Aulas Decrescentes"}
              </button>
            </div>

          {atividadesFiltradas.length === 0 ? (
            <div className="bg-slate-100 dark:bg-slate-950/40 p-12 rounded-2xl border border-slate-200 dark:border-white/5 text-center text-slate-500 dark:text-slate-400 shadow-inner flex flex-col items-center animate-in fade-in">
              <div className="text-5xl opacity-40 mb-3 animate-bounce">📭</div>
              <p className="font-bold font-display text-sm uppercase tracking-wide">
                Nenhuma missão encontrada para esta categoria.
              </p>
            </div>
          ) : (
            <div className="mt-4">
              {!cursoSelecionado ? (
                // ================= TELA 1: GALERIA DE CURSOS =================
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <h3 className="font-display font-black text-2xl text-slate-800 dark:text-white mb-6 flex items-center gap-2">
                    <span>🎓</span> Suas Trilhas de Estudo
                  </h3>
                  <motion.div
                    variants={staggerContainer}
                    initial="hidden"
                    animate="visible"
                    className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6"
                  >
                    {Object.entries(trilhasDeEstudo).map(([nomeCurso, info]) => {
                      if (info.missoesFiltradas.length === 0) return null;

                      const statusStr = info.status.toLowerCase();
                      const isTrancado = statusStr === "em breve";
                      const isEncerrado = statusStr === "encerrado";
                      const isRecuperacao =
                        statusStr === "recuperação" ||
                        statusStr === "recuperacao";
                      const progressoPct =
                        info.todasMissoes.length === 0
                          ? 0
                          : Math.round(
                              (info.concluidas / info.todasMissoes.length) * 100,
                            );

                      const tema = getTemaCurso(nomeCurso);

                      let selo = (
                        <span className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-black px-2.5 py-1 rounded-lg uppercase shadow-sm">
                          🟢 Aberto
                        </span>
                      );
                      let corFiltro = "";

                      if (isTrancado) {
                        corFiltro =
                          "grayscale-[80%] opacity-80 cursor-not-allowed";
                        selo = (
                          <span className="bg-slate-800 text-slate-300 text-[10px] font-black px-2.5 py-1 rounded-lg uppercase shadow-sm border border-slate-700">
                            🔒 Em Breve
                          </span>
                        );
                      } else if (isEncerrado) {
                        corFiltro =
                          "grayscale-[30%] opacity-90 cursor-pointer hover:border-red-500/30";
                        selo = (
                          <span className="bg-red-500/20 text-red-300 text-[10px] font-black px-2.5 py-1 rounded-lg uppercase shadow-sm border border-red-500/40">
                            🔴 Encerrado
                          </span>
                        );
                      } else if (isRecuperacao) {
                        corFiltro =
                          "cursor-pointer hover:ring-2 hover:ring-amber-500/50 hover:border-amber-500/40";
                        selo = (
                          <span className="bg-amber-500/20 text-amber-300 text-[10px] font-black px-2.5 py-1 rounded-lg uppercase shadow-sm border border-amber-500/40 animate-pulse">
                            🟡 Recuperação
                          </span>
                        );
                      } else {
                        corFiltro =
                          "cursor-pointer hover:ring-2 hover:ring-brand-primary/50 hover:border-brand-primary/40";
                      }

                      return (
                        <motion.div
                          variants={staggerItem}
                          whileHover={isTrancado || prefersReduced ? {} : { y: -4, scale: 1.02 }}
                          whileTap={isTrancado || prefersReduced ? {} : { scale: 0.98 }}
                          key={nomeCurso}
                          onClick={() =>
                            !isTrancado && setCursoSelecionado(nomeCurso)
                          }
                          className={`bg-white dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-md flex flex-col group overflow-hidden transition-all duration-300 ${corFiltro}`}
                        >
                          {/* 🌟 BANNER SUPERIOR COM TEMA */}
                          <div
                            className={`h-36 bg-gradient-to-br ${tema.bg} relative overflow-hidden flex items-center justify-center shrink-0`}
                          >
                            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-20 mix-blend-overlay"></div>

                            <span className="text-6xl relative z-10 group-hover:scale-110 transition-transform duration-500 drop-shadow-md">
                              {tema.icon}
                            </span>

                            <div className="absolute top-3 right-3 z-10">
                              {selo}
                            </div>
                          </div>

                          {/* INFORMAÇÕES INFERIORES */}
                          <div className="p-5 flex-1 flex flex-col justify-between">
                            <h4
                              className={`font-display font-black text-lg leading-tight mb-4 ${isTrancado ? "text-slate-500" : "text-slate-800 dark:text-white"}`}
                            >
                              {nomeCurso}
                            </h4>

                            <div className="mt-auto">
                              <div className="flex justify-between text-xs font-bold text-slate-400 mb-1.5">
                                <span>Progresso da Trilha</span>
                                <span>{progressoPct}%</span>
                              </div>
                              <div className="w-full bg-slate-100 dark:bg-slate-950/50 border border-slate-200 dark:border-white/5 rounded-full h-2.5 overflow-hidden shadow-inner">
                                <div
                                  className={`h-full rounded-full transition-all duration-1000 ${progressoPct === 100 ? "bg-emerald-500" : isTrancado ? "bg-slate-600" : "bg-brand-primary"}`}
                                  style={{ width: `${progressoPct}%` }}
                                ></div>
                              </div>
                              <div className="flex justify-between items-center mt-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                <span>
                                  {info.concluidas} / {info.todasMissoes.length}{" "}
                                  Aulas
                                </span>
                                <span className="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900/30">
                                  ⭐ {info.xpTotal} XP
                                </span>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </motion.div>
                </div>
              ) : (
                // ================= TELA 2: LISTA DE MISSÕES DO CURSO COM SANFONA DE AULAS =================
                <div className="animate-in slide-in-from-right-8 duration-300">
                  <button
                    onClick={() => setCursoSelecionado(null)}
                    className="cursor-pointer mb-6 inline-flex items-center gap-2 px-5 py-2.5 bg-white dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-900/60 border border-slate-200/80 dark:border-white/5 shadow-sm text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-all hover:-translate-x-1 active:scale-95"
                  >
                    <span>←</span> Voltar para Trilhas
                  </button>
 
                  {/* 🌟 CABEÇALHO DO CURSO COM TEMA */}
                  <div
                    className={`rounded-3xl p-6 md:p-10 mb-8 text-white shadow-xl relative overflow-hidden bg-gradient-to-r ${getTemaCurso(cursoSelecionado).bg} animate-in zoom-in-95 duration-500 border border-white/10`}
                  >
                    <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-20 mix-blend-overlay"></div>
                    <div className="absolute top-0 right-0 opacity-20 text-9xl transform translate-x-4 -translate-y-4">
                      {getTemaCurso(cursoSelecionado).icon}
                    </div>
 
                    <div className="relative z-10">
                      <span className="bg-white/20 backdrop-blur-sm text-white border border-white/30 text-[10px] font-black px-3 py-1.5 rounded-lg uppercase tracking-widest mb-4 inline-block shadow-sm">
                        Módulo Atual
                      </span>
                      <h2 className="text-3xl md:text-5xl font-black mb-3 drop-shadow-md">
                        {cursoSelecionado}
                      </h2>
                      <p className="text-white/80 font-medium text-sm md:text-base">
                        {trilhasDeEstudo[cursoSelecionado].concluidas} de{" "}
                        {trilhasDeEstudo[cursoSelecionado].todasMissoes.length}{" "}
                        missões concluídas no total.
                      </p>

                      {/* Alternador de Visualização Premium */}
                      <div className="mt-6 flex bg-white/30 dark:bg-slate-950/80 backdrop-blur-md border border-white/30 dark:border-white/10 p-1 rounded-2xl w-fit relative z-20 shadow-md">
                        <button
                          type="button"
                          onClick={() => setModoVisualizacao("grade")}
                          className={`cursor-pointer px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all ${
                            modoVisualizacao === "grade"
                              ? "bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/20"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          🗂️ Grade
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoVisualizacao("trilha")}
                          className={`cursor-pointer px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all ${
                            modoVisualizacao === "trilha"
                              ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/20"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          🗺️ Trilha
                        </button>
                      </div>
 
                      {trilhasDeEstudo[cursoSelecionado].status.toLowerCase() ===
                        "encerrado" && (
                        <div className="mt-6 bg-red-950/40 backdrop-blur-md border border-red-500/30 p-4 rounded-xl flex items-start gap-3 shadow-lg">
                          <span className="text-xl">🔴</span>
                          <div>
                            <h4 className="font-black text-red-200 text-sm">
                              Este Módulo foi Encerrado!
                            </h4>
                            <p className="text-red-300/80 text-xs mt-1">
                              O prazo final expirou. Você pode visualizar o
                              conteúdo e acessar a Central de Gabaritos para
                              revisão, mas envios de atividades estão bloqueados.
                            </p>
                          </div>
                        </div>
                      )}
                      {trilhasDeEstudo[cursoSelecionado].status
                        .toLowerCase()
                        .includes("recupera") && (
                        <div className="mt-6 bg-amber-950/40 backdrop-blur-md border border-amber-500/30 p-4 rounded-xl flex items-start gap-3 shadow-lg">
                          <span className="text-xl animate-pulse">🟡</span>
                          <div>
                            <h4 className="font-black text-amber-200 text-sm">
                              Semana de Recuperação!
                            </h4>
                            <p className="text-amber-300/80 text-xs mt-1">
                              O módulo já acabou, mas o professor concedeu um
                              prazo extra. Envie suas missões pendentes o mais
                              rápido possível!
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
 
                  {trilhasDeEstudo[cursoSelecionado].missoesFiltradas.length ===
                  0 ? (
                    <div className="bg-white dark:bg-slate-950/40 p-8 rounded-2xl border border-slate-200 dark:border-white/5 text-center text-slate-600 dark:text-slate-400 shadow-sm flex flex-col items-center">
                      <div className="text-4xl opacity-40 mb-3">📭</div>
                      <p className="font-bold">
                        Nenhuma missão nesta aba (Pendentes/Concluídas).
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {/* 🔥 AGRUPAMENTO POR AULA */}
                      {Object.entries(
                        trilhasDeEstudo[cursoSelecionado].missoesFiltradas.reduce(
                          (acc, ativ) => {
                            const match = ativ.titulo.match(/^(?:\[\s*)?(Aula\s*\d+)(?:\s*\]|\s*[-:]|\s|$)/i);
                            const aula = match ? match[1] : "Outras Atividades";
                            if (!acc[aula]) acc[aula] = [];
                            acc[aula].push(ativ);
                            return acc;
                          },
                          {} as Record<string, Atividade[]>,
                        ),
                      )
                        .sort(([aulaA], [aulaB]) => {
                          if (aulaA === "Outras Atividades") return 1;
                          if (aulaB === "Outras Atividades") return -1;
                          return ordemAulasPortal === "asc"
                            ? aulaA.localeCompare(aulaB, undefined, { numeric: true, sensitivity: 'base' })
                            : aulaB.localeCompare(aulaA, undefined, { numeric: true, sensitivity: 'base' });
                        })
                        .map(([nomeAula, missoesDaAula]) => {
                          const isAulaFechada = aulasFechadas[nomeAula] || false;
 
                          return (
                            <div
                              key={nomeAula}
                              className="bg-white dark:bg-slate-900/40 rounded-2xl border border-slate-200/80 dark:border-white/5 overflow-hidden shadow-md transition-colors"
                            >
                              <div
                                onClick={() => toggleAula(nomeAula)}
                                className="bg-slate-50/90 dark:bg-slate-950/50 hover:bg-slate-100 dark:hover:bg-slate-900/50 border-b border-slate-200/80 dark:border-white/5 p-5 flex justify-between items-center cursor-pointer transition-colors"
                              >
                                <h3 className="font-display font-black text-slate-800 dark:text-white flex items-center gap-3 text-lg">
                                  <span className="text-2xl">
                                    {getTemaCurso(cursoSelecionado).icon}
                                  </span>{" "}
                                  {nomeAula}
                                </h3>
                                <div className="flex items-center gap-3">
                                  <span className="bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/5 shadow-sm">
                                    {missoesDaAula.length}{" "}
                                    {missoesDaAula.length === 1
                                      ? "item"
                                      : "itens"}
                                  </span>
                                  <span
                                    className={`text-slate-400 font-bold transition-transform duration-300 ${isAulaFechada ? "" : "rotate-180"}`}
                                  >
                                    ▼
                                  </span>
                                </div>
                              </div>

                              {!isAulaFechada && (
                                modoVisualizacao === "grade" ? (
                                  <motion.div
                                    variants={staggerContainer}
                                    initial="hidden"
                                    animate="visible"
                                    className="p-4 md:p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"
                                  >
                                    {missoesDaAula.map((ativ) => {
                                      const st = ativ.status?.toLowerCase().trim();
                                      const isConcluida =
                                        st === "avaliado" ||
                                        st === "avaliada" ||
                                        st === "aguardando correção";
                                      const isDevolvida = st === "devolvida";
                                      const isAguardandoValidacao = st === "aguardando validação" || st === "aguardando validacao";

                                      return (
                                        <motion.div
                                          key={ativ.id}
                                          variants={staggerItem}
                                          layoutId={prefersReduced ? undefined : `missao-card-${ativ.id}`}
                                          className={`bg-white dark:bg-slate-950/60 rounded-2xl border shadow-sm flex flex-col overflow-hidden relative transition-shadow hover:shadow-xl hover:-translate-y-1 ${isConcluida ? "border-emerald-500/30" : isAguardandoValidacao ? "border-amber-500/40 shadow-amber-500/5" : isDevolvida ? "border-red-500/40" : "border-slate-200/80 dark:border-white/5 hover:border-brand-primary/40"}`}
                                        >
                                          <div
                                            className={`h-2 w-full ${isConcluida ? "bg-emerald-500" : isAguardandoValidacao ? "bg-amber-500" : isDevolvida ? "bg-red-500" : !!ativ.resolucaoTyping ? "bg-indigo-500" : ativ.tipo === "Quiz" ? "bg-amber-400" : ativ.tipo === "Material" ? "bg-emerald-400" : "bg-brand-primary"}`}
                                          ></div>
                                          <div className="p-5 flex-1 flex flex-col">
                                            <div className="flex justify-between items-start mb-4">
                                              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md uppercase tracking-wider shadow-sm ${!!ativ.resolucaoTyping ? "bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/40" : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/5"}`}>
                                                {!!ativ.resolucaoTyping ? "Digitação" : ativ.tipo}
                                              </span>
                                              <span className="text-[10px] bg-slate-100 dark:bg-slate-900/50 text-slate-500 font-bold px-2 py-1 rounded border border-slate-200 dark:border-white/5">
                                                ID: {ativ.id.replace("ATIV-", "")}
                                              </span>
                                            </div>
                                            <h4 className="font-bold text-slate-800 dark:text-white text-lg mb-3 leading-tight line-clamp-2">
                                              {ativ.titulo}
                                            </h4>
                                            <div className="mt-auto pt-4 space-y-3">
                                              {isConcluida ? (
                                                <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 rounded-xl p-3 flex justify-between items-center">
                                                  <span className="text-emerald-700 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5">
                                                    <span className="text-base">
                                                      ✅
                                                    </span>{" "}
                                                    Concluída
                                                  </span>
                                                  <span className="bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-300 text-[10px] font-black px-2 py-1 rounded uppercase shadow-sm border border-emerald-200 dark:border-emerald-800">
                                                    ⭐ {ativ.xpGanho || ativ.xp} XP
                                                  </span>
                                                </div>
                                              ) : isAguardandoValidacao ? (
                                                <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 rounded-xl p-3 flex justify-between items-center">
                                                  <span className="text-amber-700 dark:text-amber-400 font-bold text-xs flex items-center gap-1.5 animate-pulse">
                                                    <span className="text-base">
                                                      ⏳
                                                    </span>{" "}
                                                    Em Validação
                                                  </span>
                                                  <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-black px-2 py-1 rounded uppercase shadow-sm border border-amber-200 dark:border-amber-800">
                                                    Pendente
                                                  </span>
                                                </div>
                                              ) : isDevolvida ? (
                                                <div className="bg-rose-50 dark:bg-red-950/20 border border-rose-200 dark:border-red-900/30 rounded-xl p-3 flex justify-between items-center">
                                                  <span className="text-rose-700 dark:text-red-400 font-bold text-xs flex items-center gap-1.5">
                                                    <span className="text-base">
                                                      ⚠️
                                                    </span>{" "}
                                                    Devolvida
                                                  </span>
                                                </div>
                                              ) : (
                                                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 rounded-xl p-3 flex justify-between items-center">
                                                  <span className="text-slate-500 dark:text-slate-400 font-bold text-xs flex items-center gap-1.5">
                                                    <span className="text-base">
                                                      ⏳
                                                    </span>{" "}
                                                    Pendente
                                                  </span>
                                                  <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-black px-2 py-1 rounded uppercase shadow-sm border border-slate-200 dark:border-transparent">
                                                    ⭐ {ativ.xp} XP
                                                  </span>
                                                </div>
                                              )}
                                              <button
                                                onClick={() =>
                                                  abrirMissaoEspecial(
                                                    ativ,
                                                    trilhasDeEstudo[
                                                      cursoSelecionado
                                                    ].status,
                                                  )
                                                }
                                                className={`cursor-pointer w-full text-sm font-black py-3 px-4 rounded-xl transition-all active:scale-95 shadow-sm flex items-center justify-center gap-1.5 ${isConcluida ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/50" : isAguardandoValidacao ? "bg-amber-100 hover:bg-amber-200 text-amber-900 dark:bg-amber-600/20 dark:text-amber-300 dark:hover:bg-amber-600/30 border border-amber-300 dark:border-amber-500/30" : isDevolvida ? "bg-red-500 hover:bg-red-600 text-white shadow-red-500/20" : "bg-pft-orange hover:bg-orange-600 text-white shadow-md shadow-orange-500/20"}`}
                                              >
                                                {isConcluida
                                                  ? "✓ Ver Detalhes"
                                                  : isAguardandoValidacao
                                                    ? "⏳ Em Validação"
                                                    : isDevolvida
                                                      ? "Refazer Missão 🔄"
                                                      : "Abrir Atividade"}
                                              </button>
                                            </div>
                                          </div>
                                        </motion.div>
                                      );
                                    })}
                                  </motion.div>
                                ) : (
                                  /* TRILHA DE APRENDIZADO (TIMELINE) */
                                  <div className="p-6 md:p-10 relative flex flex-col items-center w-full min-h-[250px] overflow-hidden animate-in slide-in-from-top-2 duration-300">
                                    {/* Linha vertical conectora centralizada */}
                                    <div className="absolute left-8 md:left-1/2 top-0 bottom-0 w-1 bg-gradient-to-b from-indigo-500/30 via-teal-500/30 to-emerald-500/30 transform md:-translate-x-1/2" />
                                    
                                    <div className="w-full space-y-10 relative z-10">
                                      {missoesDaAula.map((ativ, index) => {
                                        const st = ativ.status?.toLowerCase().trim();
                                        const isConcluida =
                                          st === "avaliado" ||
                                          st === "avaliada" ||
                                          st === "aguardando correção";
                                        const isDevolvida = st === "devolvida";
                                        const isAguardandoValidacao = st === "aguardando validação" || st === "aguardando validacao";

                                        // Determina se fica à esquerda ou direita no desktop
                                        const isLeft = index % 2 === 0;

                                        return (
                                          <div
                                            key={ativ.id}
                                            className={`relative flex flex-col md:flex-row md:items-center w-full ${
                                              isLeft ? "md:justify-start" : "md:justify-end"
                                            }`}
                                          >
                                            {/* Nó da linha do tempo com animação de pulso */}
                                            <div
                                              className={`absolute left-8 md:left-1/2 w-12 h-12 rounded-[1.25rem] flex items-center justify-center text-base font-black bg-white dark:bg-slate-900 border-2 z-20 transform -translate-x-1/2 shadow-lg transition-transform duration-300 hover:scale-110 ${
                                                isConcluida
                                                  ? "border-emerald-500 text-emerald-405 shadow-emerald-500/10"
                                                  : isAguardandoValidacao
                                                    ? "border-amber-500 text-amber-400 shadow-amber-500/10 animate-pulse"
                                                    : isDevolvida
                                                      ? "border-red-500 text-red-400 shadow-red-500/10 animate-pulse"
                                                      : !!ativ.resolucaoTyping
                                                        ? "border-indigo-400 text-indigo-400 shadow-indigo-400/10"
                                                        : ativ.tipo === "Quiz"
                                                          ? "border-amber-400 text-amber-400 shadow-amber-400/10"
                                                          : ativ.tipo === "Material"
                                                            ? "border-emerald-400 text-emerald-400 shadow-emerald-400/10"
                                                            : "border-brand-primary text-brand-primary shadow-brand-primary/10"
                                              }`}
                                            >
                                              {isConcluida ? "✓" : isAguardandoValidacao ? "⏳" : isDevolvida ? "!" : !!ativ.resolucaoTyping ? "⌨️" : ativ.tipo === "Quiz" ? "🎯" : ativ.tipo === "Material" ? "📚" : "🚀"}
                                            </div>

                                            {/* Card da atividade */}
                                            <div
                                              className={`ml-16 md:ml-0 w-[calc(100%-5rem)] md:w-[calc(50%-3rem)] bg-white dark:bg-slate-950/60 backdrop-blur-md rounded-3xl border border-slate-200/80 dark:border-white/5 shadow-md transition-all hover:shadow-xl hover:-translate-y-0.5 ${
                                                isConcluida
                                                  ? "border-emerald-500/20"
                                                  : isAguardandoValidacao
                                                    ? "border-amber-500/30"
                                                    : isDevolvida
                                                      ? "border-red-500/30"
                                                      : !!ativ.resolucaoTyping
                                                        ? "border-indigo-500/10 hover:border-indigo-500/30"
                                                        : ativ.tipo === "Quiz"
                                                          ? "border-amber-500/10 hover:border-amber-500/30"
                                                          : ativ.tipo === "Material"
                                                            ? "border-emerald-500/10 hover:border-emerald-500/30"
                                                            : "border-brand-primary/10 hover:border-brand-primary/30"
                                              }`}
                                            >
                                              <div className="p-5">
                                                <div className="flex justify-between items-start mb-3">
                                                  <span
                                                    className={`text-[9px] font-black uppercase px-2.5 py-1 rounded-md border tracking-wider shadow-sm ${
                                                      !!ativ.resolucaoTyping
                                                        ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20"
                                                        : ativ.tipo === "Quiz"
                                                          ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                                          : ativ.tipo === "Material"
                                                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                                            : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                                                    }`}
                                                  >
                                                    {!!ativ.resolucaoTyping ? "Digitação" : ativ.tipo}
                                                  </span>
                                                  <span className="text-[9px] bg-slate-100 dark:bg-slate-900/50 text-slate-500 font-bold px-2 py-0.5 rounded border border-slate-200 dark:border-white/5 font-mono">
                                                    ID: {ativ.id.replace("ATIV-", "")}
                                                  </span>
                                                </div>

                                                <h4 className="font-bold text-slate-800 dark:text-white text-base mb-4 leading-tight line-clamp-2">
                                                  {ativ.titulo}
                                                </h4>

                                                <div className="pt-3 flex items-center justify-between border-t border-slate-100 dark:border-white/5">
                                                  {isConcluida ? (
                                                    <span className="text-emerald-400 font-bold text-xs flex items-center gap-1">
                                                      <span>✅</span> Concluída
                                                    </span>
                                                  ) : isAguardandoValidacao ? (
                                                    <span className="text-amber-400 font-bold text-xs flex items-center gap-1 animate-pulse">
                                                      <span>⏳</span> Em Validação
                                                    </span>
                                                  ) : isDevolvida ? (
                                                    <span className="text-red-400 font-bold text-xs flex items-center gap-1">
                                                      <span>⚠️</span> Devolvida
                                                    </span>
                                                  ) : (
                                                    <span className="text-slate-400 font-bold text-xs flex items-center gap-1">
                                                      <span>⏳</span> Pendente
                                                    </span>
                                                  )}
                                                  <span className="text-[10px] text-slate-700 dark:text-slate-300 font-black">
                                                    ⭐ {isAguardandoValidacao ? "Pendente" : `${ativ.xpGanho || ativ.xp} XP`}
                                                  </span>
                                                </div>

                                                <button
                                                  onClick={() =>
                                                    abrirMissaoEspecial(
                                                      ativ,
                                                      trilhasDeEstudo[
                                                        cursoSelecionado
                                                      ].status,
                                                    )
                                                  }
                                                  className={`cursor-pointer w-full mt-4 text-xs font-black py-3 px-4 rounded-xl transition-all active:scale-95 shadow-sm flex items-center justify-center gap-1.5 ${
                                                    isConcluida
                                                      ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/50"
                                                      : isAguardandoValidacao
                                                        ? "bg-amber-100 hover:bg-amber-200 text-amber-900 dark:bg-amber-600/20 dark:text-amber-300 dark:hover:bg-amber-600/30 border border-amber-300 dark:border-amber-500/30"
                                                        : isDevolvida
                                                          ? "bg-red-500 hover:bg-red-600 shadow-red-500/20"
                                                          : "bg-pft-orange hover:bg-orange-600 text-white shadow-md shadow-orange-500/20"
                                                  }`}
                                                >
                                                  {isConcluida
                                                    ? "✓ Ver Detalhes"
                                                    : isAguardandoValidacao
                                                      ? "⏳ Em Validação"
                                                      : isDevolvida
                                                        ? "Refazer Missão 🔄"
                                                        : "Abrir Atividade"}
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MODAL DE CERTIFICADOS OFICIAIS DO PFT */}
      <CertificadosModal
        isOpen={modalCertificadosAberto}
        onClose={() => {
          setModalCertificadosAberto(false);
          setCertificadoFocadoId(null);
        }}
        certificados={certificados}
        nomeAluno={aluno ? aluno.nome : "Estudante"}
        certificadoInicialId={certificadoFocadoId}
      />

      {/* OUTROS MODAIS DA PÁGINA */}
      {perfilAberto && (
        <PerfilModal
          dadosPerfil={dadosPerfil}
          ofensivaDias={ofensivaDias}
          carregando={carregandoPerfil}
          salvando={salvandoPerfil}
          onClose={() => setPerfilAberto(false)}
          setDadosPerfil={setDadosPerfil}
          onSalvar={salvarPerfil}
          avatarAtual={avatarSistema}
          totalCurtidas={curtidasSistema}
          onSalvarAvatar={salvarNovoAvatar}
          certificados={certificados}
          onVisualizarCertificado={abrirCertificadoNoPortal}
          dadosBadges={{
            atividades: atividades,
            xpTotal: xpTotalSistema,
            xpDoado: estatisticas.xpDoado,
            xpRecebido: estatisticas.xpRecebido,
            totalCheckins: estatisticas.totalCheckins,
            whatsappConfirmado: zapConfirmado,
            aniversarioResgatado: aniversarioJaResgatado,
            totalCurtidas: curtidasSistema,
            statusTrilha: statusTrilhaAtual || aluno.statusTrilha,
            certificadosCount: certificados.length,
            historicoAnosCount,
            badgesPermanentesSalvas,
          }}
        />
      )}

      {modalSenhaAberto && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in">
          <OTPCheckIn
            onCancel={() => {
              setModalSenhaAberto(false);
            }}
            onComplete={async (otp) => {
              if (!aluno) return false;
              
              try {
                const minLoadingTime = new Promise(resolve => setTimeout(resolve, 2500));
                
                // Dispara a requisição da API e o delay em paralelo. 
                // Isso segura o "toast" até a animação de "LOADING" terminar.
                const [data] = await Promise.all([
                  apiAluno.fazerCheckin(aluno.matricula, otp),
                  minLoadingTime
                ]);
                const dataHoje = new Date().toLocaleDateString("pt-BR");

                if (data.status === "sucesso") {
                  confetti({
                    particleCount: 100,
                    spread: 60,
                    origin: { y: 0.7 },
                    zIndex: 99999,
                    colors: ["#10b981", "#34d399", "#ffffff"],
                  });
                  toast(data.mensagem, "success", "Presença Garantida!");
                  localStorage.setItem(`checkin_${aluno.matricula}`, dataHoje);
                  setCheckinRealizado(true);
                  
                  if (data.perfilAtualizado) {
                    setXpTotalSistema(data.perfilAtualizado.xpTotal);
                    setNivelSistema(data.perfilAtualizado.nivel);
                    setSaldoCarteira(data.perfilAtualizado.saldoCarteira);
                    if (data.perfilAtualizado.progressoNivel) {
                      setProgressoNivel(data.perfilAtualizado.progressoNivel);
                    }
                  }
                  return true;
                } else {
                  toast(data.mensagem, "warning", "Não foi possível");
                  if (data.mensagem.includes("já garantiu")) {
                    localStorage.setItem(`checkin_${aluno.matricula}`, dataHoje);
                    setCheckinRealizado(true);
                    return true;
                  }
                  return false;
                }
              } catch (err: unknown) {
                console.error("Falha ao registrar presença:", (err as Error).message);
                toast("Erro ao tentar registar a presença.", "error", "Falha de Conexão");
                return false;
              }
            }}
          />
        </div>
      )}

      <AnimatePresence>
        {modalCalendarioAberto && (
          <CalendarioOficial
            isOpen={modalCalendarioAberto}
            onClose={() => setModalCalendarioAberto(false)}
            atividades={atividades}
            diasAulas={dadosFrequencia?.historico?.map(h => h.data) || []}
            turmaNome={aluno?.turma || "Minha Turma"}
            diaFechamentoSemanal={diaFechamentoSemanal}
          />
        )}

        {modalFrequenciaAberto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalFrequenciaAberto(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-md"
            />

            {/* Modal Body */}
            <motion.div
              initial={{ scale: 0.93, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.93, opacity: 0, y: 15 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="glass-panel-heavy bg-white/90 dark:bg-slate-900/90 rounded-[2rem] shadow-[0_0_50px_rgba(99,102,241,0.15)] border border-slate-200/80 dark:border-white/5 w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col relative z-10"
            >
              {/* Glow decorativo de fundo */}
              <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 dark:bg-indigo-500/5 rounded-full blur-[100px] -mr-32 -mt-32 pointer-events-none" />

              {/* Cabeçalho do modal */}
              <div className="bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 dark:from-indigo-700 dark:to-purple-800 p-5.5 flex justify-between items-center text-white shrink-0 relative">
                <div className="absolute inset-0 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="relative z-10">
                  <h2 className="font-display font-black text-lg md:text-xl flex items-center gap-2 tracking-tight">
                    <span className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center text-sm shadow-inner">
                      📊
                    </span>{" "}
                    Meu Desempenho e Frequência
                  </h2>
                  <p className="text-indigo-100 text-xs mt-1 font-semibold tracking-wide uppercase opacity-90">
                    Resumo de presença escolar
                  </p>
                </div>
                <button
                  onClick={() => setModalFrequenciaAberto(false)}
                  className="cursor-pointer w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white text-2xl transition-colors duration-200"
                >
                  &times;
                </button>
              </div>

              {/* Conteúdo rolável */}
              <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar flex-1 bg-white/40 dark:bg-transparent">
                {carregandoFrequencia ? (
                  <TableSkeleton rows={5} />
                ) : dadosFrequencia ? (
                  <div className="space-y-6 animate-in slide-in-from-bottom-4">
                    {/* Bento Grid de Estatísticas */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                      <div className="bg-slate-50/50 dark:bg-slate-950/20 p-4.5 rounded-2xl border border-slate-200/50 dark:border-slate-800 text-center transition-colors">
                        <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                          Aulas Totais
                        </p>
                        <p className="text-2xl font-black text-slate-700 dark:text-slate-200 font-mono">
                          {dadosFrequencia.totalAulas}
                        </p>
                      </div>
                      <div className="bg-slate-50/50 dark:bg-slate-950/20 p-4.5 rounded-2xl border border-slate-200/50 dark:border-slate-800 text-center transition-colors">
                        <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                          Presenças
                        </p>
                        <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                          {dadosFrequencia.totalPresencas}
                        </p>
                      </div>
                      <div className="bg-slate-50/50 dark:bg-slate-950/20 p-4.5 rounded-2xl border border-slate-200/50 dark:border-slate-800 text-center transition-colors">
                        <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                          Faltas
                        </p>
                        <p className="text-2xl font-black text-rose-500 dark:text-rose-400 font-mono">
                          {dadosFrequencia.totalFaltas}
                        </p>
                      </div>
                      <div className="bg-slate-50/50 dark:bg-slate-950/20 p-4.5 rounded-2xl border border-slate-200/50 dark:border-slate-800 text-center transition-colors">
                        <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                          Sua Taxa
                        </p>
                        <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 font-mono">
                          {dadosFrequencia.taxa}%
                        </p>
                      </div>
                    </div>

                    {/* Mensagem de Feedback */}
                    <div
                      className={`p-4.5 rounded-2xl font-semibold shadow-inner text-sm leading-relaxed border ${
                        dadosFrequencia.taxa >= 90
                          ? "bg-emerald-50/50 dark:bg-emerald-950/15 text-emerald-800 dark:text-emerald-300 border-emerald-200/50 dark:border-emerald-900/30"
                          : dadosFrequencia.taxa >= 75
                            ? "bg-blue-50/50 dark:bg-blue-950/15 text-blue-800 dark:text-blue-300 border-blue-200/50 dark:border-blue-900/30"
                            : dadosFrequencia.taxa >= 60
                              ? "bg-amber-50/50 dark:bg-amber-950/15 text-amber-800 dark:text-amber-300 border-amber-200/50 dark:border-amber-900/30"
                              : "bg-red-50/50 dark:bg-red-950/15 text-red-800 dark:text-red-300 border-red-200/50 dark:border-red-900/30 font-bold"
                      }`}
                    >
                      {dadosFrequencia.mensagem}
                    </div>

                    {/* Histórico de aulas */}
                    <div>
                      <h3 className="font-display font-black text-slate-800 dark:text-slate-200 mb-4 border-b border-slate-200/80 dark:border-slate-800 pb-2">
                        Histórico Resumido de Aulas
                      </h3>
                      {dadosFrequencia.historico.length === 0 ? (
                        <p className="text-sm text-slate-400 dark:text-slate-500 italic text-center py-6 bg-slate-50/30 dark:bg-slate-950/10 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                          Ainda não há registros de presença para a sua turma.
                        </p>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                          {dadosFrequencia.historico.map(
                            (reg: FrequenciaHistorico, idx: number) => (
                              <div
                                key={idx}
                                className="bg-slate-50/50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 p-2.5 px-3.5 rounded-xl flex justify-between items-center shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-300"
                              >
                                <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 font-mono">
                                  {reg.data.slice(0, 5)}
                                </span>
                                {(reg.status === "presente" || String(reg.status) === "P") && (
                                  <span
                                    className="bg-emerald-100/90 dark:bg-emerald-950/45 text-emerald-600 dark:text-emerald-400 text-[10px] font-black px-2 py-0.5 rounded-lg border border-emerald-200/40 dark:border-emerald-900/20"
                                    title="Presente"
                                  >
                                    P
                                  </span>
                                )}
                                {(reg.status === "justificada" || String(reg.status) === "J") && (
                                  <span
                                    className="bg-amber-100/90 dark:bg-amber-950/45 text-amber-600 dark:text-amber-400 text-[10px] font-black px-2 py-0.5 rounded-lg border border-amber-200/40 dark:border-amber-900/20"
                                    title="Falta Justificada"
                                  >
                                    J
                                  </span>
                                )}
                                {(reg.status === "falta" || String(reg.status) === "F") && (
                                  <span
                                    className="bg-red-100/90 dark:bg-red-955/45 text-red-600 dark:text-red-400 text-[10px] font-black px-2 py-0.5 rounded-lg border border-red-200/40 dark:border-red-900/20"
                                    title="Falta"
                                  >
                                    F
                                  </span>
                                )}
                              </div>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-center text-red-500 dark:text-red-400 py-12 font-black text-sm uppercase tracking-wider">
                    Erro ao carregar os dados de frequência.
                  </p>
                )}
              </div>

              {/* Rodapé fixo do Modal */}
              <div className="p-6 md:p-8 pt-0 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/30 dark:bg-transparent">
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setModalFrequenciaAberto(false)}
                  className="cursor-pointer w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-3.5 rounded-2xl font-black text-sm uppercase tracking-wider hover:opacity-90 transition-all select-none shadow-md"
                >
                  Fechar Histórico
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL DE PRESENTE DE ANIVERSÁRIO */}
      {modalPresenteAberto && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-100 p-4 animate-in fade-in zoom-in duration-300">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col text-center border-4 border-amber-400 dark:border-amber-600 relative transition-colors duration-300">
            <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-amber-200/50 dark:from-amber-900/30 to-transparent"></div>
            <div className="p-8 relative z-10">
              <div className="text-7xl animate-bounce mb-4 drop-shadow-md">
                🎁
              </div>
              <h2 className="font-black text-2xl text-amber-600 dark:text-amber-500 mb-2 uppercase">
                Feliz Aniversário!
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 font-medium mb-6">
                Parabéns, <strong>{aluno?.nome.split(" ")[0]}</strong>! Hoje é o
                seu dia especial. Como presente do Tutor, você ganhou{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  100 XP
                </strong>{" "}
                para turbinar o seu nível!
              </p>
              <button
                onClick={resgatarPresente}
                disabled={resgatandoPresente}
                className="cursor-pointer w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black py-4 rounded-xl shadow-lg transition-transform hover:-translate-y-1 active:translate-y-0 disabled:opacity-50"
              >
                {resgatandoPresente
                  ? "Abrindo Presente..."
                  : "RESGATAR MEU PRESENTE"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
