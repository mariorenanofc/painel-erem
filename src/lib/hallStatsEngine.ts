import { dbAdmin } from "./firebaseAdmin";
import { setCachedHallStats } from "./cache";
import type {
  HallRankingsPorEscopo,
  HallStatsTemporada,
  HallTopItem,
  HallTurmaResumo,
  MemorialFormatura,
} from "@/src/types";

interface AlunoAcumulador {
  matricula: string;
  nome: string;
  avatar: string;
  turma: string;
  turmaNum: "1" | "2" | "";
  xp: number;
  entregas: number;
  presencas: number;
  curtidas: number;
  pixEnviado: number;
  pixRecebido: number;
  duelosVencidos: number;
  podiosCiclo: number;
  conquistas: number;
  aplausos: number;
}

function extrairImagemUrl(val: unknown): string {
  if (typeof val !== "string") return "";
  const s = val.trim();
  if (
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("data:image/") ||
    s.startsWith("/")
  ) {
    return s;
  }
  return "";
}

function extrairTurmaNum(turmaRaw: string): "1" | "2" | "" {
  const t = turmaRaw.toLowerCase();
  if (t.includes("1º") || t.includes("1 ano") || t.includes("turma 1")) return "1";
  if (t.includes("2º") || t.includes("2 ano") || t.includes("turma 2")) return "2";
  return "";
}

function formatarNomeCurto(nomeCompleto: string): string {
  const partes = nomeCompleto.trim().split(/\s+/).filter(Boolean);
  if (partes.length <= 1) return nomeCompleto || "Estudante";
  return `${partes[0]} ${partes[1]}`;
}

function buildTop3(
  lista: AlunoAcumulador[],
  extractor: (a: AlunoAcumulador) => number,
  sufixo?: string
): HallTopItem[] {
  return [...lista]
    .filter((a) => extractor(a) > 0)
    .sort((a, b) => extractor(b) - extractor(a))
    .slice(0, 3)
    .map((a) => ({
      matricula: a.matricula,
      nome: formatarNomeCurto(a.nome),
      avatar: a.avatar,
      turma: a.turmaNum === "1" ? "1º Ano" : a.turmaNum === "2" ? "2º Ano" : a.turma,
      valor: extractor(a),
      ...(sufixo ? { detalhe: sufixo } : {}),
    }));
}

function buildRankingsEscopo(lista: AlunoAcumulador[]): HallRankingsPorEscopo {
  return {
    entregas: buildTop3(lista, (a) => a.entregas, "entregas"),
    presencas: buildTop3(lista, (a) => a.presencas, "presenças"),
    curtidas: buildTop3(lista, (a) => a.curtidas, "curtidas"),
    pixEnviado: buildTop3(lista, (a) => a.pixEnviado, "XP doado"),
    pixRecebido: buildTop3(lista, (a) => a.pixRecebido, "XP recebido"),
    duelosVencidos: buildTop3(lista, (a) => a.duelosVencidos, "vitórias"),
    podiosCiclo: buildTop3(lista, (a) => a.podiosCiclo, "x no Top 10"),
    conquistas: buildTop3(lista, (a) => a.conquistas, "conquistas"),
    aplausos: buildTop3(lista, (a) => a.aplausos, "aplausos"),
  };
}

