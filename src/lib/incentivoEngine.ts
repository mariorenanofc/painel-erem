import { dbAdmin } from "./firebaseAdmin";
import { getAlunosAtivosSnapshot, loadRegrasNotificacoes } from "./cache";
import { getDataBrasilia, getRankingKeys } from "./dateUtils";
import { calcularGamificacao } from "./gamificacao";
import { emitirNotificacaoAluno } from "./notificacoesEngine";

const MARCOS_OFENSIVA = new Set([3, 5, 7, 10, 15, 20, 30]);

function extrairTurmaBase(turmaRaw: string): string {
  const t = turmaRaw.toLowerCase();
  if (t.includes("1º") || t.includes("1 ano") || t.includes("turma 1")) return "1";
  if (t.includes("2º") || t.includes("2 ano") || t.includes("turma 2")) return "2";
  return "";
}

export async function verificarIncentivoPosXp(params: {
  matricula: string;
  xpGanho: number;
  xpNovoTotal?: number;
  xpAnteriorTotal?: number;
}): Promise<void> {
  try {
    if (params.xpGanho <= 0) return;

    const regras = await loadRegrasNotificacoes(dbAdmin);
    if (!regras.ativo || regras.modoIncentivo === false) return;

    const br = getDataBrasilia(new Date());
    const dataHoje = `${br.ano}-${String(br.mes).padStart(2, "0")}-${String(br.dia).padStart(2, "0")}`;

    // 1. Verificar Subida de Patente ou Efeito "Quase Lá!" (Goal-Gradient)
    if (
      typeof params.xpNovoTotal === "number" &&
      typeof params.xpAnteriorTotal === "number"
    ) {
      const antes = calcularGamificacao(params.xpAnteriorTotal, 0);
      const depois = calcularGamificacao(params.xpNovoTotal, 0);

      if (depois.nivel !== antes.nivel) {
        await emitirNotificacaoAluno({
          matricula: params.matricula,
          categoria: "incentivo",
          tituloPush: `🏅 Nova Patente: ${depois.nivel}!`,
          mensagem: `Parabéns! Você evoluiu de ${antes.nivel} para ${depois.nivel}!`,
          tipo: "PATENTE",
          idUnico: `patente_${depois.nivel.replace(/\s+/g, "_")}_${params.matricula}`,
          linkAcao: "/portal",
        });
      } else if (
        !depois.progressoNivel.isMaximo &&
        depois.progressoNivel.faltam > 0 &&
        depois.progressoNivel.faltam <= 50
      ) {
        await emitirNotificacaoAluno({
          matricula: params.matricula,
          categoria: "incentivo",
          tituloPush: "🎯 Quase na Próxima Patente!",
          mensagem: `Faltam apenas ${depois.progressoNivel.faltam} XP para você desbloquear ${depois.progressoNivel.nomeProximo}!`,
          tipo: "META_PATENTE",
          idUnico: `quase_patente_${depois.progressoNivel.nomeProximo.replace(/\s+/g, "_")}_${dataHoje}_${params.matricula}`,
          linkAcao: "/portal",
        });
      }
    }

    // 2. Verificar Ultrapassagem no Ranking Semanal (Ação ↔ Reação)
    const { semanaKey } = getRankingKeys(new Date());
    const [rankDoc, alunosAtivos] = await Promise.all([
      dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`).get(),
      getAlunosAtivosSnapshot(dbAdmin),
    ]);

    if (!rankDoc.exists || !alunosAtivos) return;

    const alunosMap = (rankDoc.data()?.alunos || {}) as Record<
      string,
      { xpNormal?: number; xpAtrasado?: number }
    >;

    const infoMap = new Map<string, { nome: string; turmaBase: string }>();
    alunosAtivos.forEach((a) => {
      const mat = String(a.matricula || a.id || "").trim();
      if (!mat) return;
      infoMap.set(mat, {
        nome: String(a.nome || "Dev").split(" ")[0],
        turmaBase: extrairTurmaBase(String(a.turmaTrilha || a.turma || "")),
      });
    });

    const meuInfo = infoMap.get(params.matricula);
    if (!meuInfo || !meuInfo.turmaBase) return;

    const meuEntry = alunosMap[params.matricula];
    if (!meuEntry) return;

    const meuXpDepois = (Number(meuEntry.xpNormal) || 0) + (Number(meuEntry.xpAtrasado) || 0);
    const meuXpAntes = Math.max(0, meuXpDepois - params.xpGanho);

    // Monta ranking da mesma turma antes e depois
    const listaTurma = Object.entries(alunosMap)
      .filter(([mat]) => infoMap.get(mat)?.turmaBase === meuInfo.turmaBase)
      .map(([mat, d]) => ({
        mat,
        xp: (Number(d.xpNormal) || 0) + (Number(d.xpAtrasado) || 0),
      }));

    const ordenaDesc = (a: { xp: number }, b: { xp: number }) => b.xp - a.xp;

    const listaDepois = [...listaTurma].sort(ordenaDesc);
    const listaAntes = listaTurma
      .map((item) => (item.mat === params.matricula ? { ...item, xp: meuXpAntes } : item))
      .sort(ordenaDesc);

    const posDepois = listaDepois.findIndex((i) => i.mat === params.matricula) + 1;
    const posAntes = listaAntes.findIndex((i) => i.mat === params.matricula) + 1;

    if (posDepois > 0 && posAntes > 0 && posDepois < posAntes) {
      // Notifica quem subiu (apenas para Top 15 para não poluir posições baixas)
      if (posDepois <= 15) {
        await emitirNotificacaoAluno({
          matricula: params.matricula,
          categoria: "incentivo",
          tituloPush: `🚀 Subiu para #${posDepois} no Ranking!`,
          mensagem: `Você ganhou +${params.xpGanho} XP e subiu da ${posAntes}ª para a ${posDepois}ª posição no Ranking Semanal!`,
          tipo: "RANKING_SUBIDA",
          idUnico: `subiu_rank_${semanaKey}_p${posDepois}_${dataHoje}_${params.matricula}`,
          linkAcao: "/portal",
        });
      }

      // Encontra o colega ultrapassado imediatamente abaixo (cooldown de 1x por dia por colega)
      const ultrapassado = listaDepois[posDepois]; // índice posDepois é o (posDepois+1)º lugar
      if (ultrapassado && ultrapassado.mat !== params.matricula && ultrapassado.xp > 0) {
        await emitirNotificacaoAluno({
          matricula: ultrapassado.mat,
          categoria: "incentivo",
          tituloPush: "⚔️ Alguém te passou no Ranking!",
          mensagem: `${meuInfo.nome} acabou de te ultrapassar no Ranking Semanal! Faça uma missão para recuperar seu lugar.`,
          tipo: "RANKING_ULTRAPASSADO",
          idUnico: `ultrapassado_${dataHoje}_${ultrapassado.mat}`,
          linkAcao: "/portal",
        });
      }
    }
  } catch (err: unknown) {
    console.error("[IncentivoEngine] Erro em verificarIncentivoPosXp:", err);
  }
}

