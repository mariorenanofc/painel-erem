import { setVapidDetails, sendNotification, WebPushError } from "web-push";
import { dbAdmin } from "./firebaseAdmin";
import {
  invalidateAdminAlunosCache,
  invalidateAvisosTurmaCache,
  invalidatePortalCache,
  loadRegrasNotificacoes,
} from "./cache";
import type {
  AvisoTurmaBroadcast,
  Notificacao,
  PushSubscriptionRecord,
  RegrasNotificacoesConfig,
} from "@/src/types";

export const MAX_NOTIFICACOES_PORTAL = 40;
export const MAX_AVISOS_TURMA = 15;

export type NotificacaoCategoria =
  | "xp_badge"
  | "correcao"
  | "nova_atividade"
  | "cobranca"
  | "incentivo"
  | "sistema";

let vapidConfigured = false;
const pushCooldownRam = new Map<string, { ultimoPushEm: number; dataChave: string; countHoje: number }>();
const MAX_PUSH_POR_DIA_ALUNO = 8;
const COOLDOWN_INCENTIVO_MS = 3 * 60 * 1000; // 3 minutos entre pushes de incentivo/social

function getTagAgrupada(categoria: NotificacaoCategoria, tipo: string): string {
  const t = tipo.toUpperCase();
  if (t.includes("RANKING") || t.includes("ULTRAPASS")) return "trilhatech-ranking";
  if (t.includes("OFENSIVA") || t.includes("STREAK")) return "trilhatech-ofensiva";
  if (t === "LIKE" || t === "APLAUSO" || t === "PIX" || t.includes("DUELO")) return "trilhatech-social";
  if (categoria === "nova_atividade" || categoria === "cobranca") return "trilhatech-aulas";
  if (categoria === "xp_badge" || categoria === "correcao") return "trilhatech-xp";
  return "trilhatech-geral";
}

function podeEnviarPushSemSpam(
  matricula: string,
  categoria: NotificacaoCategoria,
  ignorarCooldown: boolean
): boolean {
  if (ignorarCooldown) return true;
  const hoje = new Date().toISOString().slice(0, 10);
  const reg = pushCooldownRam.get(matricula);
  if (!reg || reg.dataChave !== hoje) return true;
  if (reg.countHoje >= MAX_PUSH_POR_DIA_ALUNO) return false;
  if (
    categoria === "incentivo" &&
    Date.now() - reg.ultimoPushEm < COOLDOWN_INCENTIVO_MS
  ) {
    return false;
  }
  return true;
}

function registrarPushEnviado(matricula: string): void {
  const hoje = new Date().toISOString().slice(0, 10);
  const reg = pushCooldownRam.get(matricula);
  if (!reg || reg.dataChave !== hoje) {
    pushCooldownRam.set(matricula, { ultimoPushEm: Date.now(), dataChave: hoje, countHoje: 1 });
  } else {
    pushCooldownRam.set(matricula, {
      ultimoPushEm: Date.now(),
      dataChave: hoje,
      countHoje: reg.countHoje + 1,
    });
  }
}

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:contato@painelerem.vercel.app";

  if (!publicKey || !privateKey) {
    return false;
  }

  setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

function categoriaHabilitada(
  regras: RegrasNotificacoesConfig,
  categoria: NotificacaoCategoria
): boolean {
  if (!regras.ativo) return false;
  switch (categoria) {
    case "xp_badge":
      return regras.notificarXpBadges;
    case "correcao":
      return regras.notificarCorrecoes;
    case "nova_atividade":
      return regras.notificarNovasAtividades;
    case "cobranca":
      return regras.cobrancaAutomatica.ativo;
    case "incentivo":
      return regras.modoIncentivo !== false;
    case "sistema":
      return true;
  }
}

export function turmaCorrespondeAlvo(turmaAluno: string, turmaAlvo: string): boolean {
  const alvo = turmaAlvo.trim().toUpperCase();
  if (!alvo || alvo === "TODAS" || alvo === "GERAL") return true;

  const alunoNorm = turmaAluno.trim().toUpperCase();
  if (!alunoNorm) return false;

  if (alvo.includes("1") && (alunoNorm.includes("1º") || alunoNorm.includes("1 ANO") || alunoNorm.includes("TURMA 1"))) {
    return true;
  }
  if (alvo.includes("2") && (alunoNorm.includes("2º") || alunoNorm.includes("2 ANO") || alunoNorm.includes("TURMA 2"))) {
    return true;
  }
  return alunoNorm.includes(alvo);
}

