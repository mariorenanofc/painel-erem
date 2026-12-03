export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { extrairImagemUrl } from "@/src/lib/avatarUtils";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import { QueryDocumentSnapshot } from "firebase-admin/firestore";
import { getCachedPortal, setCachedPortal, loadFirestoreConfiguracoes, getCachedModulos, setCachedModulos, getCachedAtividades, setCachedAtividades, getCachedClassDates, setCachedClassDates, loadFirestoreCacheAtividades, loadAvisosTurmaBroadcast } from "@/src/lib/cache";
import { calcularGamificacao } from "@/src/lib/gamificacao";
import { turmaCorrespondeAlvo } from "@/src/lib/notificacoesEngine";
import { CertificadoPFT, Notificacao } from "@/src/types";

interface AtividadePortal {
  id: string;
  titulo: string;
  descricao: string;
  dataLimite: string;
  xp: number;
  tipo: string;
  opcaoA?: string;
  opcaoB?: string;
  opcaoC?: string;
  opcaoD?: string;
  status: string;
  respostaEnviada: string;
  xpGanho: number;
  dataEnvio: number;
  statusPrazo: string;
  feedback: string;
  linkClassroom: string;
  imagemUrl: string;
  modulo: string;
  gabarito: string;
  statusModulo: string;
  resolucaoTyping?: string;
  limiteTempoTyping?: number;
  anoLetivo?: number;
  arquivadaCiclo?: boolean;
}

interface AtividadeDoc {
  id: string;
  titulo?: string;
  descricao?: string;
  dataLimite?: string;
  xp?: number;
  tipo?: string;
  opcaoA?: string;
  opcaoB?: string;
  opcaoC?: string;
  opcaoD?: string;
  statusPublicacao?: string;
  turmaAlvo?: string;
  gabaritoLiberado?: boolean;
  linkClassroom?: string;
  imageUrl?: string;
  modulo?: string;
  gabarito?: string;
  resolucaoTyping?: string;
  limiteTempoTyping?: number;
  anoLetivo?: number;
  arquivadaCiclo?: boolean;
}

interface PortalData {
  status: string;
  statusTrilha?: string;
  nomeAluno: string;
  xpTotal: number;
  xpGasto?: number;
  saldoCarteira?: number;
  nivel: string;
  avatar: string;
  totalCurtidas: number;
  ofensivaDias: number;
  whatsapp: { confirmado: boolean; link: string };
  aniversario: { isAniversario: boolean; jaResgatado: boolean };
  atividades: AtividadePortal[];
  notificacoes: { id: string; mensagem: string; xp: number; tempo: number; tipo: string }[];
  extratoPix: { id: string; mensagem: string; xp: number; tempo: number; tipo: string }[];
  badgesResgatadas: string[];
  badgesPermanentesSalvas?: string[];
  historicoAnosCount?: number;
  taxaPresenca: number;
  stats: { xpDoado: number; xpRecebido: number; totalCheckins: number };
  progressoNivel?: {
    porcentagem: number;
    faltam: number;
    nomeProximo: string;
    isMaximo: boolean;
  };
  certificadosPFT?: CertificadoPFT[];
}




