export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import {
  getAlunosAtivosSnapshot,
  invalidateRegrasNotificacoesCache,
  loadRegrasNotificacoes,
} from "@/src/lib/cache";
import { emitirNotificacaoTurma } from "@/src/lib/notificacoesEngine";
import type { PushSubscriptionRecord, RegrasNotificacoesConfig } from "@/src/types";

interface TutorNotifPostBody {
  action?: "salvar_regras" | "disparar_aviso";
  regras?: Partial<RegrasNotificacoesConfig>;
  turmaAlvo?: string;
  titulo?: string;
  mensagem?: string;
}

export async function GET() {
  try {
    const [regras, alunosAtivos, pushSnap] = await Promise.all([
      loadRegrasNotificacoes(dbAdmin),
      getAlunosAtivosSnapshot(dbAdmin),
      dbAdmin.collection("push_subscriptions").get(),
    ]);

    let alunosComPush = 0;
    let totalDispositivos = 0;

    pushSnap.forEach((doc) => {
      const d = doc.data() as Record<string, unknown>;
      const subs = Array.isArray(d.pushSubscriptions)
        ? (d.pushSubscriptions as PushSubscriptionRecord[])
        : [];
      if (subs.length > 0) {
        alunosComPush++;
        totalDispositivos += subs.length;
      }
    });

    return NextResponse.json({
      status: "sucesso",
      regras,
      estatisticas: {
        totalAlunosAtivos: (alunosAtivos || []).length,
        alunosComPush,
        totalDispositivos,
        vapidConfigurado: Boolean(
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
        ),
      },
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as TutorNotifPostBody;

    if (body.action === "disparar_aviso") {
      const titulo = String(body.titulo || "Aviso do Tutor").trim();
      const mensagem = String(body.mensagem || "").trim();
      const turmaAlvo = String(body.turmaAlvo || "TODAS").trim();

      if (!mensagem) {
        return NextResponse.json(
          { status: "erro", mensagem: "A mensagem do aviso é obrigatória." },
          { status: 400 }
        );
      }

      const res = await emitirNotificacaoTurma({
        turmaAlvo,
        categoria: "sistema",
        titulo,
        mensagem,
        tipo: "AVISO_TUTOR",
        linkAcao: "/portal",
        ignorarRegras: true,
      });

      return NextResponse.json({
        status: "sucesso",
        mensagem: `Aviso publicado no portal e enviado via Push para ${res.alunosNotificadosPush} aluno(s).`,
        alunosNotificadosPush: res.alunosNotificadosPush,
      });
    }

    const regrasAtual = await loadRegrasNotificacoes(dbAdmin);
    const r = body.regras || {};
    const novasRegras: RegrasNotificacoesConfig = {
      ativo: typeof r.ativo === "boolean" ? r.ativo : regrasAtual.ativo,
      notificarXpBadges:
        typeof r.notificarXpBadges === "boolean"
          ? r.notificarXpBadges
          : regrasAtual.notificarXpBadges,
      notificarCorrecoes:
        typeof r.notificarCorrecoes === "boolean"
          ? r.notificarCorrecoes
          : regrasAtual.notificarCorrecoes,
      notificarNovasAtividades:
        typeof r.notificarNovasAtividades === "boolean"
          ? r.notificarNovasAtividades
          : regrasAtual.notificarNovasAtividades,
      modoIncentivo:
        typeof r.modoIncentivo === "boolean"
          ? r.modoIncentivo
          : regrasAtual.modoIncentivo ?? true,
      cobrancaAutomatica: {
        ativo:
          typeof r.cobrancaAutomatica?.ativo === "boolean"
            ? r.cobrancaAutomatica.ativo
            : regrasAtual.cobrancaAutomatica.ativo,
        diasSemana: Array.isArray(r.cobrancaAutomatica?.diasSemana)
          ? r.cobrancaAutomatica.diasSemana.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6)
          : regrasAtual.cobrancaAutomatica.diasSemana,
        horaDisparo:
          typeof r.cobrancaAutomatica?.horaDisparo === "string"
            ? r.cobrancaAutomatica.horaDisparo
            : regrasAtual.cobrancaAutomatica.horaDisparo,
      },
    };

    await dbAdmin
      .collection("configuracoes")
      .doc("REGRAS_NOTIFICACOES")
      .set(novasRegras, { merge: true });
    invalidateRegrasNotificacoesCache();

    return NextResponse.json({
      status: "sucesso",
      regras: novasRegras,
      mensagem: "Regras de notificações atualizadas com sucesso.",
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}