async function enviarPushParaDispositivos(
  matricula: string,
  subscriptions: PushSubscriptionRecord[],
  payload: { title: string; body: string; url?: string; tag?: string }
): Promise<{ enviados: number; removidos: number }> {
  if (!ensureVapidConfigured() || subscriptions.length === 0) {
    return { enviados: 0, removidos: 0 };
  }

  const endpointsExpirados: string[] = [];
  let enviados = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime ?? null,
            keys: sub.keys,
          },
          JSON.stringify({
            title: payload.title,
            body: payload.body,
            url: payload.url || "/portal",
            tag: payload.tag || "trilhatech-notif",
          })
        );
        enviados++;
      } catch (err: unknown) {
        if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) {
          endpointsExpirados.push(sub.endpoint);
        } else {
          console.error(`[WebPush] Falha ao enviar para ${matricula}:`, err);
        }
      }
    })
  );

  if (endpointsExpirados.length > 0) {
    try {
      const restantes = subscriptions.filter((s) => !endpointsExpirados.includes(s.endpoint));
      await dbAdmin.collection("alunos").doc(matricula).update({
        pushSubscriptions: restantes,
      });
      if (restantes.length === 0) {
        await dbAdmin.collection("push_subscriptions").doc(matricula).delete().catch(() => {});
      } else {
        await dbAdmin.collection("push_subscriptions").doc(matricula).set(
          { pushSubscriptions: restantes, atualizadoEm: Date.now() },
          { merge: true }
        );
      }
      invalidateAdminAlunosCache();
    } catch (pruneErr: unknown) {
      console.error(`[WebPush] Falha ao limpar subscriptions expiradas de ${matricula}:`, pruneErr);
    }
  }

  return { enviados, removidos: endpointsExpirados.length };
}

export interface EmitirNotificacaoAlunoParams {
  matricula: string;
  categoria: NotificacaoCategoria;
  tituloPush: string;
  mensagem: string;
  tipo: string;
  xp?: number;
  idUnico?: string;
  atividadeId?: string;
  linkAcao?: string;
  subtitulo?: string;
  pushSubscriptions?: PushSubscriptionRecord[];
  ignorarRegras?: boolean;
}

export async function emitirNotificacaoAluno(
  params: EmitirNotificacaoAlunoParams
): Promise<{ ok: boolean; pushEnviados: number; duplicada?: boolean }> {
  try {
    if (!params.ignorarRegras) {
      const regras = await loadRegrasNotificacoes(dbAdmin);
      if (!categoriaHabilitada(regras, params.categoria)) {
        return { ok: false, pushEnviados: 0 };
      }
    }

    const agora = Date.now();
    const notifId = params.idUnico || `notif-${agora}-${Math.random().toString(36).slice(2, 7)}`;

    const novaNotif: Notificacao = {
      id: notifId,
      mensagem: params.mensagem,
      xp: params.xp ?? 0,
      tempo: agora,
      tipo: params.tipo,
      ...(params.atividadeId ? { atividadeId: params.atividadeId } : {}),
      ...(params.linkAcao ? { linkAcao: params.linkAcao } : {}),
      ...(params.subtitulo ? { subtitulo: params.subtitulo } : {}),
    };

    const pvRef = dbAdmin.collection("portal_views").doc(params.matricula);
    let duplicada = false;

    await dbAdmin.runTransaction(async (tx) => {
      const pvSnap = await tx.get(pvRef);
      const pvData = pvSnap.exists ? (pvSnap.data() as Record<string, unknown>) : {};
      const atuais = Array.isArray(pvData.notificacoes)
        ? (pvData.notificacoes as Notificacao[])
        : [];

      if (params.idUnico && atuais.some((n) => n.id === params.idUnico)) {
        duplicada = true;
        return;
      }

      const atualizadas = [novaNotif, ...atuais].slice(0, MAX_NOTIFICACOES_PORTAL);
      tx.set(
        pvRef,
        {
          notificacoes: atualizadas,
          lastUpdated: agora,
        },
        { merge: true }
      );
    });

    if (duplicada) {
      return { ok: true, pushEnviados: 0, duplicada: true };
    }

    invalidatePortalCache(params.matricula);

    if (!podeEnviarPushSemSpam(params.matricula, params.categoria, Boolean(params.ignorarRegras))) {
      return { ok: true, pushEnviados: 0 };
    }

    let subs = params.pushSubscriptions;
    if (!subs) {
      const alunoSnap = await dbAdmin.collection("alunos").doc(params.matricula).get();
      if (alunoSnap.exists) {
        const aData = alunoSnap.data() as Record<string, unknown>;
        subs = Array.isArray(aData.pushSubscriptions)
          ? (aData.pushSubscriptions as PushSubscriptionRecord[])
          : [];
      } else {
        subs = [];
      }
    }

    const pushRes = await enviarPushParaDispositivos(params.matricula, subs, {
      title: params.tituloPush,
      body: params.mensagem,
      url: params.linkAcao || "/portal",
      tag: getTagAgrupada(params.categoria, params.tipo),
    });

    if (pushRes.enviados > 0) {
      registrarPushEnviado(params.matricula);
    }

    return { ok: true, pushEnviados: pushRes.enviados };
  } catch (err: unknown) {
    console.error(`[NotificacoesEngine] Erro ao emitir para ${params.matricula}:`, err);
    return { ok: false, pushEnviados: 0 };
  }
}

