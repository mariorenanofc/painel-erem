export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import { invalidateAdminAlunosCache, invalidatePortalCache } from "@/src/lib/cache";
import type { PushSubscriptionRecord } from "@/src/types";

const MAX_DEVICES_POR_ALUNO = 5;

interface PushBody {
  matricula?: string;
  subscription?: {
    endpoint?: string;
    expirationTime?: number | null;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
  };
  endpoint?: string;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const matricula = String(searchParams.get("matricula") || "").trim();
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";

    if (!matricula) {
      return NextResponse.json({
        status: "sucesso",
        vapidDisponivel: Boolean(publicKey),
        publicKey,
        dispositivosAtivos: 0,
      });
    }

    const alunoSnap = await dbAdmin.collection("alunos").doc(matricula).get();
    const data = alunoSnap.exists ? (alunoSnap.data() as Record<string, unknown>) : {};
    const subs = Array.isArray(data.pushSubscriptions)
      ? (data.pushSubscriptions as PushSubscriptionRecord[])
      : [];

    return NextResponse.json({
      status: "sucesso",
      vapidDisponivel: Boolean(publicKey),
      publicKey,
      dispositivosAtivos: subs.length,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PushBody;
    const matricula = String(body.matricula || "").trim();
    const sub = body.subscription;

    if (!matricula || !sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return NextResponse.json(
        { status: "erro", mensagem: "Matrícula ou inscrição Push inválida." },
        { status: 400 }
      );
    }

    const alunoRef = dbAdmin.collection("alunos").doc(matricula);
    const alunoSnap = await alunoRef.get();
    if (!alunoSnap.exists) {
      return NextResponse.json(
        { status: "erro", mensagem: "Aluno não encontrado." },
        { status: 404 }
      );
    }

    const data = alunoSnap.data() as Record<string, unknown>;
    const atuais = Array.isArray(data.pushSubscriptions)
      ? (data.pushSubscriptions as PushSubscriptionRecord[])
      : [];

    const novoRegistro: PushSubscriptionRecord = {
      endpoint: sub.endpoint,
      expirationTime: sub.expirationTime ?? null,
      keys: {
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
      userAgent: req.headers.get("user-agent")?.slice(0, 120) || "",
      atualizadoEm: Date.now(),
    };

    const filtradas = atuais.filter((s) => s.endpoint !== novoRegistro.endpoint);
    const atualizadas = [novoRegistro, ...filtradas].slice(0, MAX_DEVICES_POR_ALUNO);
    const turmaAluno = String(data.turmaTrilha || data.turma || "");

    await Promise.all([
      alunoRef.update({ pushSubscriptions: atualizadas }),
      dbAdmin.collection("push_subscriptions").doc(matricula).set({
        matricula,
        turma: turmaAluno,
        pushSubscriptions: atualizadas,
        atualizadoEm: Date.now(),
      }),
    ]);
    invalidateAdminAlunosCache();
    invalidatePortalCache(matricula);

    return NextResponse.json({
      status: "sucesso",
      dispositivosAtivos: atualizadas.length,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const body = (await req.json()) as PushBody;
    const matricula = String(body.matricula || "").trim();
    const endpoint = String(body.endpoint || body.subscription?.endpoint || "").trim();

    if (!matricula || !endpoint) {
      return NextResponse.json(
        { status: "erro", mensagem: "Matrícula e endpoint são obrigatórios." },
        { status: 400 }
      );
    }

    const alunoRef = dbAdmin.collection("alunos").doc(matricula);
    const alunoSnap = await alunoRef.get();
    if (!alunoSnap.exists) {
      return NextResponse.json({ status: "sucesso", dispositivosAtivos: 0 });
    }

    const data = alunoSnap.data() as Record<string, unknown>;
    const atuais = Array.isArray(data.pushSubscriptions)
      ? (data.pushSubscriptions as PushSubscriptionRecord[])
      : [];

    const restantes = atuais.filter((s) => s.endpoint !== endpoint);
    const turmaAluno = String(data.turmaTrilha || data.turma || "");

    if (restantes.length === 0) {
      await Promise.all([
        alunoRef.update({ pushSubscriptions: [] }),
        dbAdmin.collection("push_subscriptions").doc(matricula).delete().catch(() => {}),
      ]);
    } else {
      await Promise.all([
        alunoRef.update({ pushSubscriptions: restantes }),
        dbAdmin.collection("push_subscriptions").doc(matricula).set({
          matricula,
          turma: turmaAluno,
          pushSubscriptions: restantes,
          atualizadoEm: Date.now(),
        }),
      ]);
    }
    invalidateAdminAlunosCache();
    invalidatePortalCache(matricula);

    return NextResponse.json({
      status: "sucesso",
      dispositivosAtivos: restantes.length,
    });
  } catch (err: unknown) {
    const e = err instanceof Error ? err : new Error(String(err));
    return NextResponse.json({ status: "erro", mensagem: e.message }, { status: 500 });
  }
}
