export const dynamic = "force-dynamic";
export const maxDuration = 30;

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import {
  getCachedHallStats,
  invalidateHallStatsCache,
  setCachedHallStats,
} from "@/src/lib/cache";
import { gerarHallStatsTemporada } from "@/src/lib/hallStatsEngine";
import { abreviarNomeLGPD, mascararMatricula } from "@/src/lib/lgpdUtils";
import type {
  HallRankingsPorEscopo,
  HallStatsTemporada,
  HallTopItem,
} from "@/src/types";

function anonimizarTopItens(itens: HallTopItem[]): HallTopItem[] {
  return itens.map((item) => ({
    ...item,
    matricula: mascararMatricula(item.matricula),
    nome: abreviarNomeLGPD(item.nome),
    avatar: "",
  }));
}

function anonimizarEscopo(escopo: HallRankingsPorEscopo): HallRankingsPorEscopo {
  return {
    entregas: anonimizarTopItens(escopo.entregas),
    presencas: anonimizarTopItens(escopo.presencas),
    curtidas: anonimizarTopItens(escopo.curtidas),
    pixEnviado: anonimizarTopItens(escopo.pixEnviado),
    pixRecebido: anonimizarTopItens(escopo.pixRecebido),
    duelosVencidos: anonimizarTopItens(escopo.duelosVencidos),
    podiosCiclo: anonimizarTopItens(escopo.podiosCiclo),
    conquistas: anonimizarTopItens(escopo.conquistas),
    aplausos: anonimizarTopItens(escopo.aplausos),
  };
}

function sanitizarStatsLGPD(stats: HallStatsTemporada, isEscola: boolean): HallStatsTemporada {
  if (isEscola) return stats;
  return {
    ...stats,
    ganhadorRifa: stats.ganhadorRifa
      ? {
          ...stats.ganhadorRifa,
          matricula: mascararMatricula(stats.ganhadorRifa.matricula),
          nome: abreviarNomeLGPD(stats.ganhadorRifa.nome),
        }
      : null,
    rankings: {
      geral: anonimizarEscopo(stats.rankings.geral),
      turma1: anonimizarEscopo(stats.rankings.turma1),
      turma2: anonimizarEscopo(stats.rankings.turma2),
    },
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ano = Number(searchParams.get("ano")) || new Date().getFullYear();
    const cookieStore = await cookies();
    const isTutor = cookieStore.get("tutor_session")?.value === "active";
    const isAluno = Boolean(cookieStore.get("aluno_session")?.value?.trim());
    const isEscola = isTutor || isAluno;

    const cached = getCachedHallStats(ano);
    if (cached) {
      return NextResponse.json({
        status: "sucesso",
        stats: sanitizarStatsLGPD(cached, isEscola),
        fromCache: true,
      });
    }

    const doc = await dbAdmin.collection("cache").doc(`hall_stats_${ano}`).get();
    if (doc.exists) {
      const data = doc.data() as HallStatsTemporada;
      setCachedHallStats(ano, data);
      return NextResponse.json({
        status: "sucesso",
        stats: sanitizarStatsLGPD(data, isEscola),
        fromCache: true,
      });
    }

    const stats = await gerarHallStatsTemporada(ano);
    return NextResponse.json({
      status: "sucesso",
      stats: sanitizarStatsLGPD(stats, isEscola),
      fromCache: false,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    console.error("[API Hall Stats GET] Erro:", e);
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("tutor_session");
    if (!sessionCookie || sessionCookie.value !== "active") {
      return NextResponse.json({ status: "erro", mensagem: "Não autorizado." }, { status: 403 });
    }

    const body = (await request.json().catch(() => ({}))) as { ano?: number };
    const ano = Number(body.ano) || new Date().getFullYear();

    invalidateHallStatsCache();
    const stats = await gerarHallStatsTemporada(ano);

    return NextResponse.json({
      status: "sucesso",
      stats,
      mensagem: `Retrospectiva ${ano} recalculada com sucesso!`,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    console.error("[API Hall Stats POST] Erro:", e);
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}
