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
import type { HallStatsTemporada } from "@/src/types";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ano = Number(searchParams.get("ano")) || new Date().getFullYear();

    const cached = getCachedHallStats(ano);
    if (cached) {
      return NextResponse.json({ status: "sucesso", stats: cached, fromCache: true });
    }

    const doc = await dbAdmin.collection("cache").doc(`hall_stats_${ano}`).get();
    if (doc.exists) {
      const data = doc.data() as HallStatsTemporada;
      setCachedHallStats(ano, data);
      return NextResponse.json({ status: "sucesso", stats: data, fromCache: true });
    }

    const stats = await gerarHallStatsTemporada(ano);
    return NextResponse.json({ status: "sucesso", stats, fromCache: false });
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
