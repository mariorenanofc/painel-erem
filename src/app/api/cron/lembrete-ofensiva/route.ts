export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import {
  getAlunosAtivosSnapshot,
  loadRegrasNotificacoes,
} from "@/src/lib/cache";
import { getDataBrasilia } from "@/src/lib/dateUtils";
import { emitirNotificacaoAluno } from "@/src/lib/notificacoesEngine";
import type { PushSubscriptionRecord } from "@/src/types";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const authHeader = request.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET || process.env.TUTOR_TOKEN_SECRET;
    const cookieStore = await cookies();
    const isTutor = cookieStore.get("tutor_session")?.value === "active";

    if (!isTutor) {
      if (!cronSecret || !authHeader || authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json(
          { status: "erro", mensagem: "Não autorizado." },
          { status: 401 }
        );
      }
    }

    const forcar = searchParams.get("forcar") === "1";
    const regras = await loadRegrasNotificacoes(dbAdmin);

    if (!forcar && (!regras.ativo || regras.modoIncentivo === false)) {
      return NextResponse.json({
        status: "ignorado",
        motivo: "Modo Incentivo ou notificações desativado.",
      });
    }

    const br = getDataBrasilia(new Date());
    const dataHojeBr = `${String(br.dia).padStart(2, "0")}/${String(br.mes).padStart(2, "0")}/${br.ano}`;
    const dataChave = `${br.ano}-${String(br.mes).padStart(2, "0")}-${String(br.dia).padStart(2, "0")}`;

    // 1. Verificar quais turmas tiveram aula registrada hoje (1 leitura)
    const diasDoc = await dbAdmin.collection("metadata").doc("dias_aula_turmas").get();
    if (!diasDoc.exists) {
      return NextResponse.json({
        status: "ignorado",
        motivo: "Documento dias_aula_turmas não encontrado.",
      });
    }

    const diasMap = (diasDoc.data() || {}) as Record<string, unknown>;
    const turmasComAulaHoje = new Set<string>();

    Object.entries(diasMap).forEach(([turmaNome, datas]) => {
      if (Array.isArray(datas) && datas.some((d) => String(d).slice(0, 10) === dataHojeBr)) {
        turmasComAulaHoje.add(turmaNome.trim().toLowerCase());
      }
    });

    if (turmasComAulaHoje.size === 0) {
      return NextResponse.json({
        status: "ignorado",
        dataHojeBr,
        motivo: "Nenhuma turma teve aula registrada hoje.",
      });
    }

    // 2. Buscar quem já registrou frequência ou já enviou justificativa hoje
    const [freqSnap, justSnap, alunosSnapshot, pushSnap] = await Promise.all([
      dbAdmin.collection("frequencia").where("data", "==", dataHojeBr).get(),
      dbAdmin.collection("justificativas").where("data", "==", dataHojeBr).get(),
      getAlunosAtivosSnapshot(dbAdmin),
      dbAdmin.collection("push_subscriptions").get(),
    ]);

    const matsComPresenca = new Set<string>();
    freqSnap.forEach((doc) => {
      const mat = String(doc.data()?.matricula || "").trim();
      if (mat) matsComPresenca.add(mat);
    });

    const matsComJustificativa = new Set<string>();
    justSnap.forEach((doc) => {
      const mat = String(doc.data()?.matricula || "").trim();
      if (mat) matsComJustificativa.add(mat);
    });

    const pushSubsMap = new Map<string, PushSubscriptionRecord[]>();
    pushSnap.forEach((doc) => {
      const d = doc.data() as Record<string, unknown>;
      const subs = Array.isArray(d.pushSubscriptions)
        ? (d.pushSubscriptions as PushSubscriptionRecord[])
        : [];
      if (subs.length > 0) pushSubsMap.set(doc.id, subs);
    });

    const alunosAtivos = (alunosSnapshot || []).filter(
      (a) => String(a.statusTrilha || "").trim().toLowerCase() === "ativo"
    );

    let totalNotificados = 0;
    let totalPush = 0;

    for (const aluno of alunosAtivos) {
      const mat = String(aluno.matricula || aluno.id || "").trim();
      if (!mat) continue;

      const turmaAluno = String(aluno.turmaTrilha || aluno.turma || "").trim().toLowerCase();
      if (!turmasComAulaHoje.has(turmaAluno)) continue;

      if (matsComPresenca.has(mat) || matsComJustificativa.has(mat)) continue;

      const nomeCurto = String(aluno.nome || "Dev").split(" ")[0];
      const subs = pushSubsMap.get(mat) || [];

      const res = await emitirNotificacaoAluno({
        matricula: mat,
        categoria: "incentivo",
        tituloPush: "⚠️ Falta Hoje — Proteja sua Ofensiva!",
        mensagem: `Ei ${nomeCurto}, notamos sua ausência na aula de hoje (${dataHojeBr}). Envie sua justificativa de falta no portal para manter sua ofensiva!`,
        tipo: "OFENSIVA_JUSTIFICATIVA",
        idUnico: forcar
          ? `justificativa_manual_${Date.now()}_${mat}`
          : `justificativa_${dataChave}_${mat}`,
        linkAcao: "/portal",
        pushSubscriptions: subs,
        ignorarRegras: forcar,
      });

      if (res.ok && !res.duplicada) {
        totalNotificados++;
        totalPush += res.pushEnviados;
      }
    }

    return NextResponse.json({
      status: "sucesso",
      dataHojeBr,
      turmasComAula: Array.from(turmasComAulaHoje),
      notificados: totalNotificados,
      pushEnviados: totalPush,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    console.error("[Cron Lembrete Ofensiva] Erro:", e);
    return NextResponse.json(
      { status: "erro", mensagem: e.message },
      { status: 500 }
    );
  }
}