export async function verificarMarcoOfensiva(params: {
  matricula: string;
  ofensivaDias: number;
  nomeAluno?: string;
}): Promise<void> {
  try {
    if (!MARCOS_OFENSIVA.has(params.ofensivaDias)) return;

    const regras = await loadRegrasNotificacoes(dbAdmin);
    if (!regras.ativo || regras.modoIncentivo === false) return;

    const primeiroNome = String(params.nomeAluno || "Dev").split(" ")[0];
    await emitirNotificacaoAluno({
      matricula: params.matricula,
      categoria: "incentivo",
      tituloPush: `🔥 ${params.ofensivaDias} Dias de Ofensiva!`,
      mensagem: `Incrível, ${primeiroNome}! Você completou ${params.ofensivaDias} dias seguidos de constância no TrilhaTech!`,
      tipo: "OFENSIVA_MARCO",
      idUnico: `ofensiva_${params.ofensivaDias}_${params.matricula}`,
      linkAcao: "/portal",
    });
  } catch (err: unknown) {
    console.error("[IncentivoEngine] Erro em verificarMarcoOfensiva:", err);
  }
}

export async function notificarEventoDuelo(params: {
  tipo: "desafio" | "vitoria";
  matriculaAlvo: string;
  nomeOponente: string;
  dueloId: string;
  xpPremio?: number;
}): Promise<void> {
  try {
    const regras = await loadRegrasNotificacoes(dbAdmin);
    if (!regras.ativo || regras.modoIncentivo === false) return;

    const oponenteCurto = params.nomeOponente.split(" ")[0];
    if (params.tipo === "desafio") {
      await emitirNotificacaoAluno({
        matricula: params.matriculaAlvo,
        categoria: "incentivo",
        tituloPush: "⚔️ Novo Desafio de Duelo!",
        mensagem: `${oponenteCurto} te desafiou para um duelo na Arena! Aceite e defenda seu XP.`,
        tipo: "DUELO_DESAFIO",
        idUnico: `duelo_des_${params.dueloId}_${params.matriculaAlvo}`,
        linkAcao: "/portal",
      });
    } else {
      await emitirNotificacaoAluno({
        matricula: params.matriculaAlvo,
        categoria: "incentivo",
        tituloPush: "🏆 Vitória no Duelo!",
        mensagem: `Você venceu ${oponenteCurto} no duelo${params.xpPremio ? ` e garantiu +${params.xpPremio} XP` : ""}!`,
        tipo: "DUELO_VITORIA",
        xp: params.xpPremio || 0,
        idUnico: `duelo_vit_${params.dueloId}_${params.matriculaAlvo}`,
        linkAcao: "/portal",
      });
    }
  } catch (err: unknown) {
    console.error("[IncentivoEngine] Erro em notificarEventoDuelo:", err);
  }
}
