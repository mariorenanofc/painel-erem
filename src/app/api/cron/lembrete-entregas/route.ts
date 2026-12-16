export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import {
  getAlunosAtivosSnapshot,
  loadFirestoreCacheAtividades,
  loadRegrasNotificacoes,
} from "@/src/lib/cache";
import { getDataBrasilia } from "@/src/lib/dateUtils";
import {
  emitirNotificacaoAluno,
  turmaCorrespondeAlvo,
} from "@/src/lib/notificacoesEngine";
import type { PushSubscriptionRecord } from "@/src/types";

export const maxDuration = 60;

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

    if (!forcar && (!regras.ativo || !regras.cobrancaAutomatica.ativo)) {
      return NextResponse.json({
        status: "ignorado",
        motivo: "Cobrança automática ou motor de notificações desativado.",
      });
    }

    const agora = new Date();
    const br = getDataBrasilia(agora);
    // Calcula dia da semana em Brasília (0=Dom..6=Sáb)
    const diaSemanaBrasilia = new Date(
      `${br.ano}-${String(br.mes).padStart(2, "0")}-${String(br.dia).padStart(2, "0")}T12:00:00Z`
    ).getUTCDay();

    if (!forcar && !regras.cobrancaAutomatica.diasSemana.includes(diaSemanaBrasilia)) {
      return NextResponse.json({
        status: "ignorado",
        motivo: `Hoje (dia ${diaSemanaBrasilia}) não está configurado para cobrança.`,
      });
    }

    const dataChave = `${br.ano}-${String(br.mes).padStart(2, "0")}-${String(br.dia).padStart(2, "0")}`;

    // 1. Carregar atividades publicadas, não arquivadas e de módulos abertos/em recuperação
    const [{ atividades }, modulosSnap] = await Promise.all([
      loadFirestoreCacheAtividades(dbAdmin),
      dbAdmin.collection("controle_modulos").get(),
    ]);

    const modulosFechados = new Set<string>();
    modulosSnap.forEach((doc) => {
      const d = doc.data() as Record<string, unknown>;
      const nome = String(d.nome || d.modulo || doc.id).trim().toLowerCase();
      const st = String(d.status || d.statusMod || "Aberto").trim().toLowerCase();
      if (st === "encerrado" || st === "fechado" || st === "em breve") {
        modulosFechados.add(nome);
      }
    });

    const atividadesAtivas = atividades.filter((a) => {
      const modNome = String(a.modulo || "").trim().toLowerCase();
      return (
        String(a.statusPublicacao || "Publicada").trim() === "Publicada" &&
        a.arquivadaCiclo !== true &&
        !modulosFechados.has(modNome)
      );
    });

    if (atividadesAtivas.length === 0) {
      return NextResponse.json({
        status: "sucesso",
        notificados: 0,
        motivo: "Nenhuma atividade ativa no momento.",
      });
    }

    // 2. Carregar apenas alunos inscritos ativos via snapshot em cache
    const alunosSnapshot = (await getAlunosAtivosSnapshot(dbAdmin)) || [];
    const alunosAtivos = alunosSnapshot.filter(
      (a) => String(a.statusTrilha || "").trim().toLowerCase() === "ativo"
    );

    if (alunosAtivos.length === 0) {
      return NextResponse.json({ status: "sucesso", notificados: 0 });
    }

    // 3. Ler portal_views em lotes via getAll e subscriptions ativas em push_subscriptions
    const pvMap = new Map<string, Record<string, { status?: string }>>();
    const pushSubsMap = new Map<string, PushSubscriptionRecord[]>();

    const pushSnap = await dbAdmin.collection("push_subscriptions").get();
    pushSnap.forEach((doc) => {
      const d = doc.data() as Record<string, unknown>;
      const subs = Array.isArray(d.pushSubscriptions)
        ? (d.pushSubscriptions as PushSubscriptionRecord[])
        : [];
      if (subs.length > 0) {
        pushSubsMap.set(doc.id, subs);
      }
    });

    const refs = alunosAtivos.map((a) =>
      dbAdmin.collection("portal_views").doc(String(a.matricula || a.id))
    );

    for (let i = 0; i < refs.length; i += 100) {
      const slice = refs.slice(i, i + 100);
      const docs = await dbAdmin.getAll(...slice);
      docs.forEach((doc) => {
        if (doc.exists) {
          const d = doc.data() as Record<string, unknown>;
          const eMap = (d.entregasMap as Record<string, { status?: string }>) || {};
          pvMap.set(doc.id, eMap);
        }
      });
    }

    let totalNotificados = 0;
    let totalPush = 0;

    for (const aluno of alunosAtivos) {
      const mat = String(aluno.matricula || aluno.id || "").trim();
      if (!mat) continue;

      const turmaAluno = String(aluno.turmaTrilha || aluno.turma || "");
      const entregasMap = pvMap.get(mat) || {};

      let pendentes = 0;
      let devolvidas = 0;

      for (const ativ of atividadesAtivas) {
        if (!turmaCorrespondeAlvo(turmaAluno, String(ativ.turmaAlvo || "Todas"))) {
          continue;
        }
        const entrega = entregasMap[ativ.id];
        if (!entrega || !entrega.status) {
          pendentes++;
        } else if (String(entrega.status).trim() === "Devolvida") {
          devolvidas++;
        }
      }

      if (pendentes === 0 && devolvidas === 0) continue;

      const partes: string[] = [];
      if (devolvidas > 0) {
        partes.push(`${devolvidas} devolvida${devolvidas > 1 ? "s" : ""} aguardando ajuste`);
      }
      if (pendentes > 0) {
        partes.push(`${pendentes} missão${pendentes > 1 ? "ões" : ""} pendente${pendentes > 1 ? "s" : ""}`);
      }

      const nomeCurto = String(aluno.nome || "Dev").split(" ")[0];
      const subs = pushSubsMap.get(mat) || [];

      const res = await emitirNotificacaoAluno({
        matricula: mat,
        categoria: "cobranca",
        tituloPush: "⏰ Lembrete de Missões",
        mensagem: `Ei ${nomeCurto}, você tem ${partes.join(" e ")} no Portal TrilhaTech!`,
        tipo: "COBRANCA",
        idUnico: forcar
          ? `cobranca_manual_${Date.now()}_${mat}`
          : `cobranca_${dataChave}_${mat}`,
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
      dataChave,
      alunosVerificados: alunosAtivos.length,
      notificados: totalNotificados,
      pushEnviados: totalPush,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    console.error("[Cron Lembrete Entregas] Erro:", e);
    return NextResponse.json(
      { status: "erro", mensagem: e.message },
      { status: 500 }
    );
  }
}