export async function gerarHallStatsTemporada(ano = new Date().getFullYear()): Promise<HallStatsTemporada> {
  // 1. Buscar alunos ativos e veteranos
  const [alunosSnap, freqSnap, duelosSnap, ciclosSnap, rifaSnap] = await Promise.all([
    dbAdmin.collection("alunos").where("statusTrilha", "in", ["Ativo", "ativo", "Veterano", "veterano"]).get(),
    dbAdmin.collection("frequencia").where("status", "==", "Presente").get(),
    dbAdmin.collection("duelos").where("status", "==", "Finalizado").get(),
    dbAdmin.collection("historico_ciclos").get(),
    dbAdmin.collection("rifa_bilhetes").get(),
  ]);

  const CONTA_MESTRE = "1234567";
  const mapa = new Map<string, AlunoAcumulador>();

  alunosSnap.forEach((doc) => {
    const d = doc.data() as Record<string, unknown>;
    const mat = doc.id;
    if (mat === CONTA_MESTRE) return;
    const memorial = (d.memorialFormatura || {}) as Partial<MemorialFormatura>;
    const historico = Array.isArray(d.historicoAnual)
      ? (d.historicoAnual as Array<{ ano?: number; xp?: number }>)
      : [];
    const histAno = historico.find((h) => Number(h.ano) === ano);

    const statusLower = String(d.statusTrilha || "").trim().toLowerCase();
    const isVeterano = statusLower === "veterano";
    const anoFormacao = Number(memorial.anoFormacao) || (histAno ? Number(histAno.ano) : 0);
    if (isVeterano && anoFormacao > 0 && anoFormacao !== ano) return;

    const xpReal =
      Number(memorial.xpFinal) > 0
        ? Number(memorial.xpFinal)
        : histAno?.xp
          ? Number(histAno.xp)
          : Number(d.xp) || 0;

    const turmaRaw = String(d.turmaTrilha || d.turma || "");
    const badgesPerm = Array.isArray(d.badgesPermanentes) ? d.badgesPermanentes.length : 0;
    const badgesResg = Array.isArray(d.badgesResgatadas) ? d.badgesResgatadas.length : 0;
    const certsAprovados = Array.isArray(memorial.certificacoesTech)
      ? memorial.certificacoesTech.filter((c) => c.aprovado && Number(c.nota) >= 7).length
      : 0;

    const avatarAluno =
      extrairImagemUrl(memorial.fotoUrl) ||
      extrairImagemUrl(d.fotoUrl) ||
      extrairImagemUrl(d.avatar) ||
      extrairImagemUrl(d.avatarId);

    mapa.set(mat, {
      matricula: mat,
      nome: String(d.nome || `Aluno ${mat}`),
      avatar: avatarAluno,
      turma: turmaRaw,
      turmaNum: extrairTurmaNum(turmaRaw),
      xp: xpReal,
      entregas: 0,
      presencas: 0,
      curtidas: Number(d.likes) || 0,
      pixEnviado: 0,
      pixRecebido: 0,
      duelosVencidos: 0,
      podiosCiclo: 0,
      conquistas: badgesPerm + badgesResg + certsAprovados,
      aplausos: Number(memorial.totalAplausos) || 0,
    });
  });

  // 2. Ler portal_views em lotes via getAll para entregas, PIX e badges
  const mats = Array.from(mapa.keys());
  const refs = mats.map((m) => dbAdmin.collection("portal_views").doc(m));

  let totalCurtidasGeral = 0;
  let totalPixMovimentado = 0;

  for (let i = 0; i < refs.length; i += 100) {
    const slice = refs.slice(i, i + 100);
    const docs = await dbAdmin.getAll(...slice);
    docs.forEach((doc) => {
      if (!doc.exists) return;
      const item = mapa.get(doc.id);
      if (!item) return;
      const d = doc.data() as Record<string, unknown>;

      // Reflete foto do portal_views caso o aluno tenha hospedado lá e não no doc principal
      const avatarPv = extrairImagemUrl(d.avatar) || extrairImagemUrl(d.fotoUrl);
      if (avatarPv && !item.avatar) {
        item.avatar = avatarPv;
      }

      // Entregas válidas (Avaliado ou Aguardando)
      const entregasMap = (d.entregasMap as Record<string, { status?: string }>) || {};
      let countEntregas = 0;
      Object.entries(entregasMap).forEach(([ativId, ent]) => {
        if (ativId.startsWith("BDAY") || ativId.startsWith("PIX")) return;
        const st = String(ent?.status || "").toLowerCase();
        if (st === "avaliado" || st.includes("aguardando")) {
          countEntregas++;
        }
      });
      item.entregas = countEntregas;

      // Curtidas (maior valor entre alunos.likes e portal_views.curtidasRecebidas)
      const curtPv = Number(d.curtidasRecebidas) || 0;
      if (curtPv > item.curtidas) item.curtidas = curtPv;

      // PIX
      const extratoPix = Array.isArray(d.extratoPix)
        ? (d.extratoPix as Array<{ tipo?: string; xp?: number }>)
        : [];
      extratoPix.forEach((p) => {
        const val = Math.abs(Number(p.xp) || 0);
        if (p.tipo === "ENVIOU") {
          item.pixEnviado += val;
          totalPixMovimentado += val;
        } else if (p.tipo === "RECEBEU") {
          item.pixRecebido += val;
        }
      });

      // Badges unificadas
      const badgesPv = Array.isArray(d.badges) ? d.badges.length : 0;
      if (badgesPv > item.conquistas) item.conquistas = badgesPv;
    });
  }

  // 3. Presenças reais
  let totalPresencas = 0;
  freqSnap.forEach((doc) => {
    const d = doc.data() as Record<string, unknown>;
    const mat = String(d.matricula || "").trim();
    const item = mapa.get(mat);
    if (item) {
      item.presencas++;
      totalPresencas++;
    }
  });

  // 4. Duelos vencidos
  let totalDuelos = 0;
  duelosSnap.forEach((doc) => {
    totalDuelos++;
    const d = doc.data() as Record<string, unknown>;
    const vencedor = String(d.vencedor || "").trim();
    if (vencedor && vencedor !== "Empate") {
      const item = mapa.get(vencedor);
      if (item) item.duelosVencidos++;
    }
  });

  // 5. Assiduidade no Pódio (Top 10 dos ciclos semanais/mensais)
  ciclosSnap.forEach((doc) => {
    const d = doc.data() as Record<string, unknown>;
    if (String(d.status || "").toUpperCase() === "ESTORNADO") return;
    const chave = String(d.chave || doc.id);
    if (!chave.includes(String(ano))) return;

    const listaPodio = Array.isArray(d.premiados)
      ? (d.premiados as Array<{ matricula?: string }>)
      : Array.isArray(d.top10)
        ? (d.top10 as Array<{ matricula?: string }>)
        : [];
    listaPodio.forEach((entry) => {
      const mat = String(entry.matricula || "").trim();
      const item = mapa.get(mat);
      if (item) item.podiosCiclo++;
    });
  });

  // 6. Rifa Anual
  let totalBilhetesRifa = 0;
  let ganhadorRifa: { nome: string; matricula: string; bilhete: string } | null = null;
  rifaSnap.forEach((doc) => {
    totalBilhetesRifa++;
    const d = doc.data() as Record<string, unknown>;
    if (String(d.status || "") === "SORTEADO_GANHADOR") {
      const ts = Number(d.timestamp || 0);
      if (!ts || new Date(ts).getFullYear() === ano) {
        ganhadorRifa = {
          nome: formatarNomeCurto(String(d.nomeAluno || d.nome || "Estudante")),
          matricula: String(d.matricula || ""),
          bilhete: doc.id,
        };
      }
    }
  });

  const todos = Array.from(mapa.values());
  const turma1Lista = todos.filter((a) => a.turmaNum === "1");
  const turma2Lista = todos.filter((a) => a.turmaNum === "2");

  const resumirTurma = (label: string, arr: AlunoAcumulador[]): HallTurmaResumo => ({
    turma: label,
    totalAlunos: arr.length,
    xpTotal: arr.reduce((acc, a) => acc + a.xp, 0),
    entregasTotal: arr.reduce((acc, a) => acc + a.entregas, 0),
    presencasTotal: arr.reduce((acc, a) => acc + a.presencas, 0),
  });

  totalCurtidasGeral = todos.reduce((acc, a) => acc + a.curtidas, 0);

  const stats: HallStatsTemporada = {
    ano,
    atualizadoEm: Date.now(),
    placarGeral: {
      totalAlunosAtivos: todos.length,
      totalXpEscola: todos.reduce((acc, a) => acc + a.xp, 0),
      totalEntregas: todos.reduce((acc, a) => acc + a.entregas, 0),
      totalPresencas,
      totalDuelos,
      totalCurtidas: totalCurtidasGeral,
      totalPixMovimentado,
      totalBilhetesRifa,
    },
    batalhaTurmas: {
      turma1: resumirTurma("1º Ano", turma1Lista),
      turma2: resumirTurma("2º Ano", turma2Lista),
    },
    ganhadorRifa,
    rankings: {
      geral: buildRankingsEscopo(todos),
      turma1: buildRankingsEscopo(turma1Lista),
      turma2: buildRankingsEscopo(turma2Lista),
    },
  };

  await dbAdmin.collection("cache").doc(`hall_stats_${ano}`).set(stats);
  setCachedHallStats(ano, stats);

  return stats;
}
