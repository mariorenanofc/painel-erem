import { NextResponse } from "next/server";
import { dbAdmin, registrarLogSeguranca } from "@/src/lib/firebaseAdmin";
import { fetchSheetsQueued } from "@/src/lib/sheetsQueue";
import { invalidatePortalCache, invalidateRankingCache, invalidateConfigCache, clearAllPortalCaches, refreshFirestoreCacheAtividades, loadFirestoreCacheAtividades, getNextAtividadeId, loadFirestoreConfiguracoes, getCachedAdminAlunos, setCachedAdminAlunos, invalidateAdminAlunosCache, getCachedAnalyticsGeral, setCachedAnalyticsGeral, getCachedClassDates, getAlunosAtivosSnapshot, refreshAlunosAtivosSnapshot, loadRegrasCiclos, invalidateRegrasCiclosCache, invalidateVeteranosCache } from "@/src/lib/cache";
import { executarFechamentoCiclo, executarEstornoCiclo, verificarEFecharCiclosPendentes } from "@/src/lib/ciclosEngine";
import { emitirNotificacaoAluno, emitirNotificacaoTurma } from "@/src/lib/notificacoesEngine";
import { verificarIncentivoPosXp } from "@/src/lib/incentivoEngine";
import { gerarHallStatsTemporada } from "@/src/lib/hallStatsEngine";
import { extrairImagemUrl } from "@/src/lib/avatarUtils";
import { isRankingCongelado } from "@/src/lib/turmaUtils";
import { Transaction, FieldValue, FieldPath, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { cookies } from "next/headers";
import { getRankingKeys, getDataBrasilia } from "@/src/lib/dateUtils";

const GOOGLE_API_URL = process.env.NEXT_PUBLIC_GOOGLE_API_URL
  ? process.env.NEXT_PUBLIC_GOOGLE_API_URL.replace(/^["']|["']$/g, "").trim()
  : undefined;

const TUTOR_TOKEN_SECRET = process.env.TUTOR_TOKEN_SECRET
  ? process.env.TUTOR_TOKEN_SECRET.replace(/^["']|["']$/g, "").trim()
  : undefined;

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!GOOGLE_API_URL) {
    return NextResponse.json({ status: "erro", mensagem: "URL da planilha não configurada no servidor." }, { status: 500 });
  }

  try {
    const payload = await request.json();
    const requestAction = payload.action;
    console.log("[DEBUG] requestAction:", requestAction);

    // --- MIDDLEWARE DE SEGURANÇA ---
    if (requestAction === "logout") {
      const response = NextResponse.json({ status: "sucesso", mensagem: "Logout efetuado com sucesso." });
      response.cookies.delete("tutor_session");
      return response;
    }

    const ROTAS_PROTEGIDAS = [
      "salvar_atividade", "excluir_atividade", "avaliar_entrega", "reverter_entrega", "excluir_entrega",
      "injetar_xp_manual", "cadastrar_aluno", "inscrever_trilhatech", "salvar_aluno",
      "mudar_status_trilhatech", "atualizar_senha_checkin", "toggle_modo_reposicao",
      "salvar_configuracoes", "sincronizar_configuracoes", "toggle_gabarito", "salvar_gabaritos_lote", "sincronizar_ava",
      "justificar_falta", "buscar_analytics_geral", "buscar_ficha_360", "listar_alunos_godmode", "buscar_alunos_admin",
      "coroar_elite", "sortear_rifa", "atualizar_senha_aluno", "verificar_regras_fechamento", "encerrar_ciclo",
      "sincronizar_alunos", "importar_alunos_saepe"
    ];

    if (ROTAS_PROTEGIDAS.includes(requestAction)) {
      const cookieStore = await cookies();
      const sessionCookie = cookieStore.get("tutor_session");
      if (!sessionCookie || sessionCookie.value !== "active") {
        await registrarLogSeguranca("TUTOR_DESCONHECIDO", "DESCONHECIDO", "ACESSO_NEGADO", `Tentativa sem cookie válido: ${requestAction}`);
        return NextResponse.json({ status: "erro", mensagem: "Não autorizado. Faça login novamente." }, { status: 403 });
      }
      // Se autenticado, injeta a senha secreta no payload invisivelmente
      payload.token = TUTOR_TOKEN_SECRET;
    }
    // ---------------------------------

    // ==========================================
    // HANDLERS NATIVOS DE CICLOS (FIRESTORE DIRETO)
    // ==========================================
    if (requestAction === "salvar_regras_ciclos") {
      const { regras } = payload;
      if (regras && typeof regras === "object") {
        await dbAdmin.collection("configuracoes").doc("REGRAS_CICLOS").set(regras, { merge: true });
        invalidateRegrasCiclosCache();
        invalidateRankingCache();
        return NextResponse.json({ status: "sucesso", mensagem: "Regras de ciclos salvas com sucesso no banco de dados!" });
      }
      return NextResponse.json({ status: "erro", mensagem: "Dados das regras inválidos." });
    }

    if (requestAction === "buscar_regras_ciclos") {
      const regras = await loadRegrasCiclos(dbAdmin);
      return NextResponse.json({ status: "sucesso", regras });
    }

    if (requestAction === "fechar_ciclo_manual") {
      const tipo = payload.tipo === "mensal" ? "mensal" : "semanal";
      const chave = payload.chave ? String(payload.chave).trim() : undefined;
      const autor = payload.autor ? String(payload.autor).trim() : "tutor:admin";
      const resCiclo = await executarFechamentoCiclo(tipo, chave, autor);
      return NextResponse.json(resCiclo);
    }

    if (requestAction === "estornar_ciclo") {
      const cicloId = String(payload.cicloId || "").trim();
      const autor = payload.autor ? String(payload.autor).trim() : "tutor:admin";
      if (cicloId) {
        const resEstorno = await executarEstornoCiclo(cicloId, autor);
        return NextResponse.json(resEstorno);
      }
      return NextResponse.json({ status: "erro", mensagem: "ID do ciclo não informado para estorno." });
    }

    if (requestAction === "listar_historico_ciclos") {
      // Verificação Just-in-Time: se o ciclo automático estiver pronto e pendente de fechamento, executa antes de listar
      try {
        await verificarEFecharCiclosPendentes(dbAdmin);
      } catch (errJit: unknown) {
        console.warn("[action-proxy:listar_historico_ciclos] Erro na verificação Just-in-Time:", (errJit as Error).message);
      }

      const snap = await dbAdmin.collection("historico_ciclos").orderBy("dataFechamento", "desc").limit(20).get();
      const historico = snap.docs.map(doc => doc.data());
      return NextResponse.json({ status: "sucesso", historico });
    }

        if (requestAction === "sincronizar_configuracoes") {
      const sheetsResponse = await fetchSheetsQueued(GOOGLE_API_URL, { action: "buscar_configuracoes" });
      const resultSync = await sheetsResponse.json();

      if (resultSync.status === "sucesso" && resultSync.configuracoes) {
        const configs = resultSync.configuracoes;
        const promises = Object.keys(configs).map(key => {
          return dbAdmin.collection("configuracoes").doc(key).set({ valor: configs[key] });
        });
        await Promise.all(promises);

        // Atualiza o Singleton
        await dbAdmin.collection("cache").doc("configuracoes_gerais").set({
          ...configs,
          updatedAt: new Date().toISOString()
        });

        invalidateConfigCache();
        return NextResponse.json({ status: "sucesso", mensagem: "Configurações sincronizadas com a planilha." });
      } else {
        return NextResponse.json({ status: "erro", mensagem: "Falha ao obter da planilha." }, { status: 500 });
      }
    }

    if (requestAction === "importar_alunos_saepe") {
      interface AlunoSaepeEntrada {
        matricula: string;
        nome: string;
        turma: string;
        dataNasc?: string;
      }

      const listaEntrada = Array.isArray(payload.alunos) ? (payload.alunos as AlunoSaepeEntrada[]) : [];
      const marcarAusentesTransferidos = payload.marcarAusentesTransferidos !== false;

      if (listaEntrada.length === 0) {
        return NextResponse.json({ status: "erro", mensagem: "Nenhum aluno válido recebido para importação." }, { status: 400 });
      }

      const currentAlunosSnap = await dbAdmin.collection("alunos").get();
      const currentData: Record<string, FirebaseFirestore.DocumentData> = {};
      currentAlunosSnap.forEach((doc) => {
        currentData[doc.id] = doc.data();
      });

      const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];
      const matriculasNaBase = new Set<string>();
      let novos = 0;
      let atualizados = 0;
      let repetentesAjustados = 0;
      let transferidos = 0;
      let egressosEM = 0;
      const agoraTs = Date.now();

      for (const item of listaEntrada) {
        const mat = String(item.matricula || "").replace(/\D/g, "").trim();
        const nome = String(item.nome || "").trim().toUpperCase();
        const turma = String(item.turma || "").trim();
        const dataNasc = item.dataNasc ? String(item.dataNasc).trim() : "";

        if (!mat || !nome || mat === "1234567") continue;
        matriculasNaBase.add(mat);

        const existing = currentData[mat];
        const docRef = dbAdmin.collection("alunos").doc(mat);

        if (!existing) {
          novos++;
          const novoPayload: Record<string, unknown> = {
            matricula: mat,
            nome,
            turma: turma || "1º ANO",
            statusTrilha: "Não Inscrito",
            xp: 0,
            xpGasto: 0,
            nivel: "Iniciante",
            pinPix: "erem" + mat.substring(0, 4),
          };
          if (dataNasc) novoPayload.dataNasc = dataNasc;
          ops.push((b) => b.set(docRef, novoPayload, { merge: true }));
        } else {
          atualizados++;
          const statusAtual = String(existing.statusTrilha || "").trim();
          const statusLower = statusAtual.toLowerCase();
          const turmaTrilhaAtual = String(existing.turmaTrilha || "");
          const turmaLower = turma.toLowerCase();
          const isSaepePrimeiroAno = turmaLower.includes("1º") || turmaLower.includes("1 ano") || turmaLower.startsWith("1");

          const updatePayload: Record<string, unknown> = {
            matricula: mat,
            nome,
            turma: turma || String(existing.turma || ""),
          };
          if (dataNasc) updatePayload.dataNasc = dataNasc;

          // Detectar Repetente: sistema pré-promoveu para Turma 2, mas no SAEPE veio no 1º Ano
          if (
            isSaepePrimeiroAno &&
            (turmaTrilhaAtual.includes("2º") || turmaTrilhaAtual.includes("2"))
          ) {
            updatePayload.turmaTrilha = "Turma 1 - 1º Ano";
            repetentesAjustados++;
          }

          // Reativar apenas quem havia sido marcado como Transferido ou Egresso EM e retornou à escola
          if (statusLower === "transferido" || statusLower === "egresso em") {
            updatePayload.statusTrilha = turmaTrilhaAtual ? "Reserva" : "Não Inscrito";
          }

          ops.push((b) => b.set(docRef, updatePayload, { merge: true }));
        }
      }

      if (marcarAusentesTransferidos) {
        for (const mat of Object.keys(currentData)) {
          if (mat === "1234567" || matriculasNaBase.has(mat)) continue;
          const existing = currentData[mat];
          const statusLower = String(existing.statusTrilha || "").trim().toLowerCase();

          // Preserva Veteranos formados no TrilhaTech, Egressos do EM e quem já é Transferido
          if (statusLower === "veterano" || statusLower === "egresso em" || statusLower === "transferido") {
            continue;
          }

          const turmaExistente = String(existing.turma || "").toLowerCase();
          const isTerceiroAno =
            turmaExistente.includes("3º") ||
            turmaExistente.includes("3 ano") ||
            turmaExistente.includes("terceiro");

          const docRef = dbAdmin.collection("alunos").doc(mat);
          if (isTerceiroAno) {
            egressosEM++;
            ops.push((b) =>
              b.update(docRef, {
                statusTrilha: "Egresso EM",
                dataEgresso: agoraTs,
              })
            );
          } else {
            transferidos++;
            ops.push((b) =>
              b.update(docRef, {
                statusTrilha: "Transferido",
                dataTransferencia: agoraTs,
              })
            );
          }
        }
      }

      for (let i = 0; i < ops.length; i += 400) {
        const batch = dbAdmin.batch();
        ops.slice(i, i + 400).forEach((fn) => fn(batch));
        await batch.commit();
      }

      clearAllPortalCaches();
      invalidateAdminAlunosCache();
      await refreshAlunosAtivosSnapshot(dbAdmin);

      return NextResponse.json({
        status: "sucesso",
        resumo: { novos, atualizados, repetentesAjustados, transferidos, egressosEM },
        mensagem: `Importação SAEPE concluída! ${novos} novo(s), ${atualizados} atualizado(s), ${repetentesAjustados} repetente(s) ajustado(s), ${transferidos} transferido(s) e ${egressosEM} egresso(s) EM.`,
      });
    }

    if (requestAction === "sincronizar_alunos") {
      const sheetsResponse = await fetchSheetsQueued(GOOGLE_API_URL, { action: "listar_alunos_godmode" });
      const resultSyncText = await sheetsResponse.text();
      let resultSync: { status?: string, alunos?: Array<{ matricula: string | number, nome: string, turma: string }> } = {};
      try {
        resultSync = JSON.parse(resultSyncText);
      } catch (error: unknown) {
        console.error("Erro ao parsear listar_alunos_godmode:", (error as Error).message, resultSyncText.substring(0, 100));
      }

      const rankingResponse = await fetchSheetsQueued(GOOGLE_API_URL, { action: "buscar_ranking" });
      const rankingSyncText = await rankingResponse.text();
      let rankingSync: { status?: string, ranking?: Array<{ matricula: string | number, xp: number | string, nivel: string }>, listaAlunos?: Array<{ matricula: string | number, xpTotal: number | string, nivel: string }> } = {};
      try {
        rankingSync = JSON.parse(rankingSyncText);
      } catch (error: unknown) {
        console.error("Erro ao parsear ranking:", (error as Error).message, rankingSyncText.substring(0, 100));
      }

      if (resultSync.status === "sucesso" && resultSync.alunos) {
        const alunosList = resultSync.alunos;

        // Map de XP vindo do Ranking ou Analytics
        const xpMap: Record<string, { xp: number, nivel: string }> = {};

        if (rankingSync.status === "sucesso") {
          const arrayRanking = rankingSync.ranking || rankingSync.listaAlunos;
          if (arrayRanking && Array.isArray(arrayRanking)) {
            arrayRanking.forEach((a) => {
              const xpValue = "xpTotal" in a ? Number(a.xpTotal) : Number("xp" in a ? a.xp : 0);
              xpMap[String(a.matricula)] = {
                xp: isNaN(xpValue) ? 0 : xpValue,
                nivel: a.nivel || "Iniciante"
              };
            });
          }
        }

        const currentAlunosSnap = await dbAdmin.collection("alunos").get();
        const currentData: Record<string, FirebaseFirestore.DocumentData> = {};
        currentAlunosSnap.forEach(doc => { currentData[doc.id] = doc.data(); });

        const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];
        const matriculasNaPlanilha = new Set<string>();
        let atualizadosCount = 0;
        let transferidosCount = 0;

        for (const aluno of alunosList) {
          const mat = String(aluno.matricula).trim();
          if (!mat) continue;
          matriculasNaPlanilha.add(mat);

          const extra = xpMap[mat] || { xp: 0, nivel: "Iniciante" };
          const existing = currentData[mat] || {};

          const updatePayload: Record<string, unknown> = {
            matricula: mat,
            nome: aluno.nome || existing.nome || "",
            turma: aluno.turma || existing.turma || ""
          };

          // Se aluno estava marcado como Transferido e retornou na lista atualizada, reativa para Reserva/Ativo
          if (String(existing.statusTrilha || "").toLowerCase() === "transferido") {
            updatePayload.statusTrilha = "Reserva";
          }

          // Se a planilha tiver mais XP que o Firestore (ex: carga inicial), atualizamos
          if (extra.xp > Number(existing.xp || 0)) {
            updatePayload.xp = extra.xp;
            updatePayload.nivel = extra.nivel;
          }

          // Só gera senha provisória se não tiver nenhuma
          if (!existing.pinPix && !existing.senha) {
            updatePayload.pinPix = "erem" + mat.substring(0, 4);
          }

          const docRef = dbAdmin.collection("alunos").doc(mat);
          ops.push((b) => b.set(docRef, updatePayload, { merge: true }));
          atualizadosCount++;
        }

        // Etapa 8.4: Detectar alunos ausentes da lista atualizada da escola (Transferidos)
        const agoraTs = Date.now();
        for (const mat of Object.keys(currentData)) {
          if (mat === "1234567" || matriculasNaPlanilha.has(mat)) continue;
          const existing = currentData[mat];
          const statusLower = String(existing.statusTrilha || "").trim().toLowerCase();
          // Nunca altera Veterano formado ou quem já está Transferido
          if (statusLower === "veterano" || statusLower === "transferido") continue;

          const docRef = dbAdmin.collection("alunos").doc(mat);
          ops.push((b) =>
            b.update(docRef, {
              statusTrilha: "Transferido",
              dataTransferencia: agoraTs,
            })
          );
          transferidosCount++;
        }

        for (let i = 0; i < ops.length; i += 400) {
          const batch = dbAdmin.batch();
          ops.slice(i, i + 400).forEach((fn) => fn(batch));
          await batch.commit();
        }

        clearAllPortalCaches();
        invalidateAdminAlunosCache();
        await refreshAlunosAtivosSnapshot(dbAdmin);
        return NextResponse.json({
          status: "sucesso",
          mensagem: `Sincronização concluída! ${atualizadosCount} aluno(s) atualizados e ${transferidosCount} marcado(s) como Transferido(s).`
        });
      } else {
        return NextResponse.json({ status: "erro", mensagem: "Falha ao obter alunos da planilha." }, { status: 500 });
      }
    }

    // 1. Executar na fila serializada do Google Sheets (evita LockService concurrency errors)
    let result;

    if (requestAction === "login") {
      const usuarioDigitado = String(payload.usuario || "").trim().toLowerCase();
      const senhaDigitada = String(payload.senha || "").trim();

      const userSnap = await dbAdmin.collection("usuarios").doc(usuarioDigitado).get();
      if (userSnap.exists) {
        const userData = userSnap.data();
        if (userData?.senha === senhaDigitada) {
          const response = NextResponse.json({ status: "sucesso", nome: userData.nome });
          response.cookies.set("tutor_session", "active", {
            httpOnly: true, secure: process.env.NODE_ENV === "production",
            sameSite: "strict", maxAge: 60 * 60 * 12
          });
          return response;
        }
      }
      return NextResponse.json({ status: "erro", mensagem: "Usuário ou senha incorretos." });
    }

    else if (requestAction === "login_aluno") {
      const matriculaDigitada = String(payload.matricula || "").trim();
      const dataNascDigitada = String(payload.dataNasc || "").trim();

      const alunoSnap = await dbAdmin.collection("alunos").doc(matriculaDigitada).get();
      if (alunoSnap.exists) {
        const alunoData = alunoSnap.data();
        if (alunoData?.dataNasc === dataNascDigitada) {
          if (alunoData.statusTrilha === "Ativo" || alunoData.statusTrilha === "ativo") {
            return NextResponse.json({ status: "sucesso", nome: alunoData.nome, mensagem: "Login aprovado!" });
          } else {
            return NextResponse.json({ status: "erro", mensagem: "Aluno não está ativo no Trilha Tech." });
          }
        }
      }
      return NextResponse.json({ status: "erro", mensagem: "Matrícula ou data de nascimento incorreta." });
    }

    else if (requestAction === "recuperar_matricula") {
      const nomeDigitado = String(payload.nome || "").trim().toLowerCase();
      const dataNascDigitada = String(payload.dataNasc || "").trim();

      const alunosSnap = await dbAdmin.collection("alunos").where("dataNasc", "==", dataNascDigitada).get();
      let matriculaEncontrada = null;
      alunosSnap.forEach(doc => {
        const data = doc.data();
        if (data.nome.toLowerCase().includes(nomeDigitado)) {
          matriculaEncontrada = data.matricula;
        }
      });

      if (matriculaEncontrada) {
        return NextResponse.json({ status: "sucesso", matricula: matriculaEncontrada });
      }
      return NextResponse.json({ status: "erro", mensagem: "Nenhum aluno encontrado com esses dados." });
    }

    else if (requestAction === "salvar_atividade") {
      // Interceptação: Gravar e gerar ID diretamente no Firestore em O(1) via manifesto de cache
      let idAtiv = payload.idAtividadeEdit || payload.id || payload.idAtividade;

      if (!idAtiv) {
        idAtiv = await getNextAtividadeId(dbAdmin);
      }

      result = {
        status: "sucesso",
        idAtividade: idAtiv,
        mensagem: "Missão salva diretamente no Firestore!"
      };
    } else if (requestAction === "excluir_atividade") {
      const idAtiv = payload.idAtividadeEdit || payload.id || payload.idAtividade;
      result = {
        status: "sucesso",
        idAtividade: idAtiv,
        mensagem: "Missão excluída diretamente no Firestore!"
      };
    } else if (requestAction === "buscar_configuracoes") {
      const configuracoes = await loadFirestoreConfiguracoes(dbAdmin);
      result = { status: "sucesso", configuracoes };
    } else if (requestAction === "listar_alunos_godmode") {
      let alunos: Record<string, unknown>[] = [];
      const snapAlunos = await getAlunosAtivosSnapshot(dbAdmin);

      if (snapAlunos && snapAlunos.length > 0) {
        alunos = snapAlunos.map((a) => ({
          matricula: a.matricula as string,
          nome: (a.nome as string) || `Aluno ${a.matricula}`,
          turma: (a.turmaTrilha as string) || (a.turma as string) || "",
          turmaTrilha: (a.turmaTrilha as string) || "",
          statusTrilha: (a.statusTrilha as string) || "Ativo"
        }));
      } else {
        const snapshot = await dbAdmin.collection("alunos").where("statusTrilha", "in", ["ativo", "Ativo"]).get();
        alunos = snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            matricula: doc.id,
            nome: data.nome || `Aluno ${doc.id}`,
            turma: data.turmaTrilha || data.turma || "",
            turmaTrilha: data.turmaTrilha || "",
            statusTrilha: data.statusTrilha || "Ativo"
          };
        });
      }

      // Ordena por turma e depois alfabeticamente
      alunos.sort((a, b) => {
        const turmaA = String(a.turma);
        const turmaB = String(b.turma);
        if (turmaA < turmaB) return -1;
        if (turmaA > turmaB) return 1;
        return String(a.nome).localeCompare(String(b.nome));
      });
      result = { status: "sucesso", alunos };

    } else if (requestAction === "buscar_alunos_admin") {
      // Retorna os dados completos dos alunos para o painel de gerenciamento
      const cachedAdmin = getCachedAdminAlunos();
      if (cachedAdmin) {
        result = { status: "sucesso", alunos: cachedAdmin };
      } else {
        const snapshot = await dbAdmin.collection("alunos").get();
        const alunos: Record<string, unknown>[] = snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            matricula: doc.id,
            nome: data.nome || `Aluno ${doc.id}`,
            turma: data.turma || "",
            turmaTrilha: data.turmaTrilha || "",
            statusTrilha: data.statusTrilha || "Inativo",
            xp: Number(data.xp) || 0,
            xpGasto: Number(data.xpGasto) || 0,
            senha: data.pinPix || data.senha || "",
            email: data.email || "",
            dataNasc: data.dataNasc || data.dataNascimento || "",
            telefoneAluno: data.telefoneAluno || data.telefone || "",
            telefoneResponsavel: data.telefoneResponsavel || data.responsavel || "",
            obs: data.obs || data.observacoes || ""
          };
        });

        alunos.sort((a, b) => {
          const turmaA = String(a.turma);
          const turmaB = String(b.turma);
          const nomeA = String(a.nome);
          const nomeB = String(b.nome);
          if (turmaA < turmaB) return -1;
          if (turmaA > turmaB) return 1;
          return nomeA.localeCompare(nomeB);
        });

        setCachedAdminAlunos(alunos);
        result = { status: "sucesso", alunos };
      }
    } else if (requestAction === "atualizar_senha_aluno") {
      const mat = String(payload.matricula).trim();
      const novaSenha = payload.novaSenha !== undefined ? String(payload.novaSenha).trim() : "";
      if (mat) {
        await dbAdmin.collection("alunos").doc(mat).set({
          pinPix: novaSenha,
          senha: FieldValue.delete() // Remove the old senha field if it exists
        }, { merge: true });
        invalidatePortalCache(mat);
        result = { status: "sucesso", mensagem: "Senha atualizada com sucesso!" };
      } else {
        result = { status: "erro", mensagem: "Matrícula inválida." };
      }
    } else if (requestAction === "buscar_analytics_geral") {
      const cachedAnalytics = getCachedAnalyticsGeral();
      if (cachedAnalytics) {
        result = cachedAnalytics;
      } else {
        // Tenta buscar do Firestore cache (válido por 30 minutos)
        const cacheDoc = await dbAdmin.collection("cache").doc("analytics_geral").get();
        const agora = Date.now();
        if (cacheDoc.exists) {
          const cacheData = cacheDoc.data();
          if (cacheData && cacheData.timestamp && (agora - cacheData.timestamp < 30 * 60 * 1000) && !payload.forceRefresh) {
            setCachedAnalyticsGeral(cacheData.result);
            result = cacheData.result;
            return NextResponse.json(result);
          }
        }

        const alunosSnap = await dbAdmin.collection("alunos").where("statusTrilha", "in", ["ativo", "Ativo"]).get();
        const entregasSnap = await dbAdmin.collection("entregas").get();
        const freqSnap = await dbAdmin.collection("frequencia").get();
        const ativsSnap = await dbAdmin.collection("atividades").get();

        const missoesFeitasMap: Record<string, number> = {};
        const presencasMap: Record<string, number> = {};
        const totalAulasTurmaMap: Record<string, Set<string>> = {};

        const ativsLimites: Record<string, string> = {};
        ativsSnap.forEach(doc => { ativsLimites[doc.id] = doc.data().dataLimite; });

        entregasSnap.forEach(doc => {
          const e = doc.data();
          if (e.status === "Avaliado") {
            missoesFeitasMap[e.matricula] = (missoesFeitasMap[e.matricula] || 0) + 1;
          }
        });

        freqSnap.forEach(doc => {
          const f = doc.data();
          const turma = String(f.turma || "").trim();
          const mat = f.matricula;
          const dataFreq = f.data;
          if (turma && dataFreq) {
            if (!totalAulasTurmaMap[turma]) totalAulasTurmaMap[turma] = new Set();
            totalAulasTurmaMap[turma].add(dataFreq);
          }
          if (mat) {
            const isPresent = f.hora && f.hora !== "00:00:00" && f.hora !== "00:00" && f.hora !== "";
            if (isPresent || f.status?.toLowerCase() === "justificada" || f.status?.toLowerCase() === "j") {
              presencasMap[mat] = (presencasMap[mat] || 0) + 1;
            }
          }
        });

        let totalXpEscola = 0;
        const totalAlunos = alunosSnap.size;
        const listaAlunos: Array<{ matricula: string, nome: string, turma: string, xpTotal: number, nivel: string, avatar: string, missoesFeitas: number, presencas: number, fichasEstrela: number }> = [];
        const radarRisco: Array<{ matricula: string, nome: string, turma: string, telefone: string, taxaPresenca: number, missoesAtrasadas: number }> = [];

        alunosSnap.forEach(doc => {
          const data = doc.data();
          const mat = doc.id;
          const turma = data.turmaTrilha || data.turma || "";
          totalXpEscola += (Number(data.xp) || 0);

          const mf = missoesFeitasMap[mat] || 0;
          const pr = presencasMap[mat] || 0;
          const totalAulas = totalAulasTurmaMap[turma] ? totalAulasTurmaMap[turma].size : 0;
          const taxaPresenca = totalAulas === 0 ? 100 : Math.round((pr / totalAulas) * 100);

          const memorial = (data.memorialFormatura || {}) as { fotoUrl?: unknown };
          const avatarReal =
            extrairImagemUrl(memorial.fotoUrl) ||
            extrairImagemUrl(data.fotoUrl) ||
            extrairImagemUrl(data.avatar) ||
            extrairImagemUrl(data.avatarId) ||
            String(data.avatarId || "avatar-padrao");

          listaAlunos.push({
            matricula: mat,
            nome: data.nome || `Aluno ${mat}`,
            turma: turma,
            xpTotal: Number(data.xp) || 0,
            nivel: data.nivel || "Iniciante",
            avatar: avatarReal,
            missoesFeitas: mf,
            presencas: pr,
            fichasEstrela: 0
          });

          if (taxaPresenca < 70) {
            radarRisco.push({
              matricula: mat,
              nome: data.nome || `Aluno ${mat}`,
              turma: turma,
              telefone: data.telefone || "",
              taxaPresenca,
              missoesAtrasadas: 0 // Mock simples pois precisaria calcular cruzado
            });
          }
        });

        listaAlunos.sort((a, b) => b.xpTotal - a.xpTotal);
        radarRisco.sort((a, b) => a.taxaPresenca - b.taxaPresenca);
        result = { status: "sucesso", totalAlunos, totalXpEscola, volumePix: 0, alunos: listaAlunos, radarRisco };
        setCachedAnalyticsGeral(result);

        // Salva no Firestore cache (sem esperar para não travar a resposta)
        dbAdmin.collection("cache").doc("analytics_geral").set({
          timestamp: Date.now(),
          result
        }).catch(err => console.error("Erro ao salvar cache analytics", err));
      }
    } else if (requestAction === "buscar_ficha_360") {
      const mat = String(payload.matricula || "").trim();
      const doc = await dbAdmin.collection("alunos").doc(mat).get();
      if (!doc.exists) {
        result = { status: "erro", mensagem: "Aluno não encontrado." };
      } else {
        const data = doc.data() || {};
        const turma = data.turmaTrilha || data.turma || "";

        let cachedDates = getCachedClassDates(turma) as string[] | null;
        if (!cachedDates) {
          const metadataDoc = await dbAdmin.collection("metadata").doc("dias_aula_turmas").get();
          const metadata = metadataDoc.exists ? metadataDoc.data() || {} : {};
          if (Array.isArray(metadata[turma])) {
            cachedDates = metadata[turma];
          } else if (metadata.turmas && metadata.turmas[turma] && metadata.turmas[turma].dias_aula) {
            cachedDates = metadata.turmas[turma].dias_aula;
          } else {
            cachedDates = [];
          }
        }
        const totalAulas = (cachedDates as string[]).length;
        let totalPresencas = 0;
        let totalFaltas = 0;

        const freqSnap = await dbAdmin.collection("frequencia").where("matricula", "==", mat).get();

        freqSnap.forEach(fDoc => {
          const f = fDoc.data();
          const isPresent = f.hora && f.hora !== "00:00:00" && f.hora !== "00:00" && f.hora !== "";
          if (isPresent || f.status?.toLowerCase() === "justificada" || f.status?.toLowerCase() === "j") {
            totalPresencas++;
          }
        });

        totalFaltas = Math.max(0, totalAulas - totalPresencas);
        const taxaFreq = totalAulas === 0 ? 100 : Math.round((totalPresencas / totalAulas) * 100);

        const entregasSnap = await dbAdmin.collection("entregas").where("matricula", "==", mat).get();
        const historicoXP: Array<{ data: string, xp: number, descricao: string }> = [];
        entregasSnap.forEach(eDoc => {
          const e = eDoc.data();
          if (e.status === "Avaliado") {
            historicoXP.push({
              data: e.timestamp ? new Date(e.timestamp).toLocaleDateString("pt-BR") : "",
              xp: Number(e.xpGanho) || 0,
              descricao: e.idAtividade || "Atividade"
            });
          }
        });
        historicoXP.sort((a, b) => b.data.localeCompare(a.data)); // Simplificado

        const ficha = {
          dadosPessoais: { nome: data.nome, nascimento: data.dataNasc, email: data.email, turmaEscola: data.turma, telefone: data.telefone, responsavel: data.responsavel, obs: data.obs },
          xpTotal: Number(data.xp) || 0, nivel: data.nivel || "Iniciante", turmaProjeto: turma, statusProjeto: data.statusTrilha || "Ativo",
          historicoXP,
          frequencia: { taxa: taxaFreq, totalAulas, totalPresencas, totalFaltas }
        };
        result = { status: "sucesso", ficha };
      }
    } else if (requestAction === "login") {
      const usuarioDigitado = String(payload.usuario || "").trim().toLowerCase();
      const senhaDigitada = String(payload.senha || "").trim();

      const snapshot = await dbAdmin.collection("usuarios").where("usuario", "==", usuarioDigitado).where("senha", "==", senhaDigitada).get();
      if (!snapshot.empty) {
        const doc = snapshot.docs[0];
        result = {
          status: "sucesso",
          nome: doc.data().nome || "Tutor"
        };
      } else if (usuarioDigitado === "admin" && senhaDigitada === "administrador2026") {
        result = { status: "sucesso", nome: "Mário Renan" };
      } else if (usuarioDigitado === "secretaria" && senhaDigitada === "administrador2026") {
        result = { status: "sucesso", nome: "Secretaria" };
      } else if (usuarioDigitado === "mario" && senhaDigitada === process.env.TUTOR_TOKEN_SECRET) {
        // Fallback temporário para não perder acesso de jeito nenhum!
        result = { status: "sucesso", nome: "Mário Renan (Admin)" };
      } else {
        result = { status: "erro", mensagem: "Usuário ou senha incorretos." };
      }
    } else if (requestAction === "login_aluno") {
      const mat = String(payload.matricula || "").trim();
      const pwd = String(payload.dataNasc || "").trim();
      if (!mat || !pwd) {
        result = { status: "erro", mensagem: "Matrícula e Senha são obrigatórios." };
      } else {
        const doc = await dbAdmin.collection("alunos").doc(mat).get();
        if (!doc.exists) {
          result = { status: "erro", mensagem: "Matrícula não encontrada. Se tiver dúvidas procure o Tutor." };
        } else {
          const data = doc.data() || {};
          const statusAluno = String(data.statusTrilha || "").toLowerCase();
          if (statusAluno === "inativo" || statusAluno === "suspenso" || statusAluno === "bloqueado") {
            result = { status: "bloqueado", nome: data.nome || "Aluno" };
          } else {
            const hasCustomPwd = !!data.senha;
            let isValid = false;
            if (hasCustomPwd) {
              isValid = data.senha === pwd;
            } else {
              isValid = data.dataNasc === pwd;
            }
            if (isValid) {
              result = { status: "sucesso", aluno: { matricula: mat, ...data } };
            } else {
              result = { status: "erro", mensagem: "Data de nascimento ou senha incorretos." };
            }
          }
        }
      }
    } else if (requestAction === "buscar_entregas_atividade") {
      const idAtiv = String(payload.idAtividade || "").trim();
      if (!idAtiv) {
        result = { status: "erro", mensagem: "ID da atividade não fornecido." };
      } else {
        const entregasSnap = await dbAdmin.collection("entregas")
          .where(FieldPath.documentId(), ">=", `${idAtiv}-`)
          .where(FieldPath.documentId(), "<=", `${idAtiv}-\uf8ff`)
          .get();

        let alunosCache = (await getAlunosAtivosSnapshot(dbAdmin)) as Array<{ matricula: string, nome: string }> | null;
        if (!alunosCache) alunosCache = getCachedAdminAlunos() as Array<{ matricula: string, nome: string }> | null;
        if (!alunosCache) {
          const snapshot = await dbAdmin.collection("alunos").get();
          alunosCache = snapshot.docs.map(doc => ({ matricula: doc.id, nome: String(doc.data().nome || "") }));
          // O setCachedAdminAlunos não tem a tipagem exata exportada aqui, mas garantimos que funciona
          setCachedAdminAlunos(alunosCache as Array<{ matricula: string, nome: string, turma: string, statusTrilha: string, xp: number, xpGasto: number, senha: string }>);
        }
        const alunosMap: Record<string, string> = {};
        alunosCache.forEach(a => { alunosMap[a.matricula] = a.nome || "Aluno"; });

        const entregas: Array<{ idEntrega: string, matricula: string, nomeAluno: string, resposta: string, status: string, xpGanho: number, feedback: string, dataEnvio: number }> = [];
        entregasSnap.forEach(doc => {
          const e = doc.data();
          const mat = e.matricula || doc.id.replace(new RegExp(`^${idAtiv}-`), "") || "";
          entregas.push({
            idEntrega: doc.id,
            matricula: mat,
            nomeAluno: alunosMap[mat] || `Aluno ${mat}`,
            resposta: e.resposta || "",
            status: e.status || "Pendente",
            xpGanho: Number(e.xpGanho) || 0,
            feedback: e.feedback || "",
            dataEnvio: Number(e.timestamp || e.dataEnvio || 0)
          });
        });
        result = { status: "sucesso", entregas };
      }
    } else if (requestAction === "recuperar_matricula") {
      const nomeDigitado = String(payload.nome || "").trim().toLowerCase();
      const dataNasc = String(payload.dataNasc || "").trim();
      const alunosSnap = await dbAdmin.collection("alunos").get();
      let matriculaEncontrada = null;
      let nomeReal = "";
      alunosSnap.forEach(doc => {
        const a = doc.data();
        if (a.nome && String(a.nome).trim().toLowerCase() === nomeDigitado && a.dataNasc === dataNasc) {
          matriculaEncontrada = doc.id;
          nomeReal = a.nome;
        }
      });
      if (matriculaEncontrada) {
        result = { status: "sucesso", matricula: matriculaEncontrada, nomeReal };
      } else {
        result = { status: "erro", mensagem: "Aluno não encontrado. Verifique se o nome está exatamente igual ao cadastro da secretaria e a data de nascimento está correta." };
      }
    } else if (requestAction === "minha_frequencia") {
      const mat = String(payload.matricula || "").trim();
      const alunoSnap = await dbAdmin.collection("alunos").doc(mat).get();
      const turma = alunoSnap.data()?.turmaTrilha || alunoSnap.data()?.turma || "";

      let diasAula: string[] = [];
      if (turma) {
        const metaSnap = await dbAdmin.collection("metadata").doc("dias_aula_turmas").get();
        if (metaSnap.exists) {
          const metaData = metaSnap.data() || {};
          // Tenta a estrutura antiga (metaData.turmas[turma].dias_aula) e a nova estrutura (metaData[turma]) usada no checkin
          if (metaData.turmas && metaData.turmas[turma] && metaData.turmas[turma].dias_aula) {
            diasAula = metaData.turmas[turma].dias_aula;
          } else if (Array.isArray(metaData[turma])) {
            diasAula = metaData[turma];
          }
        }
      }

      const freqSnap = await dbAdmin.collection("frequencia").where("matricula", "==", mat).get();
      const freqMap: Record<string, { status?: string; xp?: number; justificativa?: string; id?: string; data?: string }> = {};
      freqSnap.forEach(doc => {
        const f = doc.data();
        if (f.data) freqMap[f.data] = f;
      });

      if (diasAula.length === 0 && turma) {
        // Fallback Avançado Otimizado: Usa cache de alunos e pega apenas até 5 alunos da turma para mapear os dias letais
        let alunosCache = getCachedAdminAlunos() as Array<{ matricula: string, nome: string, turmaTrilha?: string, turma?: string, statusTrilha?: string }> | null;
        if (!alunosCache) {
          const snapshot = await dbAdmin.collection("alunos").get();
          alunosCache = snapshot.docs.map((doc: QueryDocumentSnapshot) => {
            const data = doc.data();
            return {
              matricula: doc.id,
              nome: String(data.nome || ""),
              turmaTrilha: String(data.turmaTrilha || ""),
              turma: String(data.turma || ""),
              statusTrilha: String(data.statusTrilha || "")
            };
          });
          setCachedAdminAlunos(alunosCache);
        }

        const alunosDaTurma: string[] = [];
        for (const d of alunosCache) {
          const t = String(d.turmaTrilha || d.turma || "").trim();
          if (t === turma && String(d.statusTrilha || "").toLowerCase() === "ativo") {
            alunosDaTurma.push(d.matricula);
            if (alunosDaTurma.length >= 5) break; // 5 alunos já dão uma margem excelente para achar todos os dias
          }
        }

        const diasSet = new Set<string>();
        if (alunosDaTurma.length > 0) {
          const fallbackSnap = await dbAdmin.collection("frequencia").where("matricula", "in", alunosDaTurma).get();
          fallbackSnap.forEach((doc: QueryDocumentSnapshot) => {
            const f = doc.data();
            if (f.data && !doc.id.startsWith("BDAY")) diasSet.add(f.data);
          });
        }

        diasAula = Array.from(diasSet);
        if (diasAula.length > 0) {
          await dbAdmin.collection("metadata").doc("dias_aula_turmas").set({
            [turma]: diasAula
          }, { merge: true });
        }
      }
      if (diasAula.length === 0) {
        diasAula = Object.keys(freqMap);
      }

      const totalAulas = diasAula.length;
      let totalPresencas = 0;
      const historico: Array<{ data: string; status: string; xpGanho: number }> = [];

      diasAula.forEach(data => {
        const f = freqMap[data];
        if (f) {
          const st = String(f.status || "").toLowerCase().trim();
          let status = "P";
          if ((f.xp === 0 && f.justificativa) || String(f.id || "").startsWith("FALTA-") || st === "justificada" || st === "j") {
            status = "J";
          } else if (st === "falta" || st === "f") {
            status = "F";
          }

          if (status === "P" || status === "J") totalPresencas++;
          historico.push({
            data,
            status,
            xpGanho: f.xp || 0
          });
        } else {
          historico.push({
            data,
            status: "F",
            xpGanho: 0
          });
        }
      });
      historico.sort((a, b) => {
        const da = a.data.split("/");
        const db = b.data.split("/");
        if (da.length !== 3 || db.length !== 3) return 0;
        const ta = new Date(`${da[2]}-${da[1]}-${da[0]}`).getTime();
        const tb = new Date(`${db[2]}-${db[1]}-${db[0]}`).getTime();
        return tb - ta;
      });
      const totalFaltas = Math.max(0, totalAulas - totalPresencas);
      const taxa = totalAulas === 0 ? 100 : Math.round((totalPresencas / totalAulas) * 100);
      let mensagem = "Frequência excelente! Parabéns pela dedicação.";
      if (taxa < 75) mensagem = "Atenção: Você está em risco por faltas. Procure a gestão.";
      else if (taxa < 90) mensagem = "Sua frequência está boa, mas evite faltar nas próximas aulas.";
      result = { status: "sucesso", totalAulas, totalPresencas, totalFaltas, taxa, mensagem, historico };
    } else if (requestAction === "buscar_bilhetes_aluno") {
      const mat = String(payload.matricula || "").trim();
      const bilhetesSnap = await dbAdmin.collection("rifa_bilhetes").where("matricula", "==", mat).get();
      const bilhetes: Array<Record<string, string | number | boolean>> = [];
      bilhetesSnap.forEach(doc => bilhetes.push(doc.data() as Record<string, string | number | boolean>));
      bilhetes.sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
      result = { status: "sucesso", bilhetes };
    } else if (requestAction === "iniciar_pix") {
      const mat = String(payload.matricula || "").trim();
      const CONTA_MESTRE = "1234567";
      const ehMestre = (mat === CONTA_MESTRE);

      const configMapPix = await loadFirestoreConfiguracoes(dbAdmin);
      let limiteDiario = Number(configMapPix["LIMITE_PIX_DIARIO"]) || 50;

      const alunosSnap = await dbAdmin.collection("alunos").get();

      let temSenhaPix = false;
      let meuXpTotal = 0;
      const colegas: Array<{ matricula: string; nome: string }> = [];

      alunosSnap.forEach(doc => {
        const a = doc.data();
        const matriculaCorrente = doc.id;
        const status = String(a.statusTrilha || "").trim().toLowerCase();

        if (matriculaCorrente === mat) {
          meuXpTotal = (Number(a.xp) || 0) - (Number(a.xpGasto) || 0);
          const pinPixSalvo = String(a.pinPix || a.senha || "").trim();
          temSenhaPix = pinPixSalvo.length === 6 && /^\d+$/.test(pinPixSalvo);
        }

        if (matriculaCorrente !== mat && status === "ativo") {
          const t = String(a.turmaTrilha || a.turma || "").trim();
          const turmaCurta = t.split("-")[0].trim();
          colegas.push({ matricula: matriculaCorrente, nome: `${a.nome || "Aluno"} (${turmaCurta})` });
        }
      });

      colegas.sort((a, b) => a.nome.localeCompare(b.nome));

      let xpDoadoHoje = 0;
      let extratoPix: Array<{ id: string, mensagem: string, xp: number, tempo: number, tipo: string }> = [];
      const hojeObj = new Date();
      hojeObj.setHours(hojeObj.getHours() - 3); // BRT timezone approximation
      const y = hojeObj.getFullYear();
      const m = String(hojeObj.getMonth() + 1).padStart(2, '0');
      const d = String(hojeObj.getDate()).padStart(2, '0');
      const prefixoHoje = `PIX-${y}${m}${d}`;

      const entregasSnap = await dbAdmin.collection("entregas").where("matricula", "==", mat).get();
      entregasSnap.forEach(doc => {
        const e = doc.data();
        const id = doc.id;
        if (id.startsWith(prefixoHoje) && id.includes("-ENVIOU")) {
          xpDoadoHoje += Math.abs(Number(e.xpGanho) || 0);
        }
        if (id.includes("PIX-")) {
          const isEnvio = id.includes("-ENVIOU");
          const xpLido = Number(e.xpGanho) || 0;
          const timestampEnvio = Number(e.timestamp) || 0;
          extratoPix.push({
            id,
            mensagem: String(e.resposta || ""),
            xp: isEnvio ? -Math.abs(xpLido) : Math.abs(xpLido),
            tempo: timestampEnvio,
            tipo: isEnvio ? "ENVIOU" : "RECEBEU"
          });
        }
      });

      extratoPix.sort((a, b) => b.tempo - a.tempo);
      extratoPix = extratoPix.slice(0, 20);

      if (ehMestre) {
        limiteDiario = 999999;
        meuXpTotal = 999999;
      }

      result = { status: "sucesso", colegas, limiteDiario, xpDoadoHoje, temSenhaPix, meuXpTotal, extrato: extratoPix };

    } else if (requestAction === "criar_senha_pix") {
      const mat = String(payload.matricula || "").trim();
      const senha = String(payload.senha || "").trim();
      const alunoRef = dbAdmin.collection("alunos").doc(mat);
      const docSnap = await alunoRef.get();
      if (docSnap.exists) {
        await alunoRef.update({ pinPix: senha });
        result = { status: "sucesso" };
      } else {
        result = { status: "erro", mensagem: "Aluno não encontrado." };
      }
    } else if (requestAction === "transferir_xp") {
      const matOrigem = String(payload.matriculaOrigem || "").trim();
      const matDestino = String(payload.matriculaDestino || "").trim();
      const senhaDigitada = String(payload.senha || "").trim();
      const quantidade = Number(payload.quantidade) || 0;
      const motivo = String(payload.motivo || "").trim();
      const CONTA_MESTRE = "1234567";
      const ehMestre = (matOrigem === CONTA_MESTRE);

      if (quantidade <= 0) {
        result = { status: "erro", mensagem: "Quantidade inválida." };
      } else {
        const configMapTransf = await loadFirestoreConfiguracoes(dbAdmin);
        const limiteDiario = Number(configMapTransf["LIMITE_PIX_DIARIO"]) || 50;

        const alunosSnap = await dbAdmin.collection("alunos").where("__name__", "in", [matOrigem, matDestino]).get();
        let origemDoc: QueryDocumentSnapshot | null = null, destinoDoc: QueryDocumentSnapshot | null = null;
        alunosSnap.forEach(doc => {
          if (doc.id === matOrigem) origemDoc = doc;
          if (doc.id === matDestino) destinoDoc = doc;
        });

        if (!origemDoc || !destinoDoc) {
          result = { status: "erro", mensagem: "Contas não encontradas." };
        } else {
          const oData = (origemDoc as QueryDocumentSnapshot).data();
          const dData = (destinoDoc as QueryDocumentSnapshot).data();
          const statusOrigem = String(oData.statusTrilha || "").trim().toLowerCase();
          const statusDestino = String(dData.statusTrilha || "").trim().toLowerCase();
          const bloqueioPixOrigem = String(oData.bloqueioPix || "").trim().toLowerCase();
          const senhaReal = String(oData.pinPix || oData.senha || "").trim();
          const xpOrigem = (Number(oData.xp) || 0) - (Number(oData.xpGasto) || 0);

          if (statusOrigem !== "ativo") result = { status: "erro", mensagem: "Apenas alunos ativos podem enviar Pix de XP." };
          else if (statusDestino !== "ativo") result = { status: "erro", mensagem: "Apenas alunos ativos podem receber Pix de XP." };
          else if (bloqueioPixOrigem === "sim") result = { status: "erro", mensagem: "Você está bloqueado de enviar Pix de XP no painel." };
          else if (senhaDigitada !== senhaReal) result = { status: "erro", mensagem: "Senha PIN incorreta." };
          else if (!ehMestre && xpOrigem < quantidade) result = { status: "erro", mensagem: "Você não tem XP suficiente." };
          else {
            let xpRecebidoHojeDestino = 0;
            let xpEnviadoSemana = 0;
            let temBloqueio = false;
            let dataBloqueio = "";
            let xpDoadoHoje = 0;

            const agoraTime = new Date().getTime();
            const hojeObj = new Date();
            hojeObj.setHours(hojeObj.getHours() - 3);
            const y = hojeObj.getFullYear();
            const m = String(hojeObj.getMonth() + 1).padStart(2, '0');
            const d = String(hojeObj.getDate()).padStart(2, '0');
            const prefixoHoje = `PIX-${y}${m}${d}`;
            const seteDiasAtras = agoraTime - (7 * 24 * 60 * 60 * 1000);

            const entregasSnap = await dbAdmin.collection("entregas").where("matricula", "in", [matOrigem, matDestino]).get();
            entregasSnap.forEach(doc => {
              const e = doc.data();
              const id = doc.id;
              const tstamp = Number(e.timestamp) || 0;
              const desc = String(e.resposta || "");
              const xpLido = Number(e.xpGanho) || 0;

              if (id === `BLOCK-${matOrigem}-${matDestino}` && agoraTime < tstamp) {
                temBloqueio = true;
                const d = new Date(tstamp);
                d.setHours(d.getHours() - 3);
                dataBloqueio = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              }
              if (e.matricula === matDestino && id.startsWith(prefixoHoje) && id.includes("-RECEBEU")) {
                xpRecebidoHojeDestino += Math.abs(xpLido);
              }
              if (e.matricula === matOrigem && id.includes("-ENVIOU") && tstamp >= seteDiasAtras) {
                if (desc.includes(`Enviou para ${matDestino}:`)) xpEnviadoSemana += Math.abs(xpLido);
              }
              if (e.matricula === matOrigem && id.startsWith(prefixoHoje) && id.includes("-ENVIOU")) {
                xpDoadoHoje += Math.abs(xpLido);
              }
            });

            if (!ehMestre && temBloqueio) {
              result = { status: "erro", mensagem: `🔒 Você está bloqueado de enviar XP para este colega até ${dataBloqueio}.` };
            } else if (!ehMestre && (xpDoadoHoje + quantidade > limiteDiario)) {
              result = { status: "erro", mensagem: `Limite global excedido! Você só pode doar mais ${limiteDiario - xpDoadoHoje} XP hoje.` };
            } else if (!ehMestre && (xpRecebidoHojeDestino + quantidade > 50)) {
              result = { status: "erro", mensagem: "🔒 O colega de destino já atingiu o limite de receber 50 XP por dia." };
            } else {
              const batch = dbAdmin.batch();
              if (!ehMestre && xpEnviadoSemana + quantidade > 100) {
                const expira = agoraTime + (7 * 24 * 60 * 60 * 1000);
                const blockId = `BLOCK-${matOrigem}-${matDestino}`;
                batch.set(dbAdmin.collection("entregas").doc(blockId), {
                  id: blockId, matricula: matOrigem, idAtividade: "PIX-BLOCK", resposta: matDestino, status: "Bloqueado", xpGanho: 0, timestamp: expira
                });
                await batch.commit();
                result = { status: "erro", mensagem: "🚨 Você foi bloqueado de transferir para este colega por 7 dias!" };
              } else {
                if (!ehMestre) {
                  batch.update((origemDoc as QueryDocumentSnapshot).ref, { xpRanking: (Number(oData.xpRanking) || 0) - quantidade });
                }
                batch.update((destinoDoc as QueryDocumentSnapshot).ref, { xpRanking: (Number(dData.xpRanking) || 0) + quantidade });

                const idBase = `${prefixoHoje}-${agoraTime}`;
                batch.set(dbAdmin.collection("entregas").doc(`${idBase}-ENVIOU`), {
                  id: `${idBase}-ENVIOU`, matricula: matOrigem, idAtividade: "PIX-XP", resposta: `Enviou para ${matDestino}: ${motivo}`, status: "Avaliado", xpGanho: -quantidade, timestamp: agoraTime
                });
                batch.set(dbAdmin.collection("entregas").doc(`${idBase}-RECEBEU`), {
                  id: `${idBase}-RECEBEU`, matricula: matDestino, idAtividade: "PIX-XP", resposta: `Recebeu de ${matOrigem}: ${motivo}`, status: "Avaliado", xpGanho: quantidade, timestamp: agoraTime
                });

                const regrasPix = await loadRegrasCiclos(dbAdmin);
                if (regrasPix.gamificacao?.pixContaRanking) {
                  const { semanaKey, mesKey } = getRankingKeys(new Date(agoraTime));
                  const rankSemanaRef = dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`);
                  const rankMesRef = dbAdmin.collection("estatisticas").doc(`ranking_mensal_${mesKey}`);

                  const updatesSemana: Record<string, unknown> = {
                    [`alunos.${matDestino}.xpNormal`]: FieldValue.increment(quantidade),
                    [`alunos.${matDestino}.ultimoEnvio`]: agoraTime
                  };
                  const updatesMes: Record<string, unknown> = {
                    [`alunos.${matDestino}.xpNormal`]: FieldValue.increment(quantidade),
                    [`alunos.${matDestino}.ultimoEnvio`]: agoraTime
                  };

                  if (!ehMestre) {
                    updatesSemana[`alunos.${matOrigem}.xpNormal`] = FieldValue.increment(-quantidade);
                    updatesSemana[`alunos.${matOrigem}.ultimoEnvio`] = agoraTime;
                    updatesMes[`alunos.${matOrigem}.xpNormal`] = FieldValue.increment(-quantidade);
                    updatesMes[`alunos.${matOrigem}.ultimoEnvio`] = agoraTime;
                  }

                  batch.set(rankSemanaRef, updatesSemana, { merge: true });
                  batch.set(rankMesRef, updatesMes, { merge: true });
                }

                await batch.commit();
                result = { status: "sucesso" };
              }
            }
          }
        }
      }
    } else if (requestAction === "coroar_elite") {
      const matriculaNova = String(payload.matricula || "").trim();
      const tipoPlaca = String(payload.tipoPlaca || ""); // Ex: "Elite Ouro"

      const dataHoje = new Date();
      const nomeMes = dataHoje.toLocaleString('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' });
      const tituloLegado = `Desbloqueou: 🏅 Legado ${tipoPlaca.replace("Elite ", "")} (${nomeMes})`;

      const batch = dbAdmin.batch();

      // 1. Remover a placa do dono anterior
      const entregasSnap = await dbAdmin.collection("entregas").where("idAtividade", "==", "CONQUISTA-BADGE").where("resposta", "==", `Desbloqueou: ${tipoPlaca}`).get();

      entregasSnap.forEach(doc => {
        batch.update(doc.ref, { resposta: tituloLegado });
        const oldMat = doc.data().matricula;
        if (oldMat && oldMat !== matriculaNova) {
          batch.set(dbAdmin.collection("portal_views").doc(oldMat), {
            badges: FieldValue.arrayRemove(tipoPlaca)
          }, { merge: true });
        }
      });

      // 2. Transformar placas ativas antigas DO NOVO DONO em Legado
      const entregasAntigasSnap = await dbAdmin.collection("entregas")
        .where("matricula", "==", matriculaNova)
        .where("idAtividade", "==", "CONQUISTA-BADGE")
        .get();

      entregasAntigasSnap.forEach(doc => {
        const resp = String(doc.data().resposta || "");
        if (resp === "Desbloqueou: Elite Ouro" && tipoPlaca !== "Elite Ouro") {
          batch.update(doc.ref, { resposta: `Desbloqueou: 🏅 Legado Ouro (${nomeMes})` });
        } else if (resp === "Desbloqueou: Elite Prata" && tipoPlaca !== "Elite Prata") {
          batch.update(doc.ref, { resposta: `Desbloqueou: 🏅 Legado Prata (${nomeMes})` });
        } else if (resp === "Desbloqueou: Elite Bronze" && tipoPlaca !== "Elite Bronze") {
          batch.update(doc.ref, { resposta: `Desbloqueou: 🏅 Legado Bronze (${nomeMes})` });
        }
      });

      // 3. Dar a nova placa no histórico
      const newId = `BADGE-VIP-${dataHoje.getTime()}`;
      const novaRef = dbAdmin.collection("entregas").doc(newId);
      batch.set(novaRef, {
        id: newId,
        matricula: matriculaNova,
        idAtividade: "CONQUISTA-BADGE",
        resposta: `Desbloqueou: ${tipoPlaca}`,
        status: "Avaliado",
        xpGanho: 0,
        timestamp: dataHoje.getTime(),
        feedback: `token-${newId}`
      });

      // 4. Limpar outras placas VIP do portal_views do novo dono e adicionar a nova
      const portalRef = dbAdmin.collection("portal_views").doc(matriculaNova);
      const portalDoc = await portalRef.get();
      let badgesAtuais: string[] = [];
      if (portalDoc.exists) {
        badgesAtuais = portalDoc.data()?.badges || [];
      }

      badgesAtuais = badgesAtuais.filter((b: string) => !["Elite Ouro", "Elite Prata", "Elite Bronze"].includes(b));

      if (!badgesAtuais.includes(tipoPlaca)) {
        badgesAtuais.push(tipoPlaca);
      }

      batch.set(portalRef, {
        badges: badgesAtuais
      }, { merge: true });

      await batch.commit();
      result = { status: "sucesso", mensagem: `${tipoPlaca} transferida com sucesso para o novo Campeão!` };

    } else if (requestAction === "sortear_rifa") {
      const TOKEN_SEGURANCA = "TrilhaTech_Seguranca_Total_2026";
      if (payload.token !== TOKEN_SEGURANCA) {
        result = { status: "erro", mensagem: "Acesso Negado. Credenciais inválidas." };
      } else {
        const turmaSorteio = String(payload.turma || "").trim();
        let query: FirebaseFirestore.Query = dbAdmin.collection("rifa_bilhetes").where("status", "==", "ATIVO");

        if (turmaSorteio && turmaSorteio !== "Todas" && turmaSorteio !== "Todas as Turmas") {
          query = query.where("turma", "==", turmaSorteio);
        }

        const rifasSnap = await query.get();

        const bilhetesValidos: Array<{ id: string, nomeAluno?: string, nome?: string, matricula: string }> = [];
        rifasSnap.forEach(doc => bilhetesValidos.push({ id: doc.id, ...(doc.data() as { nomeAluno?: string, nome?: string, matricula: string }) }));

        if (bilhetesValidos.length === 0) {
          result = { status: "erro", mensagem: "Nenhum bilhete ativo encontrado nesta turma!" };
        } else {
          const vencedor = bilhetesValidos[Math.floor(Math.random() * bilhetesValidos.length)];
          await dbAdmin.collection("rifa_bilhetes").doc(vencedor.id).update({ status: "SORTEADO_GANHADOR" });
          result = { status: "sucesso", ganhador: { nome: vencedor.nomeAluno || vencedor.nome, matricula: vencedor.matricula, bilhete: vencedor.id } };
        }
      }
    } else if (requestAction === "verificar_regras_fechamento") {
      const br = getDataBrasilia(new Date());
      const mesDezembro = br.mes === 12;

      // 2. Check Sorteio no ano atual
      const anoAtualStr = String(br.ano);
      const rifasSnap = await dbAdmin.collection("rifa_bilhetes")
        .where("status", "==", "SORTEADO_GANHADOR")
        .get();

      let sorteioRealizado = false;
      rifasSnap.forEach((doc: QueryDocumentSnapshot) => {
        const d = doc.data();
        if (d.timestamp) {
          const dSorteio = new Date(Number(d.timestamp));
          if (String(dSorteio.getFullYear()) === anoAtualStr) {
            sorteioRealizado = true;
          }
        }
      });

      // 3. Check Módulos (Verifica se os módulos em controle_modulos já foram encerrados)
      const modulosSnap = await dbAdmin.collection("controle_modulos").get();
      let modulosAbertosCount = 0;
      modulosSnap.forEach((doc: QueryDocumentSnapshot) => {
        const st = String(doc.data()?.status || doc.data()?.statusMod || "Aberto").trim().toLowerCase();
        if (st === "aberto" || st.includes("recupera")) {
          modulosAbertosCount++;
        }
      });
      const modulosEncerrados = modulosAbertosCount === 0;

      result = {
        status: "sucesso",
        regras: {
          mesDezembro,
          sorteioRealizado,
          modulosEncerrados,
          missaoPendenteCount: modulosAbertosCount
        }
      };

    } else if (requestAction === "encerrar_ciclo") {
      const senhaFornecida = String(payload.senhaSeguranca || "").trim();
      const TUTOR_PASS = process.env.TUTOR_TOKEN_SECRET || "123456";

      if (senhaFornecida !== TUTOR_PASS && payload.token !== TUTOR_PASS) {
        result = { status: "erro", mensagem: "Senha de segurança incorreta." };
      } else {
        const cfgGeral = (await loadFirestoreConfiguracoes(dbAdmin)) as Record<string, unknown> | null;
        const formandos = Array.isArray(payload.formandos) ? (payload.formandos as string[]) : [];
        const anoAtual = Number(cfgGeral?.ANO_LETIVO_ATUAL) || new Date().getFullYear();

        if (Number(cfgGeral?.ULTIMO_ANO_ENCERRADO) === anoAtual) {
          result = {
            status: "erro",
            mensagem: `O Ciclo Letivo ${anoAtual} já foi encerrado anteriormente.`,
          };
        } else {
        const agoraTs = Date.now();

        // Congela o snapshot oficial da Retrospectiva (Wrapped) antes da virada de ano/zeramento de XP
        await gerarHallStatsTemporada(anoAtual);

        // Congela também o Ranking Geral Oficial definitivo do ano (Ativos + Veteranos do ano)
        const snapRankAno = await dbAdmin
          .collection("alunos")
          .where("statusTrilha", "in", ["ativo", "Ativo", "veterano", "Veterano"])
          .get();

        const listaSnapshotRanking: Array<{
          matricula: string;
          nome: string;
          turma: string;
          nivel: string;
          avatar: string;
          xp: number;
          xpCalculado: number;
          ultimoEnvio: number;
          posicao: number;
        }> = [];

        snapRankAno.forEach((rDoc: QueryDocumentSnapshot) => {
          const mat = rDoc.id;
          if (mat === "1234567") return;
          const rData = rDoc.data();
          const mem = (rData.memorialFormatura || {}) as {
            anoFormacao?: number;
            xpFinal?: number;
            nivelFinal?: string;
            fotoUrl?: unknown;
          };
          const stLower = String(rData.statusTrilha || "").trim().toLowerCase();
          const isVet = stLower === "veterano";
          if (isVet && Number(mem.anoFormacao) && Number(mem.anoFormacao) !== anoAtual) {
            return;
          }
          const xpFinalAno = isVet && Number(mem.xpFinal) > 0 ? Number(mem.xpFinal) : Number(rData.xp) || 0;
          const nivelFinalAno = isVet ? String(mem.nivelFinal || rData.nivel || "Iniciante") : String(rData.nivel || "Iniciante");
          const urlAvatar = extrairImagemUrl(mem.fotoUrl) || extrairImagemUrl(rData.fotoUrl) || extrairImagemUrl(rData.avatar);
          const avatarSeguro = urlAvatar && !urlAvatar.startsWith("data:") ? urlAvatar : "avatar-padrao";

          listaSnapshotRanking.push({
            matricula: mat,
            nome: String(rData.nome || `Aluno ${mat}`),
            turma: String(rData.turmaTrilha || rData.turma || ""),
            nivel: nivelFinalAno,
            avatar: avatarSeguro,
            xp: xpFinalAno,
            xpCalculado: xpFinalAno,
            ultimoEnvio: Number(rData.lastUpdated) || 9999999999999,
            posicao: 0,
          });
        });

        listaSnapshotRanking.sort((a, b) =>
          b.xpCalculado !== a.xpCalculado ? b.xpCalculado - a.xpCalculado : a.ultimoEnvio - b.ultimoEnvio
        );
        const rankingCongelado = listaSnapshotRanking.map((item, idx) => ({ ...item, posicao: idx + 1 }));
        await dbAdmin.collection("estatisticas").doc(`ranking_geral_${anoAtual}`).set({
          ano: anoAtual,
          congeladoEm: agoraTs,
          ranking: rankingCongelado,
        });

        // Helper para commit seguro respeitando o limite de 500 ops/batch do Firestore
        const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

        // 1. Buscar alunos ativos e em reserva para virada de ano
        const snapAlunos = await dbAdmin
          .collection("alunos")
          .where("statusTrilha", "in", ["ativo", "Ativo", "reserva", "Reserva"])
          .get();

        let totalVeteranos = 0;
        let totalPromovidos = 0;

        snapAlunos.forEach((doc: QueryDocumentSnapshot) => {
          const data = doc.data();
          const mat = doc.id;
          if (mat === "1234567") return; // Protege a conta mestre de testes do Tutor
          const statusAtualLower = String(data.statusTrilha || "").trim().toLowerCase();
          const isAtivo = statusAtualLower === "ativo";
          const xpAtual = Number(data.xp) || 0;
          const nivelAtual = String(data.nivel || "Iniciante");

          // Snapshot do XP do ano
          const historicoItem = {
            ano: anoAtual,
            xp: xpAtual,
            nivel: nivelAtual,
          };

          // Elegibilidade estrita: APENAS inscritos ativos podem virar Veteranos
          const isFormando = isAtivo && formandos.includes(mat);

          if (isFormando) {
            totalVeteranos++;
            const memorialAtual = (data.memorialFormatura as Record<string, unknown> | undefined) || {};
            const memorialCongelado = {
              ...memorialAtual,
              anoFormacao: Number(memorialAtual.anoFormacao) || anoAtual,
              xpFinal: Number(memorialAtual.xpFinal) > 0 ? Number(memorialAtual.xpFinal) : xpAtual,
              nivelFinal: String(memorialAtual.nivelFinal || nivelAtual),
              dataGraduacao: Number(memorialAtual.dataGraduacao) || agoraTs,
            };

            ops.push((b) => {
              b.update(doc.ref, {
                historicoAnual: FieldValue.arrayUnion(historicoItem),
                memorialFormatura: memorialCongelado,
                badgesPermanentes: FieldValue.arrayUnion("perm_veterano"),
                xp: 0,
                xpGasto: 0,
                nivel: "Iniciante",
                statusTrilha: "Veterano",
              });
              b.set(
                dbAdmin.collection("portal_views").doc(mat),
                {
                  xpTotal: 0,
                  xpGasto: 0,
                  saldoCarteira: 0,
                  nivel: "Iniciante",
                  statusTrilha: "Veterano",
                  entregasMap: {},
                  extratoPix: [],
                  badgesPermanentes: FieldValue.arrayUnion("perm_veterano"),
                  lastUpdated: agoraTs,
                },
                { merge: true }
              );
            });
          } else {
            // Continuante (1º Ano → 2º Ano): promove turma, zera XP e badges sazonais, mantém certificados e badge permanente
            const turmaTrilhaAtual = String(data.turmaTrilha || data.turma || "");
            const turmaGeralAtual = String(data.turma || "");
            const isPrimeiroAno =
              turmaTrilhaAtual.includes("1º") ||
              turmaTrilhaAtual.includes("1 ANO") ||
              turmaGeralAtual.includes("1º");

            const novaTurmaTrilha = isPrimeiroAno ? "Turma 2 - 2º Ano" : turmaTrilhaAtual;
            const novaTurmaGeral = turmaGeralAtual.includes("1º")
              ? turmaGeralAtual.replace(/1º/g, "2º")
              : turmaGeralAtual;

            if (isPrimeiroAno) totalPromovidos++;

            ops.push((b) => {
              b.update(doc.ref, {
                historicoAnual: FieldValue.arrayUnion(historicoItem),
                badgesPermanentes: FieldValue.arrayUnion("perm_pioneiro"),
                badgesResgatadas: [],
                turmaTrilha: novaTurmaTrilha,
                turma: novaTurmaGeral,
                xp: 0,
                xpGasto: 0,
                nivel: "Iniciante",
                statusTrilha: isAtivo ? "Ativo" : String(data.statusTrilha || "Reserva"),
              });
              b.set(
                dbAdmin.collection("portal_views").doc(mat),
                {
                  xpTotal: 0,
                  xpGasto: 0,
                  saldoCarteira: 0,
                  nivel: "Iniciante",
                  turma: novaTurmaGeral,
                  turmaTrilha: novaTurmaTrilha,
                  entregasMap: {},
                  extratoPix: [],
                  badgesResgatadas: [],
                  badgesPermanentes: FieldValue.arrayUnion("perm_pioneiro"),
                  lastUpdated: agoraTs,
                },
                { merge: true }
              );
            });
          }
        });

        // 1.5. Marcar alunos do 3º Ano escolar (que não são Veteranos do TrilhaTech) como Egresso EM
        const snapTerceiro = await dbAdmin
          .collection("alunos")
          .where("statusTrilha", "in", ["Não Inscrito", "nao inscrito", "Desistente", "desistente", "Inativo", "inativo"])
          .get();

        let totalEgressosEM = 0;
        snapTerceiro.forEach((doc: QueryDocumentSnapshot) => {
          const d = doc.data();
          const tLower = String(d.turma || "").toLowerCase();
          if (tLower.includes("3º") || tLower.includes("3 ano") || tLower.includes("terceiro")) {
            totalEgressosEM++;
            ops.push((b) =>
              b.update(doc.ref, {
                statusTrilha: "Egresso EM",
                dataEgresso: agoraTs,
              })
            );
          }
        });

        // 2. Arquivar atividades do ano letivo encerrado (mantém histórico para quem cursou, oculta para novas turmas)
        const snapAtivs = await dbAdmin.collection("atividades").get();
        snapAtivs.forEach((ativDoc: QueryDocumentSnapshot) => {
          const aData = ativDoc.data();
          if (aData.arquivadaCiclo !== true) {
            ops.push((b) => {
              b.update(ativDoc.ref, {
                anoLetivo: Number(aData.anoLetivo) || anoAtual,
                arquivadaCiclo: true,
              });
            });
          }
        });

        // Executar todas as operações em lotes seguros de até 400 escritas
        for (let i = 0; i < ops.length; i += 400) {
          const batch = dbAdmin.batch();
          const slice = ops.slice(i, i + 400);
          slice.forEach((fn) => fn(batch));
          await batch.commit();
        }

        // Atualizar ano letivo oficial e pausar ciclos semanais/mensais automaticamente nas férias
        // (O tutor pode reativar manualmente a qualquer momento em Configurações -> Ciclos)
        await dbAdmin.collection("configuracoes").doc("geral").set(
          {
            ANO_LETIVO_ATUAL: anoAtual + 1,
          },
          { merge: true }
        );

        await dbAdmin.collection("configuracoes").doc("geral").set(
          { ULTIMO_ANO_ENCERRADO: anoAtual },
          { merge: true }
        );

        await dbAdmin.collection("configuracoes").doc("REGRAS_CICLOS").set(
          {
            semanal: { ativo: false },
            mensal: { ativo: false },
          },
          { merge: true }
        );

        clearAllPortalCaches();
        invalidateRankingCache();
        invalidateAdminAlunosCache();
        invalidateVeteranosCache();
        invalidateConfigCache();
        invalidateRegrasCiclosCache();
        await Promise.all([
          refreshAlunosAtivosSnapshot(dbAdmin),
          refreshFirestoreCacheAtividades(dbAdmin),
        ]);

        result = {
          status: "sucesso",
          mensagem: `Ciclo Letivo ${anoAtual} encerrado! ${totalVeteranos} veterano(s) graduado(s), ${totalPromovidos} aluno(s) promovido(s) ao 2º Ano e atividades arquivadas.`,
        };
        }
      }
    } else if (["avaliar_entrega", "reverter_entrega", "excluir_entrega", "injetar_xp_manual", "atualizar_senha_checkin", "toggle_modo_reposicao", "salvar_configuracoes", "toggle_gabarito", "salvar_gabaritos_lote", "justificar_falta", "resgatar_badge", "resgatar_aniversario", "confirmar_whatsapp", "cadastrar_aluno", "salvar_aluno", "inscrever_trilhatech", "mudar_status_trilhatech", "atualizar_contatos_aluno", "excluir_dia_letivo", "salvar_regras_ciclos", "buscar_regras_ciclos", "fechar_ciclo_manual", "estornar_ciclo", "listar_historico_ciclos"].includes(requestAction)) {
      const ACOES_XP_BLOQUEADAS_CONGELADO = new Set([
        "avaliar_entrega",
        "injetar_xp_manual",
        "resgatar_badge",
        "resgatar_aniversario",
        "confirmar_whatsapp",
        "fechar_ciclo_manual",
      ]);
      if (ACOES_XP_BLOQUEADAS_CONGELADO.has(String(requestAction)) && (await isRankingCongelado())) {
        return NextResponse.json(
          {
            status: "erro",
            mensagem:
              "🔒 Ranking Geral congelado: ações de injeção de XP ou fechamento de ciclo estão bloqueadas após o encerramento. Desative em Configurações > Automação de Ciclos para reabrir.",
          },
          { status: 403 }
        );
      }
      // FASE 4: Bypass total da planilha para escritas lentas.
      // Simula o sucesso para forçar a execução do bloco de gravação local no Firestore logo abaixo.
      result = { status: "sucesso", mensagem: "Sincronizado via Firestore nativo (Bypass)" };
    } else {
      const sheetsResponse = await fetchSheetsQueued(GOOGLE_API_URL, payload);
      const sheetsText = await sheetsResponse.text();
      try {
        result = JSON.parse(sheetsText);
      } catch {
        console.error("[Google Script HTML Error]", sheetsText.substring(0, 500));
        throw new Error(`A API do Google falhou ao retornar JSON (retornou HTML). A ação pode ter sido concluída parcialmente. Sincronize o AVA para confirmar.`);
      }
    }

    // Se for login e teve sucesso, cria a sessão!
    if (requestAction === "login" && result.status === "sucesso") {
      const response = NextResponse.json(result);
      response.cookies.set("tutor_session", "active", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7 // 7 dias
      });
      return response;
    }

    // 2. Se for sucesso, e for uma ação de escrita/sincronização do tutor, rodar a escrita local no Firestore
    const ACTIONS_TO_SYNC = [
      "salvar_atividade", "excluir_atividade", "avaliar_entrega", "reverter_entrega", "excluir_entrega",
      "injetar_xp_manual", "atualizar_senha_checkin", "toggle_modo_reposicao",
      "salvar_configuracoes", "toggle_gabarito", "salvar_gabaritos_lote",
      "justificar_falta",
      "resgatar_badge", "resgatar_aniversario", "confirmar_whatsapp",
      "cadastrar_aluno", "salvar_aluno", "inscrever_trilhatech", "mudar_status_trilhatech", "atualizar_contatos_aluno", "excluir_dia_letivo"
    ];

    if (result.status === "sucesso" && ACTIONS_TO_SYNC.includes(String(payload.action))) {
      invalidateAdminAlunosCache(); // Limpa o cache das tabelas administrativas do Painel

      let idAtiv = (result.idAtividade || payload.idAtividadeEdit || payload.id) as string | undefined;
      if (!idAtiv && result.mensagem) {
        const match = String(result.mensagem).match(/ATIV-\d+/);
        if (match) idAtiv = match[0];
      }

      const action = payload.action;

      if (action === "salvar_atividade") {
        const ativ = payload;
        const id = String(idAtiv || "").trim();
        if (id) {
          await dbAdmin.collection("atividades").doc(id).set({
            id,
            titulo: String(ativ.titulo || ""),
            descricao: String(ativ.descricao || ""),
            dataLimite: ativ.dataLimite ? String(ativ.dataLimite) : Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()),
            xp: Number(ativ.xp) || 0,
            turmaAlvo: String(ativ.turmaAlvo || "Todas").trim(),
            tipo: String(ativ.tipo || "Projeto").trim(),
            opcaoA: String(ativ.opcaoA || ""),
            opcaoB: String(ativ.opcaoB || ""),
            opcaoC: String(ativ.opcaoC || ""),
            opcaoD: String(ativ.opcaoD || ""),
            respostaCorreta: String(ativ.respostaCorreta || ""),
            linkClassroom: String(ativ.linkClassroom || ""),
            statusPublicacao: String(ativ.statusPublicacao || "Publicada").trim(),
            imageUrl: String(ativ.imageUrl || ativ.imagemUrl || ""),
            modulo: String(ativ.modulo || "Geral").trim(),
            gabarito: String(ativ.gabarito || ""),
            gabaritoLiberado: ativ.gabaritoLiberado === true || String(ativ.gabaritoLiberado).toLowerCase() === "true",
            ...(ativ.resolucaoTyping !== undefined ? { resolucaoTyping: String(ativ.resolucaoTyping || "") } : {}),
            ...(ativ.limiteTempoTyping !== undefined ? { limiteTempoTyping: Number(ativ.limiteTempoTyping) || 0 } : {})
          }, { merge: true });
          invalidateRankingCache();
          clearAllPortalCaches();
          if (!payload.skipCacheRefresh) {
            await refreshFirestoreCacheAtividades(dbAdmin);
            if (String(ativ.statusPublicacao || "Publicada").trim() === "Publicada") {
              await emitirNotificacaoTurma({
                turmaAlvo: String(ativ.turmaAlvo || "Todas").trim(),
                categoria: "nova_atividade",
                titulo: "🚀 Nova Atividade Disponível!",
                mensagem: `${String(ativ.titulo || "Nova missão")} (+${Number(ativ.xp) || 0} XP) já está liberada no portal.`,
                tipo: "NOVA_ATIVIDADE",
                idUnico: `ativ_pub_${id}`,
                atividadeId: id,
                linkAcao: "/portal",
              });
            }
          }
        }
      }

      else if (action === "excluir_dia_letivo") {
        const turma = String(payload.turma || "").trim();
        const dataStr = String(payload.data || "").trim();

        if (turma && dataStr) {
          const metaRef = dbAdmin.collection("metadata").doc("dias_aula_turmas");

          // Tenta remover a data do array da turma usando FieldValue
          // OBS: Pode ser que dê erro se não tiver importado FieldValue, mas aqui estamos importando 'FieldValue' do firebase-admin/firestore.
          // Se não estiver importado no arquivo, precisaremos ajustar. 
          // O arquivo tem: import { QueryDocumentSnapshot, FieldValue, Timestamp } from "firebase-admin/firestore";
          await metaRef.update({
            [turma]: FieldValue.arrayRemove(dataStr)
          }).catch(() => { }); // catch caso o doc/campo não exista

          // Opcional: deletar todas as frequencias da turma neste dia
          const snap = await dbAdmin.collection("frequencia")
            .where("turma", "==", turma)
            .where("data", "==", dataStr)
            .get();

          const batchFreq = dbAdmin.batch();
          snap.forEach(doc => batchFreq.delete(doc.ref));
          await batchFreq.commit();

          clearAllPortalCaches();
        }
      }

      else if (action === "excluir_atividade") {
        const id = String(payload.idAtividade || idAtiv).trim();
        if (id) {
          await dbAdmin.collection("atividades").doc(id).delete();
          invalidateRankingCache();
          clearAllPortalCaches();
          if (!payload.skipCacheRefresh) {
            await refreshFirestoreCacheAtividades(dbAdmin);
          }
        }
      }

      else if (action === "avaliar_entrega") {
        const { idEntrega, matricula, xpGanho, novoStatus, feedback } = payload;
        const mat = String(matricula).trim();
        if (idEntrega && mat) {
          const entregaRef = dbAdmin.collection("entregas").doc(idEntrega);
          const alunoRef = dbAdmin.collection("alunos").doc(mat);

          await dbAdmin.runTransaction(async (transaction: Transaction) => {
            const entregaDoc = await transaction.get(entregaRef);
            const alunoDoc = await transaction.get(alunoRef);

            let statusAnterior = "Aguardando Correção";
            let xpAnterior = 0;
            let respostaAnterior = "";
            let dataEnvioAnterior = Date.now();

            if (entregaDoc.exists) {
              const entData = entregaDoc.data();
              statusAnterior = entData?.status || "Aguardando Correção";
              xpAnterior = Number(entData?.xpGanho) || 0;
              respostaAnterior = entData?.resposta || "";
              dataEnvioAnterior = Number(entData?.timestamp || entData?.dataEnvio || Date.now());
            }

            const xpFinal = Number(xpGanho) || 0;
            const xpDiff = xpFinal - xpAnterior;
            const now = Date.now();

            let idAtividade = "";
            if (entregaDoc.exists && entregaDoc.data()?.idAtividade) {
              idAtividade = String(entregaDoc.data()?.idAtividade).trim();
            } else if (payload.idAtividade) {
              idAtividade = String(payload.idAtividade).trim();
            } else {
              idAtividade = idEntrega.replace(new RegExp(`-${mat}$`), "");
            }

            transaction.set(entregaRef, {
              id: idEntrega,
              matricula: mat,
              idAtividade,
              status: novoStatus,
              xpGanho: xpFinal,
              feedback: String(feedback || ""),
              timestamp: now
            }, { merge: true });

            const getStatusCategory = (status: string, fb: string = "") => {
              const s = String(status).trim();
              if (s === "Aguardando Correção") return "pendentes";
              if (s === "Aguardando Validação" || s === "Aguardando Validacao") return "aguardandoValidacao";
              if (s === "Avaliado" && (fb.includes("Classroom") || fb.includes("AVA") || fb.includes("sincronizada"))) {
                return "validadasAVA";
              }
              return null;
            };

            const oldCat = getStatusCategory(statusAnterior, entregaDoc.data()?.feedback || "");
            const newCat = getStatusCategory(novoStatus, feedback || "");

            if (idAtividade && oldCat !== newCat) {
              const statsRef = dbAdmin.collection("estatisticas_atividades").doc(idAtividade);
              const statsUpdates: Record<string, FieldValue> = {};
              if (oldCat) statsUpdates[oldCat] = FieldValue.increment(-1);
              if (newCat) statsUpdates[newCat] = FieldValue.increment(1);
              transaction.set(statsRef, statsUpdates, { merge: true });
              transaction.set(dbAdmin.collection("cache").doc("estatisticas_atividades_resumo"), {
                stats: { [idAtividade]: statsUpdates },
                updatedAt: new Date().toISOString()
              }, { merge: true });
            }

            if (alunoDoc.exists && xpDiff !== 0) {
              const currentXp = Number(alunoDoc.data()?.xp) || 0;
              transaction.update(alunoRef, {
                xp: Math.max(0, currentXp + xpDiff),
                lastUpdated: now
              });

              const { semanaKey, mesKey } = getRankingKeys(new Date(dataEnvioAnterior));
              const rankSemanaRef = dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`);
              transaction.set(rankSemanaRef, {
                alunos: {
                  [mat]: {
                    xpNormal: FieldValue.increment(xpDiff),
                    ultimoEnvio: now
                  }
                }
              }, { merge: true });

              const rankMesRef = dbAdmin.collection("estatisticas").doc(`ranking_mensal_${mesKey}`);
              transaction.set(rankMesRef, {
                alunos: {
                  [mat]: {
                    xpNormal: FieldValue.increment(xpDiff),
                    ultimoEnvio: now
                  }
                }
              }, { merge: true });
            }

            // CQRS: Atualizar portal_views com feedback e novo status
            if (mat !== "SISTEMA" && idAtividade) {
              const portalViewRef = dbAdmin.collection("portal_views").doc(mat);
              transaction.set(portalViewRef, {
                entregasMap: {
                  [idAtividade]: {
                    resposta: respostaAnterior,
                    status: novoStatus,
                    xpGanho: xpFinal,
                    dataEnvio: dataEnvioAnterior,
                    feedback: String(feedback || "")
                  }
                }
              }, { merge: true });
            }
          });

          // Se devolvida, limpa o progresso em typing_progress para permitir refazer digitação do zero
          if (novoStatus === "Devolvida" && payload.idAtividade) {
            await dbAdmin.collection("typing_progress").doc(mat).update({
              [String(payload.idAtividade).trim()]: FieldValue.delete()
            }).catch(() => { });
          }

          const xpAvaliado = Number(xpGanho) || 0;
          const idAtivNotif = String(payload.idAtividade || idEntrega.replace(new RegExp(`-${mat}$`), "")).trim();
          const fbTexto = String(feedback || "").trim();
          const isDevolvida = novoStatus === "Devolvida";

          await emitirNotificacaoAluno({
            matricula: mat,
            categoria: "correcao",
            tituloPush: isDevolvida
              ? "⚠️ Atividade Devolvida"
              : xpAvaliado > 0
                ? `🎉 +${xpAvaliado} XP Conquistado!`
                : "✅ Atividade Avaliada",
            mensagem: isDevolvida
              ? `Uma entrega foi devolvida para ajustes${fbTexto ? `: "${fbTexto.slice(0, 90)}"` : "."}`
              : `Sua entrega foi avaliada (${novoStatus})${xpAvaliado > 0 ? ` com +${xpAvaliado} XP!` : "."}`,
            tipo: isDevolvida ? "DEVOLVIDA" : "AVALIACAO",
            xp: xpAvaliado,
            atividadeId: idAtivNotif || undefined,
            linkAcao: "/portal",
          });

          if (xpAvaliado > 0) {
            await verificarIncentivoPosXp({ matricula: mat, xpGanho: xpAvaliado });
          }

          invalidatePortalCache(mat);
          invalidateRankingCache();
        }
      }

      else if (action === "reverter_entrega") {
        const { idEntrega, matricula } = payload;
        const mat = String(matricula).trim();
        if (idEntrega && mat) {
          const entregaRef = dbAdmin.collection("entregas").doc(idEntrega);
          const alunoRef = dbAdmin.collection("alunos").doc(mat);

          await dbAdmin.runTransaction(async (transaction: Transaction) => {
            const entregaDoc = await transaction.get(entregaRef);
            const alunoDoc = await transaction.get(alunoRef);

            if (!entregaDoc.exists) return;

            const entData = entregaDoc.data();
            const statusAnterior = entData?.status || "Avaliado";
            const xpAnterior = Number(entData?.xpGanho) || 0;
            const dataEnvioAnterior = Number(entData?.timestamp || entData?.dataEnvio || Date.now());
            const now = Date.now();

            let idAtividade = "";
            if (entData?.idAtividade) {
              idAtividade = String(entData.idAtividade).trim();
            } else if (payload.idAtividade) {
              idAtividade = String(payload.idAtividade).trim();
            } else {
              idAtividade = idEntrega.replace(new RegExp(`-${mat}$`), "");
            }

            // 1. Deletar documento da entrega para que volte ao estado 100% Pendente
            transaction.delete(entregaRef);

            // 2. Se já tinha ganho XP, estornar
            if (alunoDoc.exists && xpAnterior > 0) {
              const currentXp = Number(alunoDoc.data()?.xp) || 0;
              transaction.update(alunoRef, {
                xp: Math.max(0, currentXp - xpAnterior),
                lastUpdated: now
              });

              const { semanaKey, mesKey } = getRankingKeys(new Date(dataEnvioAnterior));
              const rankSemanaRef = dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`);
              transaction.set(rankSemanaRef, {
                alunos: {
                  [mat]: {
                    xpNormal: FieldValue.increment(-xpAnterior),
                    ultimoEnvio: now
                  }
                }
              }, { merge: true });

              const rankMesRef = dbAdmin.collection("estatisticas").doc(`ranking_mensal_${mesKey}`);
              transaction.set(rankMesRef, {
                alunos: {
                  [mat]: {
                    xpNormal: FieldValue.increment(-xpAnterior),
                    ultimoEnvio: now
                  }
                }
              }, { merge: true });
            }

            // 3. Atualizar contadores de pendências
            if (idAtividade) {
              const statsRef = dbAdmin.collection("estatisticas_atividades").doc(idAtividade);
              const statsUpdates: Record<string, FieldValue> = {};
              if (statusAnterior === "Aguardando Correção") statsUpdates.pendentes = FieldValue.increment(-1);
              if (statusAnterior === "Aguardando Validação" || statusAnterior === "Aguardando Validacao") {
                statsUpdates.aguardandoValidacao = FieldValue.increment(-1);
              }
              if (Object.keys(statsUpdates).length > 0) {
                transaction.set(statsRef, statsUpdates, { merge: true });
                transaction.set(dbAdmin.collection("cache").doc("estatisticas_atividades_resumo"), {
                  stats: { [idAtividade]: statsUpdates },
                  updatedAt: new Date().toISOString()
                }, { merge: true });
              }
            }

            // 4. CQRS: Remover do portal_views usando FieldValue.delete()
            if (mat !== "SISTEMA" && idAtividade) {
              const portalViewRef = dbAdmin.collection("portal_views").doc(mat);
              transaction.set(
                portalViewRef,
                {
                  entregasMap: { [idAtividade]: FieldValue.delete() },
                },
                { merge: true }
              );
            }
          });

          // Limpar progresso em typing_progress
          const idAtivClean = payload.idAtividade ? String(payload.idAtividade).trim() : idEntrega.replace(new RegExp(`-${mat}$`), "");
          if (idAtivClean) {
            await dbAdmin.collection("typing_progress").doc(mat).update({
              [idAtivClean]: FieldValue.delete()
            }).catch(() => { });
          }

          invalidatePortalCache(mat);
          invalidateRankingCache();
          result = { status: "sucesso", mensagem: "Entrega revertida para Pendente com sucesso! Aluno liberado para novo envio." };
        }
      }

      else if (action === "excluir_entrega") {
        const { idEntrega, matricula } = payload;
        const mat = String(matricula).trim();
        if (idEntrega && mat) {
          const entregaRef = dbAdmin.collection("entregas").doc(idEntrega);
          const alunoRef = dbAdmin.collection("alunos").doc(mat);

          await dbAdmin.runTransaction(async (transaction: Transaction) => {
            const entregaDoc = await transaction.get(entregaRef);
            const alunoDoc = await transaction.get(alunoRef);

            if (!entregaDoc.exists) return;

            const entData = entregaDoc.data();
            const statusAnterior = entData?.status || "Avaliado";
            const xpAnterior = Number(entData?.xpGanho) || 0;
            const dataEnvioAnterior = Number(entData?.timestamp || entData?.dataEnvio || Date.now());
            const now = Date.now();

            let idAtividade = "";
            if (entData?.idAtividade) {
              idAtividade = String(entData.idAtividade).trim();
            } else if (payload.idAtividade) {
              idAtividade = String(payload.idAtividade).trim();
            } else {
              idAtividade = idEntrega.replace(new RegExp(`-${mat}$`), "");
            }

            // 1. Deletar documento da entrega
            transaction.delete(entregaRef);

            // 2. Se já tinha ganho XP, estornar
            if (alunoDoc.exists && xpAnterior > 0) {
              const currentXp = Number(alunoDoc.data()?.xp) || 0;
              transaction.update(alunoRef, {
                xp: Math.max(0, currentXp - xpAnterior),
                lastUpdated: now
              });

              const { semanaKey, mesKey } = getRankingKeys(new Date(dataEnvioAnterior));
              const rankSemanaRef = dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`);
              transaction.set(rankSemanaRef, {
                alunos: {
                  [mat]: {
                    xpNormal: FieldValue.increment(-xpAnterior),
                    ultimoEnvio: now
                  }
                }
              }, { merge: true });

              const rankMesRef = dbAdmin.collection("estatisticas").doc(`ranking_mensal_${mesKey}`);
              transaction.set(rankMesRef, {
                alunos: {
                  [mat]: {
                    xpNormal: FieldValue.increment(-xpAnterior),
                    ultimoEnvio: now
                  }
                }
              }, { merge: true });
            }

            // 3. Atualizar estatisticas_atividades
            if (idAtividade) {
              const statsRef = dbAdmin.collection("estatisticas_atividades").doc(idAtividade);
              const statsUpdates: Record<string, FieldValue> = {};
              if (statusAnterior === "Aguardando Correção") statsUpdates.pendentes = FieldValue.increment(-1);
              if (statusAnterior === "Aguardando Validação" || statusAnterior === "Aguardando Validacao") statsUpdates.aguardandoValidacao = FieldValue.increment(-1);
              if (Object.keys(statsUpdates).length > 0) {
                transaction.set(statsRef, statsUpdates, { merge: true });
                transaction.set(dbAdmin.collection("cache").doc("estatisticas_atividades_resumo"), {
                  stats: { [idAtividade]: statsUpdates },
                  updatedAt: new Date().toISOString()
                }, { merge: true });
              }
            }

            // 4. CQRS: Remover do portal_views usando FieldValue.delete()
            if (mat !== "SISTEMA" && idAtividade) {
              const portalViewRef = dbAdmin.collection("portal_views").doc(mat);
              transaction.set(
                portalViewRef,
                {
                  entregasMap: { [idAtividade]: FieldValue.delete() },
                },
                { merge: true }
              );
            }
          });

          // Limpar progresso em typing_progress
          const idAtivClean = payload.idAtividade ? String(payload.idAtividade).trim() : idEntrega.replace(new RegExp(`-${mat}$`), "");
          if (idAtivClean) {
            await dbAdmin.collection("typing_progress").doc(mat).update({
              [idAtivClean]: FieldValue.delete()
            }).catch(() => { });
          }

          invalidatePortalCache(mat);
          invalidateRankingCache();
          result = { status: "sucesso", mensagem: "Entrega excluída com sucesso! Aluno liberado para nova submissão." };
        }
      }

      else if (action === "injetar_xp_manual") {
        const { matriculaAlvo, quantidadeXP, motivo } = payload;
        const mat = String(matriculaAlvo).trim();
        const xp = Number(quantidadeXP) || 0;
        if (mat && xp !== 0) {
          const alunoRef = dbAdmin.collection("alunos").doc(mat);
          const timestamp = Date.now();
          const idEntrega = `NOTIF-${timestamp}-${mat}`;
          const regrasCiclos = await loadRegrasCiclos(dbAdmin);

          await dbAdmin.runTransaction(async (transaction: Transaction) => {
            const alunoDoc = await transaction.get(alunoRef);
            if (alunoDoc.exists) {
              const data = alunoDoc.data();
              const currentXp = Number(data?.xp) || 0;
              transaction.update(alunoRef, {
                xp: Math.max(0, currentXp + xp),
                lastUpdated: timestamp
              });

              transaction.set(dbAdmin.collection("entregas").doc(idEntrega), {
                id: idEntrega,
                matricula: mat,
                idAtividade: "BÔNUS/MULTA",
                resposta: String(motivo || "XP Injetado pelo Tutor"),
                status: xp > 0 ? "Bônus" : "Multa",
                xpGanho: xp,
                timestamp
              });

              // Atualizar Ranking Semanal e Mensal (se configurado nas regras)
              if (regrasCiclos.gamificacao?.xpManualContaRanking !== false) {
                const { semanaKey, mesKey } = getRankingKeys(new Date(timestamp));

                const rankSemanaRef = dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`);
                transaction.set(rankSemanaRef, {
                  alunos: {
                    [mat]: {
                      xpNormal: FieldValue.increment(xp),
                      ultimoEnvio: timestamp
                    }
                  }
                }, { merge: true });

                const rankMesRef = dbAdmin.collection("estatisticas").doc(`ranking_mensal_${mesKey}`);
                transaction.set(rankMesRef, {
                  alunos: {
                    [mat]: {
                      xpNormal: FieldValue.increment(xp),
                      ultimoEnvio: timestamp
                    }
                  }
                }, { merge: true });
              }
            }
          });

          await emitirNotificacaoAluno({
            matricula: mat,
            categoria: "xp_badge",
            tituloPush: xp > 0 ? `⚡ +${xp} XP Recebido!` : "⚠️ Ajuste de XP",
            mensagem: String(motivo || (xp > 0 ? "Bônus de XP concedido pelo tutor!" : "Ajuste de XP aplicado.")),
            tipo: xp > 0 ? "XP_BONUS" : "XP_MULTA",
            xp,
            idUnico: idEntrega,
            linkAcao: "/portal",
          });

          if (xp > 0) {
            await verificarIncentivoPosXp({ matricula: mat, xpGanho: xp });
          }

          invalidatePortalCache(mat);
          invalidateRankingCache();
        }
      }

      else if (action === "atualizar_senha_checkin") {
        const { novaSenha } = payload;
        if (novaSenha) {
          const val = String(novaSenha).trim();
          await Promise.all([
            dbAdmin.collection("configuracoes").doc("SENHA_CHECKIN").set({ valor: val }),
            dbAdmin.collection("cache").doc("configuracoes_gerais").set({ SENHA_CHECKIN: val, updatedAt: new Date().toISOString() }, { merge: true })
          ]);
          invalidateConfigCache();
        }
      }

      else if (action === "toggle_modo_reposicao") {
        const { status } = payload;
        if (status) {
          const val = String(status).trim();
          await Promise.all([
            dbAdmin.collection("configuracoes").doc("MODO_REPOSICAO").set({ valor: val }),
            dbAdmin.collection("cache").doc("configuracoes_gerais").set({ MODO_REPOSICAO: val, updatedAt: new Date().toISOString() }, { merge: true })
          ]);
          invalidateConfigCache();
        }
      }

      else if (action === "salvar_configuracoes") {
        const { configs } = payload;
        if (configs && typeof configs === "object") {
          const promises = Object.keys(configs).map(key => {
            return dbAdmin.collection("configuracoes").doc(key).set({ valor: configs[key] });
          });
          promises.push(
            dbAdmin.collection("cache").doc("configuracoes_gerais").set({
              ...configs,
              updatedAt: new Date().toISOString()
            }, { merge: true })
          );
          await Promise.all(promises);
          invalidateConfigCache();
        }
      }



      else if (action === "toggle_gabarito") {
        const { idAtividade } = payload;
        if (idAtividade) {
          const ref = dbAdmin.collection("atividades").doc(idAtividade);
          const doc = await ref.get();
          if (doc.exists) {
            const current = doc.data()?.gabaritoLiberado === true;
            await ref.update({ gabaritoLiberado: !current });
            clearAllPortalCaches();
            await refreshFirestoreCacheAtividades(dbAdmin);
          }
        }
      }

      else if (action === "salvar_gabaritos_lote") {
        const { atualizacoes } = payload;
        if (Array.isArray(atualizacoes)) {
          const promises = atualizacoes.map((item: { id: string; gabarito?: string; gabaritoLiberado?: boolean }) => {
            return dbAdmin.collection("atividades").doc(item.id).set({
              gabarito: String(item.gabarito || ""),
              gabaritoLiberado: item.gabaritoLiberado === true
            }, { merge: true });
          });
          await Promise.all(promises);
          clearAllPortalCaches();
          await refreshFirestoreCacheAtividades(dbAdmin);
        }
      }

      else if (action === "justificar_falta") {
        const { matricula, data, justificativa, idFalta } = payload;
        const mat = String(matricula).trim();
        const dataIso = String(data).trim();
        const reason = String(justificativa || "").trim();

        if (mat && dataIso) {
          const partes = dataIso.split("-");
          if (partes.length === 3) {
            const dia = partes[2];
            const mes = partes[1];
            const ano = partes[0];
            const dataBR = `${dia}/${mes}/${ano}`;
            const docId = `${dia}-${mes}-${ano}_${mat}`;

            const finalIdFalta = idFalta ? String(idFalta).trim() : `FALTA-${Date.now()}`;

            const alunoRef = dbAdmin.collection("alunos").doc(mat);
            const alunoDoc = await alunoRef.get();
            const freshAluno = alunoDoc.exists ? alunoDoc.data() : null;
            const nomeAluno = freshAluno ? String(freshAluno.nome || "Aluno") : "Aluno";
            const turmaDoAluno = freshAluno ? String(freshAluno.turmaTrilha || freshAluno.turma || "Todas").trim() : "Todas";

            const docTimestamp = new Date(Number(ano), Number(mes) - 1, Number(dia), 12, 0, 0).getTime();

            const freqRef = dbAdmin.collection("frequencia").doc(docId);
            await freqRef.set({
              id: finalIdFalta,
              matricula: mat,
              nome: nomeAluno,
              data: dataBR,
              hora: "00:00:00",
              status: "Justificada",
              xpGanho: 0,
              justificativa: reason,
              turma: turmaDoAluno,
              timestamp: docTimestamp
            }, { merge: true });

            // CQRS: Atualizar portal_views
            const portalViewRef = dbAdmin.collection("portal_views").doc(mat);
            await portalViewRef.set({
              frequencias: FieldValue.arrayUnion(dataBR)
            }, { merge: true });

            invalidatePortalCache(mat);
            invalidateRankingCache();
          }
        }
      }

      else if (action === "resgatar_badge") {
        const { matricula, badgeId, xpGanho, nomeBadge } = payload;
        const mat = String(matricula).trim();
        const xp = Number(xpGanho) || 0;
        if (mat && badgeId) {
          const alunoRef = dbAdmin.collection("alunos").doc(mat);
          const idEntrega = `BADGE-${badgeId}-${mat}`;
          const entregaRef = dbAdmin.collection("entregas").doc(idEntrega);
          const portalViewRef = dbAdmin.collection("portal_views").doc(mat);
          const regrasCiclos = await loadRegrasCiclos(dbAdmin);

          let jaResgatou = false;
          await dbAdmin.runTransaction(async (transaction: Transaction) => {
            const entregaDoc = await transaction.get(entregaRef);
            if (entregaDoc.exists) {
              jaResgatou = true;
              return;
            }

            const alunoDoc = await transaction.get(alunoRef);
            if (alunoDoc.exists) {
              const currentXp = Number(alunoDoc.data()?.xp) || 0;
              const timestamp = Date.now();
              transaction.update(alunoRef, {
                xp: Math.max(0, currentXp + xp),
                lastUpdated: timestamp
              });
              transaction.set(entregaRef, {
                id: idEntrega,
                matricula: mat,
                idAtividade: "RECOMPENSA",
                resposta: `Badge Resgatada: ${nomeBadge}`,
                status: "Badge",
                xpGanho: xp,
                timestamp: timestamp
              });

              transaction.set(portalViewRef, {
                badges: FieldValue.arrayUnion(badgeId)
              }, { merge: true });

              // Atualizar Ranking Semanal e Mensal (se badges contam ranking)
              if (regrasCiclos.gamificacao?.badgesContamRanking !== false) {
                const { semanaKey, mesKey } = getRankingKeys(new Date(timestamp));

                const rankSemanaRef = dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`);
                transaction.set(rankSemanaRef, {
                  alunos: {
                    [mat]: {
                      xpNormal: FieldValue.increment(xp),
                      ultimoEnvio: timestamp
                    }
                  }
                }, { merge: true });

                const rankMesRef = dbAdmin.collection("estatisticas").doc(`ranking_mensal_${mesKey}`);
                transaction.set(rankMesRef, {
                  alunos: {
                    [mat]: {
                      xpNormal: FieldValue.increment(xp),
                      ultimoEnvio: timestamp
                    }
                  }
                }, { merge: true });
              }
            }
          });

          if (jaResgatou) {
            // Auto-cura: O documento de entrega já existia no banco, mas pode não estar sincronizado no portal_views.
            // Registramos a badge no portal_views para que o modal de nova conquista não fique reabrindo infinitamente!
            await portalViewRef.set({
              badges: FieldValue.arrayUnion(badgeId),
              badgesResgatadas: FieldValue.arrayUnion(badgeId),
            }, { merge: true });
            result = { status: "aviso", mensagem: "Esta conquista já foi resgatada anteriormente!" };
          } else {
            await emitirNotificacaoAluno({
              matricula: mat,
              categoria: "xp_badge",
              tituloPush: "🏅 Nova Conquista Desbloqueada!",
              mensagem: `Você desbloqueou uma nova badge e ganhou +${xp} XP!`,
              tipo: "BADGE",
              xp,
              idUnico: `badge_${badgeId}_${mat}`,
              linkAcao: "/portal",
            });
            result = { status: "sucesso", mensagem: `+${xp} XP de conquista resgatado!` };
          }
          invalidatePortalCache(mat);
          invalidateRankingCache();
        }
      }

      else if (action === "resgatar_aniversario") {
        const { matricula } = payload;
        const mat = String(matricula).trim();
        if (mat) {
          const alunoRef = dbAdmin.collection("alunos").doc(mat);
          const ano = new Date().getFullYear();
          const idEntrega = `BDAY-${ano}-${mat}`;
          const entregaRef = dbAdmin.collection("entregas").doc(idEntrega);
          const portalViewRef = dbAdmin.collection("portal_views").doc(mat);
          const regrasCiclos = await loadRegrasCiclos(dbAdmin);

          let jaResgatou = false;
          const xpAniversario = 100;

          await dbAdmin.runTransaction(async (transaction: Transaction) => {
            const entregaDoc = await transaction.get(entregaRef);
            if (entregaDoc.exists) {
              jaResgatou = true;
              return;
            }

            const alunoDoc = await transaction.get(alunoRef);
            if (alunoDoc.exists) {
              const currentXp = Number(alunoDoc.data()?.xp) || 0;
              const timestamp = Date.now();
              transaction.update(alunoRef, {
                xp: currentXp + xpAniversario,
                ultimoAniversarioResgatado: ano,
                lastUpdated: timestamp
              });
              transaction.set(entregaRef, {
                id: idEntrega,
                matricula: mat,
                idAtividade: "RECOMPENSA",
                resposta: "Presente de Aniversário! 🎉",
                status: "Aniversário",
                xpGanho: xpAniversario,
                timestamp: timestamp
              });

              transaction.set(portalViewRef, {
                aniversarioResgatado: true,
                ultimoAniversarioAno: ano,
                entregasMap: {
                  [idEntrega]: {
                    status: "Aniversário",
                    resposta: "Presente de Aniversário! 🎉",
                    xpGanho: xpAniversario,
                    dataEnvio: timestamp,
                    feedback: "Presente de Aniversário resgatado com sucesso!"
                  }
                }
              }, { merge: true });

              // Atualizar Ranking Semanal e Mensal (se badges contam ranking)
              if (regrasCiclos.gamificacao?.badgesContamRanking !== false) {
                const { semanaKey, mesKey } = getRankingKeys(new Date(timestamp));
                const rankSemanaRef = dbAdmin.collection("estatisticas").doc(`ranking_semanal_${semanaKey}`);
                transaction.set(rankSemanaRef, {
                  alunos: {
                    [mat]: {
                      xpNormal: FieldValue.increment(xpAniversario),
                      ultimoEnvio: timestamp
                    }
                  }
                }, { merge: true });

                const rankMesRef = dbAdmin.collection("estatisticas").doc(`ranking_mensal_${mesKey}`);
                transaction.set(rankMesRef, {
                  alunos: {
                    [mat]: {
                      xpNormal: FieldValue.increment(xpAniversario),
                      ultimoEnvio: timestamp
                    }
                  }
                }, { merge: true });
              }
            }
          });

          if (jaResgatou) {
            result = { status: "aviso", mensagem: "Você já resgatou o presente de aniversário deste ano! 🎉" };
          } else {
            result = { status: "sucesso", mensagem: "Presente de aniversário resgatado com sucesso! 🎉" };
          }

          invalidatePortalCache(mat);
          invalidateRankingCache();
        }
      }

      else if (action === "confirmar_whatsapp") {
        const { matricula } = payload;
        const mat = String(matricula).trim();
        if (mat) {
          const alunoRef = dbAdmin.collection("alunos").doc(mat);
          const alunoDoc = await alunoRef.get();
          if (alunoDoc.exists) {
            const jaConfirmado = alunoDoc.data()?.whatsapp?.confirmado === true;
            if (!jaConfirmado) {
              const currentXp = Number(alunoDoc.data()?.xp) || 0;
              await alunoRef.update({
                xp: currentXp + 200,
                whatsapp: { confirmado: true }
              });
              invalidatePortalCache(mat);
              invalidateRankingCache();
            }
          }
        }
      }

      else if (action === "cadastrar_aluno" || action === "salvar_aluno") {
        const mat = String(payload.matricula).trim();
        if (mat) {
          await dbAdmin.collection("alunos").doc(mat).set({
            matricula: mat,
            nome: String(payload.nome || ""),
            dataNasc: String(payload.dataNasc || ""),
            email: String(payload.email || ""),
            turma: String(payload.turma || ""),
            telefoneAluno: String(payload.telefoneAluno || ""),
            telefoneResponsavel: String(payload.telefoneResponsavel || ""),
            obs: String(payload.obs || "")
          }, { merge: true });
          invalidatePortalCache(mat);
          invalidateAdminAlunosCache();
          await refreshAlunosAtivosSnapshot(dbAdmin);
        }
      }

      else if (action === "atualizar_contatos_aluno") {
        const mat = String(payload.matricula).trim();
        if (mat) {
          await dbAdmin.collection("alunos").doc(mat).update({
            telefone: payload.telefoneAluno || "",
            responsavel: payload.telefoneResponsavel || ""
          });
          clearAllPortalCaches();
        }
      }

      else if (action === "inscrever_trilhatech" || action === "mudar_status_trilhatech") {
        const mat = String(payload.matricula).trim();
        if (mat) {
          const updateData: Record<string, string> = {};
          if (payload.turma) updateData.turmaTrilha = String(payload.turma).trim();
          if (payload.novoStatus) updateData.statusTrilha = String(payload.novoStatus).trim();
          if (action === "inscrever_trilhatech") updateData.statusTrilha = "Ativo";

          await dbAdmin.collection("alunos").doc(mat).set(updateData, { merge: true });
          invalidatePortalCache(mat);
          invalidateAdminAlunosCache();
          await refreshAlunosAtivosSnapshot(dbAdmin);
        }
      }

    }

    return NextResponse.json(result);
  } catch (error: unknown) {
    const err = error as Error;
    console.error("[Action Proxy Error]", err);
    return NextResponse.json({ status: "erro", mensagem: err.message }, { status: 500 });
  }
}