export interface EmitirNotificacaoTurmaParams {
  turmaAlvo: string;
  categoria: NotificacaoCategoria;
  titulo: string;
  mensagem: string;
  tipo: string;
  idUnico?: string;
  atividadeId?: string;
  linkAcao?: string;
  ignorarRegras?: boolean;
}

export async function emitirNotificacaoTurma(
  params: EmitirNotificacaoTurmaParams
): Promise<{ ok: boolean; alunosNotificadosPush: number }> {
  try {
    if (!params.ignorarRegras) {
      const regras = await loadRegrasNotificacoes(dbAdmin);
      if (!categoriaHabilitada(regras, params.categoria)) {
        return { ok: false, alunosNotificadosPush: 0 };
      }
    }

    const agora = Date.now();
    const avisoId = params.idUnico || `turma-${agora}-${Math.random().toString(36).slice(2, 7)}`;

    const novoAviso: AvisoTurmaBroadcast = {
      id: avisoId,
      turmaAlvo: params.turmaAlvo || "TODAS",
      titulo: params.titulo,
      mensagem: params.mensagem,
      tipo: params.tipo,
      tempo: agora,
      ...(params.atividadeId ? { atividadeId: params.atividadeId } : {}),
      ...(params.linkAcao ? { linkAcao: params.linkAcao } : {}),
    };

    const docRef = dbAdmin.collection("configuracoes").doc("AVISOS_TURMA");
    let duplicado = false;

    await dbAdmin.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const data = snap.exists ? (snap.data() as Record<string, unknown>) : {};
      const atuais = Array.isArray(data.avisos)
        ? (data.avisos as AvisoTurmaBroadcast[])
        : [];

      if (params.idUnico && atuais.some((a) => a.id === params.idUnico)) {
        duplicado = true;
        return;
      }

      const atualizados = [novoAviso, ...atuais].slice(0, MAX_AVISOS_TURMA);
      tx.set(docRef, { avisos: atualizados, lastUpdated: agora }, { merge: true });
    });

    if (duplicado) {
      return { ok: true, alunosNotificadosPush: 0 };
    }

    invalidateAvisosTurmaCache();

    // Dispara Push apenas para os alunos que habilitaram Web Push (1 leitura por opt-in)
    let totalPush = 0;

    if (ensureVapidConfigured()) {
      const pushSnap = await dbAdmin.collection("push_subscriptions").get();
      const alvos: Array<{ mat: string; subs: PushSubscriptionRecord[] }> = [];

      pushSnap.forEach((doc) => {
        const d = doc.data() as Record<string, unknown>;
        const mat = String(d.matricula || doc.id || "");
        const turma = String(d.turma || "");
        const subs = Array.isArray(d.pushSubscriptions)
          ? (d.pushSubscriptions as PushSubscriptionRecord[])
          : [];
        if (mat && subs.length > 0 && turmaCorrespondeAlvo(turma, params.turmaAlvo)) {
          alvos.push({ mat, subs });
        }
      });

      await Promise.allSettled(
        alvos.map(async ({ mat, subs }) => {
          const res = await enviarPushParaDispositivos(mat, subs, {
            title: params.titulo,
            body: params.mensagem,
            url: params.linkAcao || "/portal",
            tag: avisoId,
          });
          if (res.enviados > 0) totalPush++;
        })
      );
    }

    return { ok: true, alunosNotificadosPush: totalPush };
  } catch (err: unknown) {
    console.error("[NotificacoesEngine] Erro no broadcast de turma:", err);
    return { ok: false, alunosNotificadosPush: 0 };
  }
}