export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const matricula = searchParams.get("matricula")?.trim();
  const nocache = searchParams.get("nocache") === "true";

  if (!matricula) {
    return NextResponse.json({ error: "Matrícula não fornecida." }, { status: 400 });
  }

  // 1. Verificar Cache em Memória
  const cachedData = nocache ? null : getCachedPortal(matricula);
  if (cachedData) {
    console.log(`[Cache Hit] Portal do aluno ${matricula}`);
    return NextResponse.json(cachedData, {
      headers: {
        "Cache-Control": "no-store, max-age=0, must-revalidate"
      }
    });
  }

  try {
    console.log(`[Firestore Query] Portal do aluno ${matricula}`);
    
    // 2. Carregar documento do Aluno
    const alunoDoc = await dbAdmin.collection("alunos").doc(matricula).get();
    if (!alunoDoc.exists) {
      return NextResponse.json({ error: "Aluno não encontrado." }, { status: 404 });
    }
    const aluno = alunoDoc.data()!;

    // 3. Carregar Controle de Módulos (com cache global de 12 horas)
    let statusModulosMap = getCachedModulos() as Record<string, string> | null;
    if (!statusModulosMap) {
      console.log(`[Firestore Query] Portal: Carregando modulos (Singleton)`);
      const tempMap: Record<string, string> = {};
      
      const modulosCacheDoc = await dbAdmin.collection("cache").doc("modulos_gerais").get();
      if (modulosCacheDoc.exists) {
        const modulosList = modulosCacheDoc.data()?.modulos || [];
        modulosList.forEach((data: { nomeMod?: string, nome?: string, statusMod?: string, status?: string, turmaMod?: string, turma?: string }) => {
          const nomeMod = String(data.nomeMod || data.nome || "").trim();
          const statusMod = String(data.statusMod || data.status || "Aberto").trim();
          const turmaMod = String(data.turmaMod || data.turma || "Todas").trim();
          if (nomeMod) {
            tempMap[`${nomeMod}|${turmaMod}`] = statusMod;
          }
        });
      } else {
        console.warn(`[Firestore Query] Singleton de modulos não encontrado, caindo para fallback temporário`);
        const modulosSnap = await dbAdmin.collection("controle_modulos").get();
        modulosSnap.forEach((doc: QueryDocumentSnapshot) => {
          const data = doc.data();
          const nomeMod = String(data.nomeMod || data.nome || "").trim();
          const statusMod = String(data.statusMod || data.status || "Aberto").trim();
          const turmaMod = String(data.turmaMod || data.turma || "Todas").trim();
          if (nomeMod) {
            tempMap[`${nomeMod}|${turmaMod}`] = statusMod;
          }
        });
      }
      statusModulosMap = tempMap;
      setCachedModulos(statusModulosMap);
    }

    const dadosRetorno: PortalData = {
      status: "sucesso",
      statusTrilha: aluno.statusTrilha || "Ativo",
      nomeAluno: aluno.nome || "",
      xpTotal: aluno.xp || 0,
      nivel: "Iniciante",
      avatar:
        extrairImagemUrl((aluno as { memorialFormatura?: { fotoUrl?: unknown } }).memorialFormatura?.fotoUrl) ||
        extrairImagemUrl((aluno as { fotoUrl?: unknown }).fotoUrl) ||
        extrairImagemUrl((aluno as { avatar?: unknown }).avatar) ||
        extrairImagemUrl(aluno.avatarId) ||
        aluno.avatarId ||
        "avatar-padrao",
      totalCurtidas: aluno.likes || 0,
      ofensivaDias: 0,
      whatsapp: { confirmado: aluno.whatsappConfirmado === true, link: "" },
      aniversario: { isAniversario: false, jaResgatado: false },
      atividades: [],
      notificacoes: [],
      extratoPix: [],
      badgesResgatadas: [],
      badgesPermanentesSalvas: Array.isArray(aluno.badgesPermanentes) ? (aluno.badgesPermanentes as string[]) : [],
      historicoAnosCount: Array.isArray(aluno.historicoAnual) ? aluno.historicoAnual.length : 0,
      taxaPresenca: 100,
      stats: { xpDoado: 0, xpRecebido: 0, totalCheckins: 0 }
    };

    // Calcular nível e saldo usando o utilitário compartilhado
    const xpTotal = aluno.xp || 0;
    const xpGasto = aluno.xpGasto || 0;
    const gStatus = calcularGamificacao(xpTotal, xpGasto);
    dadosRetorno.xpTotal = xpTotal;
    dadosRetorno.xpGasto = xpGasto;
    dadosRetorno.saldoCarteira = gStatus.saldoCarteira;
    dadosRetorno.nivel = gStatus.nivel;
    dadosRetorno.progressoNivel = gStatus.progressoNivel;

    // 4. WhatsApp link da turma (com cache padronizado via Singleton)
    const configMap = await loadFirestoreConfiguracoes(dbAdmin);

    const turmaDoAluno: string = aluno.turmaTrilha || aluno.turma || "";
    if (turmaDoAluno.includes("1º") || turmaDoAluno.includes("1")) {
      dadosRetorno.whatsapp.link = String(configMap["WHATSAPP_1ANO"] || "");
    } else if (turmaDoAluno.includes("2º") || turmaDoAluno.includes("2")) {
      dadosRetorno.whatsapp.link = String(configMap["WHATSAPP_2ANO"] || "");
    }

    // 5. Checar Aniversário
    const hj = new Date();
    const diaHoje = String(hj.getDate()).padStart(2, "0");
    const mesHoje = String(hj.getMonth() + 1).padStart(2, "0");
    const anoHoje = String(hj.getFullYear());
    const idNiver = `BDAY-${anoHoje}-${matricula}`;

    const strNasc = aluno.dataNasc || "";
    let diaNasc = "", mesNasc = "";
    if (strNasc.includes("/")) {
      const p = strNasc.split("/");
      if (p.length === 3) { diaNasc = p[0].padStart(2, "0"); mesNasc = p[1].padStart(2, "0"); }
    } else if (strNasc.includes("-")) {
      const p = strNasc.split("T")[0].split("-");
      if (p.length === 3) { diaNasc = p[2].padStart(2, "0"); mesNasc = p[1].padStart(2, "0"); }
    }
    if (diaNasc === diaHoje && mesNasc === mesHoje) {
      dadosRetorno.aniversario.isAniversario = true;
    }

    // 6. Carregar Portal View
    const portalViewDoc = await dbAdmin.collection("portal_views").doc(matricula).get();
    const portalView: Record<string, unknown> = portalViewDoc.exists ? (portalViewDoc.data() as Record<string, unknown>) : {
      entregasMap: {},
      frequencias: [],
      extratoPix: [],
      notificacoes: [],
      badges: [],
      curtidasRecebidas: 0
    };

    const pvData = {
      entregasMap: portalView.entregasMap || {},
      frequencias: Array.isArray(portalView.frequencias) ? portalView.frequencias : [],
      extratoPix: Array.isArray(portalView.extratoPix) ? (portalView.extratoPix as Array<{ id: string, mensagem: string, xp: number, tempo: number, tipo: string }>) : [],
      notificacoes: Array.isArray(portalView.notificacoes) ? portalView.notificacoes : [],
      badges: Array.isArray(portalView.badges) ? portalView.badges : [],
      curtidasRecebidas: (portalView.curtidasRecebidas as number) || 0
    };

    const avisosTurma = await loadAvisosTurmaBroadcast(dbAdmin);
    const avisosFiltrados: Notificacao[] = avisosTurma
      .filter((a) => turmaCorrespondeAlvo(turmaDoAluno, a.turmaAlvo))
      .map((a) => ({
        id: a.id,
        mensagem: a.mensagem,
        xp: 0,
        tempo: a.tempo,
        tipo: a.tipo,
        ...(a.atividadeId ? { atividadeId: a.atividadeId } : {}),
        ...(a.linkAcao ? { linkAcao: a.linkAcao } : {}),
        subtitulo: a.titulo,
      }));

    const notifsIndividuais = pvData.notificacoes as Notificacao[];
    const idsIndividuais = new Set(notifsIndividuais.map((n) => n.id));
    const combinadas = [
      ...notifsIndividuais,
      ...avisosFiltrados.filter((a) => !idsIndividuais.has(a.id)),
    ]
      .sort((a, b) => (b.tempo || 0) - (a.tempo || 0))
      .slice(0, 40);

    dadosRetorno.notificacoes = combinadas;
    dadosRetorno.extratoPix = pvData.extratoPix;
    dadosRetorno.certificadosPFT = (Array.isArray(portalView.certificadosPFT) ? portalView.certificadosPFT : (Array.isArray(aluno.certificadosPFT) ? aluno.certificadosPFT : [])) as CertificadoPFT[];

    dadosRetorno.extratoPix.forEach((p: {tipo: string, xp: number}) => {
      if (p.tipo === "RECEBEU") dadosRetorno.stats.xpRecebido += p.xp;
      if (p.tipo === "ENVIOU") dadosRetorno.stats.xpDoado += Math.abs(p.xp);
    });

    const entregasMap = pvData.entregasMap as Record<string, { status: string, resposta: string, xpGanho: number, dataEnvio: number, feedback: string }>;

    let jaResgatouAniversario = Boolean(portalView.aniversarioResgatado) || Boolean(entregasMap[idNiver]) || (aluno.ultimoAniversarioResgatado === Number(anoHoje) || String(aluno.ultimoAniversarioResgatado) === anoHoje);

    // Se for aniversário hoje e os dados consolidados ainda não marcam como resgatado,
    // verifica de forma segura se a entrega BDAY já existe no Firestore e auto-cura o portal_views
    if (!jaResgatouAniversario && dadosRetorno.aniversario.isAniversario) {
      try {
        const entregaNiverDoc = await dbAdmin.collection("entregas").doc(idNiver).get();
        if (entregaNiverDoc.exists) {
          jaResgatouAniversario = true;
          // Cura automática persistida para economizar consultas futuras
          await dbAdmin.collection("portal_views").doc(matricula).set({
            aniversarioResgatado: true,
            ultimoAniversarioAno: Number(anoHoje)
          }, { merge: true });
        }
      } catch (error: unknown) {
        console.warn("[Portal Route] Falha ao checar entrega de aniversário:", error);
      }
    }

    dadosRetorno.aniversario.jaResgatado = jaResgatouAniversario;

    // Unifica todas as fontes de badges resgatadas (badges, badgesResgatadas e entregasMap)
    const badgesSet = new Set<string>();
    if (Array.isArray(portalView.badges)) {
      portalView.badges.forEach((b: unknown) => { if (typeof b === "string" && b.trim()) badgesSet.add(b.trim()); });
    }
    if (Array.isArray(portalView.badgesResgatadas)) {
      portalView.badgesResgatadas.forEach((b: unknown) => { if (typeof b === "string" && b.trim()) badgesSet.add(b.trim()); });
    }
    // Auto-recuperação: extrai identificadores de badges já resgatadas em entregasMap
    Object.keys(entregasMap).forEach((idKey) => {
      if (idKey.startsWith("BADGE-")) {
        const parts = idKey.split("-");
        if (parts.length >= 3 && parts[parts.length - 1] === matricula) {
          const extractedId = parts.slice(1, parts.length - 1).join("-");
          if (extractedId) badgesSet.add(extractedId);
        }
      }
    });

    const listaFinalBadges = Array.from(badgesSet);
    dadosRetorno.badgesResgatadas = listaFinalBadges;

    // Se encontramos badges resgatadas em entregasMap que não estavam gravadas no array 'badges', auto-cura
    const arrayOriginalBadges = Array.isArray(portalView.badges) ? (portalView.badges as string[]) : [];
    if (listaFinalBadges.length > arrayOriginalBadges.length) {
      dbAdmin.collection("portal_views").doc(matricula).set({
        badges: listaFinalBadges,
        badgesResgatadas: listaFinalBadges
      }, { merge: true }).catch((err: unknown) => {
        console.warn("[Portal Route] Falha na auto-cura de badges no portal_views:", err);
      });
    }

    dadosRetorno.totalCurtidas = (aluno.likes || 0);

    dadosRetorno.notificacoes.sort((a: { tempo: number }, b: { tempo: number }) => b.tempo - a.tempo);
    dadosRetorno.notificacoes = dadosRetorno.notificacoes.slice(0, 10);
    dadosRetorno.extratoPix.sort((a: { tempo: number }, b: { tempo: number }) => b.tempo - a.tempo);
    dadosRetorno.extratoPix = dadosRetorno.extratoPix.slice(0, 20);

    // 8. Frequência / Streak / Presença (com cache global de 12 horas para datas com aula)
    const diasComAulaSet = new Set<string>();
    if (turmaDoAluno) {
      let cachedDates = getCachedClassDates(turmaDoAluno) as string[] | null;
      if (!cachedDates) {
        console.log(`[Firestore Query] Portal: Carregando dias com aula da turma ${turmaDoAluno} (sem cache)`);
        
        // 1. Tentar ler do documento unificado de metadados
        const metadataRef = dbAdmin.collection("metadata").doc("dias_aula_turmas");
        const metadataDoc = await metadataRef.get();
        const metadata = metadataDoc.exists ? metadataDoc.data() || {} : {};
        let datesArray = metadata[turmaDoAluno] as string[] | undefined;

        // 2. Fallback Desativado para economizar leituras (O Tutor DEVE gravar os metadados)
        if (datesArray === undefined) {
          console.log(`[Firestore Query] Portal: Metadado vazio para ${turmaDoAluno}. Retornando array vazio para economizar leituras.`);
          datesArray = [];
        }

        cachedDates = datesArray;
        if (cachedDates) {
          setCachedClassDates(turmaDoAluno, cachedDates);
        }
      }
      cachedDates.forEach(d => diasComAulaSet.add(d));
    }

    const checkinsMap: Record<string, boolean> = {};
    let presencasAluno = 0;

    const frequenciasArray = pvData.frequencias as string[];
    frequenciasArray.forEach((dataFormatada: string) => {
      if (!dataFormatada) return;
      diasComAulaSet.add(dataFormatada);
      checkinsMap[dataFormatada] = true;
      presencasAluno++;
      dadosRetorno.stats.totalCheckins++;
    });

    dadosRetorno.taxaPresenca = diasComAulaSet.size === 0 ? 100 : Math.round((presencasAluno / diasComAulaSet.size) * 100);

    // Streak / Ofensiva baseada nas aulas aplicadas na turma dele
    // Filtramos datas inválidas para não quebrar o .sort() com NaN
    const diasValidos = Array.from(diasComAulaSet).filter(d => d && d.includes("/") && d.length >= 8);
    
    const diasOrdenados = diasValidos.sort((a, b) => {
      const pA = a.split("/");
      const pB = b.split("/");
      const timeA = new Date(Number(pA[2] || new Date().getFullYear()), Number(pA[1] || 1) - 1, Number(pA[0] || 1)).getTime();
      const timeB = new Date(Number(pB[2] || new Date().getFullYear()), Number(pB[1] || 1) - 1, Number(pB[0] || 1)).getTime();
      return timeB - timeA;
    });

    let streak = 0;
    const dataHojeStr = `${diaHoje}/${mesHoje}/${anoHoje}`;
    
    for (const dia of diasOrdenados) {
      if (dia === dataHojeStr && !checkinsMap[dia]) continue; // Se hoje tem aula e ele ainda não fez check-in, ignora para não quebrar a ofensiva
      if (checkinsMap[dia]) {
        streak++;
      } else {
        break; // Faltou em um dia oficial da turma (sem justificativa registrada)
      }
    }
    
    dadosRetorno.ofensivaDias = streak;

    // 9. Atividades (com cache global + SINGLETON / CHUNKED FIRESTORE)
    let atividadesList = getCachedAtividades() as AtividadeDoc[] | null;
    if (!atividadesList) {
      console.log(`[Firestore Query] Portal: Carregando atividades publicadas (Cache Particionado)`);
      const { atividades: loadedList, updatedAt, maiorIdNumerico } = await loadFirestoreCacheAtividades(dbAdmin);
      atividadesList = loadedList as AtividadeDoc[];
      setCachedAtividades(atividadesList, updatedAt, maiorIdNumerico);
    }

    const hojeTime = new Date();
    hojeTime.setHours(0, 0, 0, 0);

    atividadesList.forEach((ativ) => {
      // Garantia de segurança: atividades em Rascunho jamais são exibidas no Portal do Aluno
      if (ativ.statusPublicacao && String(ativ.statusPublicacao).trim() !== "Publicada") return;
      // Atividades de ciclos encerrados/arquivados aparecem apenas para alunos que possuem registro/entrega cursada
      if (ativ.arquivadaCiclo === true && !entregasMap[ativ.id]) return;

      const turmaAlvo = ativ.turmaAlvo || "Todas";

      if (turmaAlvo.toLowerCase() === "todas" || turmaAlvo === turmaDoAluno) {
        const idAtiv = ativ.id;
        const entregaAluno = entregasMap[idAtiv];

        const rawDataLimite = ativ.dataLimite || "";
        let dataLimiteStr = rawDataLimite;
        if (rawDataLimite.includes("T")) {
          const parts = rawDataLimite.split("T")[0].split("-");
          if (parts.length === 3) dataLimiteStr = `${parts[2]}/${parts[1]}/${parts[0]}`;
        } else if (rawDataLimite.includes("-")) {
          const parts = rawDataLimite.split("-");
          if (parts.length === 3 && parts[0].length === 4) dataLimiteStr = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        let statusPrazo = "No Prazo";
        if (!entregaAluno && dataLimiteStr) {
          if (dataLimiteStr.includes("-")) {
            const p = dataLimiteStr.split("-");
            if (p.length === 3 && hojeTime > new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))) statusPrazo = "Atrasada";
          } else if (dataLimiteStr.includes("/")) {
            const p = dataLimiteStr.split("/");
            if (p.length === 3 && hojeTime > new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]))) statusPrazo = "Atrasada";
          }
        }

        const isGabaritoLiberado = ativ.gabaritoLiberado === true || String(ativ.gabaritoLiberado).toLowerCase() === "true";
        dadosRetorno.atividades.push({
          id: idAtiv,
          titulo: ativ.titulo || "",
          descricao: ativ.descricao || "",
          dataLimite: dataLimiteStr,
          xp: ativ.xp || 0,
          tipo: ativ.tipo || "Projeto",
          opcaoA: ativ.opcaoA || "",
          opcaoB: ativ.opcaoB || "",
          opcaoC: ativ.opcaoC || "",
          opcaoD: ativ.opcaoD || "",
          status: entregaAluno ? entregaAluno.status : "Pendente",
          respostaEnviada: entregaAluno ? entregaAluno.resposta : "",
          xpGanho: entregaAluno ? entregaAluno.xpGanho : 0,
          dataEnvio: entregaAluno ? entregaAluno.dataEnvio : 0,
          statusPrazo: statusPrazo,
          feedback: entregaAluno ? entregaAluno.feedback : "",
          linkClassroom: ativ.linkClassroom || "",
          imagemUrl: ativ.imageUrl || "",
          modulo: ativ.modulo || "Geral",
          gabarito: isGabaritoLiberado ? (ativ.gabarito || "") : "",
          statusModulo: statusModulosMap[`${ativ.modulo}|${turmaDoAluno}`] || statusModulosMap[`${ativ.modulo}|Todas`] || "Aberto",
          resolucaoTyping: ativ.resolucaoTyping || "",
          limiteTempoTyping: Number(ativ.limiteTempoTyping) || 0
        });
      }
    });

    // Guardar no Cache
    setCachedPortal(matricula, dadosRetorno);

    return NextResponse.json(dadosRetorno, {
      headers: {
        "Cache-Control": "no-store, max-age=0, must-revalidate"
      }
    });
  } catch (error: unknown) {
    const err = error as Error;
    console.error(`[API Error] Erro ao carregar portal do Firestore: ${err.message}`);
    return NextResponse.json({ status: "erro", error: err.message }, { status: 500 });
  }
}
