export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import { abreviarNomeLGPD, mascararMatricula } from "@/src/lib/lgpdUtils";
import {
  getCachedRanking,
  setCachedRanking,
  getCachedRankingAlunosAtivos,
  setCachedRankingAlunosAtivos,
  loadRegrasCiclos,
  loadFirestoreConfiguracoes,
} from "@/src/lib/cache";
import { getRankingKeys } from "@/src/lib/dateUtils";
import { verificarEFecharCiclosPendentes } from "@/src/lib/ciclosEngine";
import { QueryDocumentSnapshot } from "firebase-admin/firestore";
import { extrairImagemUrl } from "@/src/lib/avatarUtils";

const CONTA_MESTRE = "1234567";

interface RankedAluno {
  matricula: string;
  nome: string;
  turma: string;
  nivel: string;
  avatar: string;
  xpCalculado: number;
  ultimoEnvio: number;
  xpAtrasadoAcumulado?: number;
  xp?: number;
  posicao?: number;
}

export async function GET(request: Request) {
  // Verificação Just-in-Time: se o ciclo da semana/mês venceu e ainda não foi fechado, fecha silenciosamente
  verificarEFecharCiclosPendentes(dbAdmin).catch((e) => console.warn("[Ranking] Erro na checagem just-in-time:", e));
  const { searchParams } = new URL(request.url);
  const filtroTempo = String(searchParams.get("filtroTempo") || "geral").trim();
  const anoConsulta = searchParams.get("ano") ? Number(searchParams.get("ano")) : null;
  const nocache = searchParams.get("nocache") === "true";

  // 0. Se foi solicitado explicitamente um ano encerrado, verifica snapshot congelado
  if (filtroTempo === "geral" && anoConsulta) {
    try {
      const snapDoc = await dbAdmin.collection("estatisticas").doc(`ranking_geral_${anoConsulta}`).get();
      if (snapDoc.exists) {
        const snapData = snapDoc.data() as { ranking?: RankedAluno[] };
        if (Array.isArray(snapData?.ranking)) {
          return NextResponse.json({ status: "sucesso", ranking: snapData.ranking, ano: anoConsulta, congelado: true });
        }
      }
    } catch (e) {
      console.warn("[Ranking] Erro ao ler snapshot anual:", e);
    }
  }

  const cookieStore = await cookies();
  const isTutor = cookieStore.get("tutor_session")?.value === "active";
  const isAluno = Boolean(cookieStore.get("aluno_session")?.value?.trim());
  const isEscola = isTutor || isAluno;

  const aplicarLgpdRanking = (resp: { status: string; ranking: RankedAluno[] }) => {
    if (isEscola) return resp;
    return {
      ...resp,
      ranking: resp.ranking.map((r) => ({
        ...r,
        matricula: mascararMatricula(r.matricula),
        nome: abreviarNomeLGPD(r.nome),
        avatar: "",
      })),
    };
  };

  // 1. Verificar Cache da aba solicitada
  const cachedData = nocache ? null : getCachedRanking(filtroTempo);
  if (cachedData) {
    return NextResponse.json(
      aplicarLgpdRanking(cachedData as { status: string; ranking: RankedAluno[] }),
      {
        headers: {
          "Cache-Control": "no-store, max-age=0, must-revalidate",
        },
      }
    );
  }

  try {
    // 2. Carregar Alunos ativos e veteranos (compartilhando cache de 60s entre as abas Geral, Mensal e Semanal)
    const cfgGeral = (await loadFirestoreConfiguracoes(dbAdmin)) as Record<string, unknown> | null;
    const anoAtual = Number(cfgGeral?.ANO_LETIVO_ATUAL) || new Date().getFullYear();
    let alunosAtivos = nocache ? null : getCachedRankingAlunosAtivos();
    if (!alunosAtivos) {
      const alunosSnap = await dbAdmin
        .collection("alunos")
        .where("statusTrilha", "in", ["ativo", "Ativo", "veterano", "Veterano"])
        .get();
      alunosAtivos = [];
      alunosSnap.forEach((doc: QueryDocumentSnapshot) => {
        const data = doc.data();
        const memorial = (data.memorialFormatura || {}) as {
          fotoUrl?: unknown;
          xpFinal?: unknown;
          nivelFinal?: unknown;
          anoFormacao?: unknown;
        };
        const historico = Array.isArray(data.historicoAnual)
          ? (data.historicoAnual as Array<{ ano?: number; xp?: number; nivel?: string }>)
          : [];
        const histAno = historico.find((h) => Number(h.ano) === anoAtual);

        const statusLower = String(data.statusTrilha || "").trim().toLowerCase();
        const isVeterano = statusLower === "veterano";
        const anoFormacao = Number(memorial.anoFormacao) || (histAno ? Number(histAno.ano) : anoAtual);

        const xpGeral = isVeterano
          ? Math.max(Number(data.xp) || 0, Number(memorial.xpFinal) || 0, Number(histAno?.xp) || 0)
          : Number(data.xp) || 0;

        const nivelGeral = isVeterano
          ? String(memorial.nivelFinal || histAno?.nivel || data.nivel || "Iniciante")
          : String(data.nivel || "Iniciante");

        const avatarReal =
          extrairImagemUrl(memorial.fotoUrl) ||
          extrairImagemUrl(data.fotoUrl) ||
          extrairImagemUrl(data.avatar) ||
          extrairImagemUrl(data.avatarId) ||
          String(data.avatarId || "avatar-padrao");

        alunosAtivos!.push({
          matricula: doc.id,
          nome: data.nome || `Aluno ${doc.id}`,
          turma: data.turmaTrilha || data.turma || "",
          nivel: nivelGeral,
          avatarId: avatarReal,
          xp: xpGeral,
          isVeterano,
          anoFormacao,
          temHistoricoAnoAtual: Boolean(histAno),
          lastUpdated: Number(data.lastUpdated) || 9999999999999
        });
      });
      setCachedRankingAlunosAtivos(alunosAtivos);
    }

    const alunosRankMap: Record<string, RankedAluno> = {};
    alunosAtivos.forEach((data) => {
      const mat = String(data.matricula);
      if (mat === CONTA_MESTRE) return;

      const isVeterano = Boolean(data.isVeterano);
      const anoFormacao = Number(data.anoFormacao) || anoAtual;
      const temHist = Boolean(data.temHistoricoAnoAtual);

      // No Ranking Geral do ano corrente: inclui Ativos e Veteranos formados neste ano.
      // Nos ciclos semanal/mensal: Veteranos só entram se tiverem pontuado no ciclo.
      if (isVeterano) {
        if (filtroTempo !== "geral") return;
        if (anoFormacao !== anoAtual && !temHist) return;
      }

      alunosRankMap[mat] = {
        matricula: mat,
        nome: String(data.nome || `Aluno ${mat}`),
        turma: String(data.turma || ""),
        nivel: String(data.nivel || "Iniciante"),
        avatar: String(data.avatarId || "avatar-padrao"),
        xpCalculado: filtroTempo === "geral" ? (Number(data.xp) || 0) : 0,
        ultimoEnvio: Number(data.lastUpdated) || 9999999999999
      };
    });

    const dataAtual = new Date();

    // Processar Entregas (Apenas no filtro de tempo ativo)
    if (filtroTempo !== "geral") {
      const { semanaKey, mesKey } = getRankingKeys(dataAtual);

      const targetKey = filtroTempo === "semanal" ? `ranking_semanal_${semanaKey}` : `ranking_mensal_${mesKey}`;
      const rankingRef = dbAdmin.collection("estatisticas").doc(targetKey);
      const rankingDoc = await rankingRef.get();

      if (rankingDoc.exists) {
        const rankingData = (rankingDoc.data()?.alunos as Record<string, { xpNormal?: number; xpAtrasado?: number; ultimoEnvio?: number }>) || {};
        
        for (const mat of Object.keys(alunosRankMap)) {
          if (rankingData[mat]) {
            const rData = rankingData[mat];
            const xpNormal = Number(rData.xpNormal) || 0;
            const xpAtrasado = Number(rData.xpAtrasado) || 0;
            const ultimoEnvio = Number(rData.ultimoEnvio) || alunosRankMap[mat].ultimoEnvio;

            alunosRankMap[mat].xpCalculado = xpNormal;
            alunosRankMap[mat].xpAtrasadoAcumulado = xpAtrasado;
            alunosRankMap[mat].ultimoEnvio = ultimoEnvio;
          }
        }
      }
    }

    // Ordenar e Formatar o Ranking
    let ranking = Object.values(alunosRankMap);

    // Aplicar o limite de XP de atraso (Cap) se não for o ranking geral (Respeitando configurações)
    if (filtroTempo !== "geral") {
      const regras = await loadRegrasCiclos(dbAdmin);
      const gami = regras.gamificacao;
      const tetoAtivo = gami ? gami.tetoAtrasoRankingAtivo : true;
      if (tetoAtivo) {
        const limiteAtrasoCap = filtroTempo === "semanal" ? (gami?.tetoSemanalAtraso ?? 50) : (gami?.tetoMensalAtraso ?? 150);
        ranking = ranking.map((aluno: RankedAluno) => {
          const xpAtrasado = aluno.xpAtrasadoAcumulado || 0;
          const xpAtrasadoCapped = Math.min(xpAtrasado, limiteAtrasoCap);
          aluno.xpCalculado += xpAtrasadoCapped;
          return aluno;
        });
      } else {
        ranking = ranking.map((aluno: RankedAluno) => {
          aluno.xpCalculado += aluno.xpAtrasadoAcumulado || 0;
          return aluno;
        });
      }
    }

    ranking.sort((a: RankedAluno, b: RankedAluno) => {
      if (b.xpCalculado !== a.xpCalculado) {
        return b.xpCalculado - a.xpCalculado;
      }
      return a.ultimoEnvio - b.ultimoEnvio;
    });

    ranking = ranking.map((aluno: RankedAluno, index: number) => ({
      ...aluno,
      xp: aluno.xpCalculado,
      posicao: index + 1
    }));

    const finalResponse = { status: "sucesso", ranking };

    // Salvar no Cache
    setCachedRanking(filtroTempo, finalResponse);

    return NextResponse.json(aplicarLgpdRanking(finalResponse), {
      headers: {
        "Cache-Control": "no-store, max-age=0, must-revalidate"
      }
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error("ERRO NO RANKING ROUTE:", err.message);
    return NextResponse.json({ status: "erro", mensagem: err.message }, { status: 500 });
  }
}
