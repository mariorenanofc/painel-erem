# 🔍 Relatório de Auditoria e Raio-X do Sistema (TrilhaTech)

Este documento apresenta uma análise profunda de toda a estrutura do projeto, desde o fluxo de autenticação até o gerenciamento de estado e arquitetura do backend. O objetivo é identificar pontos críticos, violações de regras, débitos técnicos e tarefas pendentes para garantir um sistema escalável, seguro e performático.

---

## 1. 🐞 Problemas e Tarefas Pendentes (Alta Prioridade)

Durante as sessões de desenvolvimento, identificamos problemas críticos que precisam ser endereçados imediatamente antes de adicionar novas funcionalidades:

> [!IMPORTANT]
> **Validação do TOP 10 Semanal**
> O fluxo do `FechamentoCicloModal.tsx` e a injeção do bônus de XP semanal e mensal agora operam com motor central de idempotência e parametrização dinâmica de regras de corte e premiação.

---

## 2. 🏗️ Arquitetura e Débito Técnico

O sistema está crescendo rapidamente e alguns arquivos tornaram-se "monolíticos", o que dificulta a manutenção e aumenta a chance de bugs colaterais.

*   **Front-end Monolítico (`src/app/portal/page.tsx`):**
    *   Este arquivo atingiu quase **2.000 linhas de código**. Ele gerencia estados excessivos (modal, dados do aluno, gamificação, fetch de configs).
    *   **Proposta:** Extrair a lógica pesada para Custom Hooks (ex: `useAlunoData`, `useGamification`) e fragmentar partes exclusivas da UI em componentes menores (como já foi feito com os Modais).
*   **Back-end Monolítico (`src/app/api/action-proxy/route.ts`):**
    *   O endpoint centralizador tem mais de **1.350 linhas** e processa praticamente TODAS as ações do sistema (switch/if-else gigantes).
    *   **Proposta:** Utilizar o padrão de "Controllers" ou "Handlers" (ex: criar uma pasta `/handlers/` e separar as lógicas como `handleAtividades.ts`, `handleAlunos.ts`, `handleConfiguracoes.ts`).

---

## 4. 🗄️ Estratégia de Dados, Cache e Sincronização

A transição gradual do Google Sheets para o Firestore Nativo (Fase 4) está concluída nos fluxos principais:

*   **Cache Unificado de Configurações, Atividades e Alunos (`src/lib/cache.ts`):** Estendido para cobrir tanto o Portal do Aluno quanto o Painel do Tutor (`/trilhatech`), utilizando singletons (`cache/configuracoes_gerais`, `cache/estatisticas_atividades_resumo`, `metadata/cache_alunos_geral_0`) e chunks particionados (`cache/atividades_chunk_{i}`).
*   **Autenticação e Segurança (Erro 403):** O bloqueio de segurança que verifica o cookie `tutor_session` está funcional, com redirecionamento automático em caso de expiração.

---

## 5. 🛠️ Plano de Ação Proposto (Status Atual & Próximos Passos)

### ✅ Entregas Recentes Concluídas
1. **Cache Particionado de Atividades & Correção "Aula 47":** Implementado particionamento em blocos (*chunks* de 150 itens) em [`src/lib/cache.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/lib/cache.ts) e sincronização com `portal_views`.
2. **Constituição do Agente Guardião ([`.agents/AGENTS.md`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/.agents/AGENTS.md)):** Criado protocolo de interrupção proativa de risco, roteador de intenção e mapa anti-alucinação.
3. **Hall da Fama — Etapa 2 (Curadoria do Tutor & Cache de Veteranos):**
   - Implementados [`src/app/api/tutor/memorial/curadoria/route.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/app/api/tutor/memorial/curadoria/route.ts) e [`src/components/CuradoriaHallModal.tsx`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/components/CuradoriaHallModal.tsx).
   - Aplicada soberania estrita de `publicadoNoHall === true` na vitrine pública ([`src/app/api/alunos/veteranos/route.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/app/api/alunos/veteranos/route.ts)) e remoção de mockups forçados.
4. **Fase 2 de Blindagem de Cota do Firestore, Radar Classroom Organizado & Sincronizar AVA em Lote (Concluída em 28/10/2026):**
   - [x] Chunks de atividades unificados (`includesRascunhos: true`, `respostaCorreta`, `maiorIdNumerico`) e singletons otimizados.
   - [x] Radar Classroom organizado (`DRAFT` + `PUBLISHED`) e Sincronizar AVA acelerado com busca em lote (`courseWorkId: "-"`).
5. **Automação Inteligente de Ciclos, Calendário Oficial & Parametrização Dinâmica de XP (Concluído em 02/11/2026):**
   - [x] **Fase 1 (Parametrização Dinâmica):** Modelos `RegrasCiclosConfig` em `types/index.ts`, cache L1 em `cache.ts`, endpoints no backend e nova aba de gestão visual em `AbaCiclos.tsx` (dia de fechamento, horário de corte, modo automático/alerta XP do Top 1, Top 2-3 e Top 4-10, além de controle por checkbox para premiação de Brinde Físico exclusivo e geração dinâmica das mensagens de WhatsApp).
   - [x] **Fase 2 (Motor de Fechamento & Estorno Seguro):** Engine `ciclosEngine.ts` com idempotência absoluta, IDs determinísticos na coleção `entregas`, isolamento total das notas escolares, atualização CQRS em `portal_views`, gravação de snapshot em `historico_ciclos`, ação `estornar_ciclo` e endpoint `/api/cron/fechar-ciclo`.
   - [x] **Fase 3 (Modal Renovado com Retroatividade):** `FechamentoCicloModal.tsx` com navegação entre "Ciclo Anterior" e "Ciclo Atual", auditoria com status `✅ Pago / Concluído`, abas de WhatsApp individuais (Turma 1, Turma 2, Geral) e botão de estorno de emergência.
   - [x] **Fase 4 (Calendário Oficial Integrado):** `CalendarioOficial.tsx` com visão mensal estilo Google Agenda, lista de prazos de missões, datas de aulas, contagem regressiva para fechamento de ciclo e feriados nacionais (fixos e móveis calculados por feriadosUtils.ts), com acesso no Portal do Aluno (botão de acesso rápido no header e menu de perfil) e no Painel do Tutor.
6. **Transição Visual Oficial PFT (Projeto Florescendo Talentos) & Canonicidade Tailwind CSS (Concluído em 13/11/2026):**
   - [x] **Fase 1 (Design Tokens & CSS Global):** Configuração de tokens em globals.css para Light (Areia #f7f5ec) e Dark (Azul Marinho #08172e/#0e2442), bordas PFT e blobs de iluminação ambiental.
   - [x] **Fase 2 (Portal do Aluno, Cockpit & Login):** Implementação de PftBackgroundPattern.tsx com trilhas tubulares e nós de circuito, alinhamento dos fundos 3D Three.js e calibração de contraste nos botões e abas.
   - [x] **Fase 3 (Área Docente / TrilhaTech):** Header, Dashboard, Aulas, Analytics, Configurações e Gabaritos vestidos com a nova identidade visual PFT; eliminação completa de tipos any com tipagem estrita (FichaAluno, HistoricoXPItem).
   - [x] **Fase 4 (Hall da Fama, Modais Compartilhados & Release Sync):** Fundo PFT, luzes cósmicas laranja/azul e badges de honra no Hall da Fama; atualização das novidades para v2.3.0 em NovidadesModal.tsx e LancamentoNovidadesModal.tsx.
   - [x] **Auditoria de Canonicidade:** Eliminação de classes arbitrárias fora da escala oficial do Tailwind CSS e validação estrita (npx tsc --noEmit código 0).


7. **Blindagem de Automação de Ciclos, Fuso de Brasília & Fechamento Semanal W46 (Concluído em 13/11/2026):**
   - [x] Criação de `getDataBrasilia(date?: Date)` em `src/lib/dateUtils.ts` via `Intl.DateTimeFormat` (`America/Sao_Paulo`), eliminando distorções de fuso horário nos servidores UTC da Vercel.
   - [x] Correção de chave padrão e seleção inteligente em `src/lib/ciclosEngine.ts` com base no dia e horário de corte configurados.
   - [x] Verificação passiva Just-in-Time em `src/app/api/action-proxy/route.ts` (`listar_historico_ciclos`), garantindo fechamento instantâneo se o cron falhar.
   - [x] Apuração oficial da Semana 46 com 20 estudantes bonificados no Top 10 e disparo de novidades `v2.4.0`.

---

## 6. 🎨 Fase 7: Refinamento de UI/UX, Microinterações & Psicologia Cognitiva (Os 20 Princípios)

Plano de ação estruturado para transformar a plataforma em uma experiência ultra-polida, fluida e instintiva para estudantes e tutores, alinhado aos 20 princípios de animação, design de produto e psicologia cognitiva, respeitando a Constituição do Agente ([`.agents/AGENTS.md`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/.agents/AGENTS.md)).

> 📊 **Impacto Firestore:** 0 leituras extras (opera exclusivamente com a visão consolidada CQRS `portal_views` e cache em memória).
> ⚡ **Zero Regressões:** Manter estritamente tipos fortes (Zero `any`), compilação limpa (`npx tsc --noEmit`) e classes canônicas do Tailwind CSS.

### 📋 Checklist de Execução por Etapas:

- [x] **Etapa 7.1: Fundação de Acessibilidade & Física de Movimento (Regras 9, 2, 3, 7, 8)**
  - [x] Adicionar suporte a `prefers-reduced-motion` no CSS global (`src/app/globals.css`) e hook unificado (`src/lib/motion.ts`) para desativar molas/escalas para usuários com sensibilidade vestibular.
  - [x] Padronizar física de mola elástica (`spring physics`: `stiffness: 300-340, damping: 26-28`) e desaceleração suave (`easeOut on enter`) nos modais compartilhados (`CertificadosModal`, `ResponderMissaoModal`, `NovidadesModal`, `PerfilModal`, `JogosModal`).
  - [x] Completar feedback de toque (`active:scale-95`) e elevação ao passar o mouse (`hover:-translate-y-1` + sombra difusa) nas tabelas e cards de certificados.

- [x] **Etapa 7.2: Skeleton Loading & Eliminação de Spinners de Bloqueio (Regra 5)**
  - [x] Criar `<CockpitSkeleton />`, `<GabaritoGridSkeleton />` e `<TableSkeleton />` em `src/components/Skeletons.tsx` com placeholders pulsando no formato real dos cards.
  - [x] Substituir a tela de bloqueio total `TrilhaTechLoader` em `src/app/portal/page.tsx` pela montagem instantânea com esqueleto.
  - [x] Substituir o spinner "Descriptografando matrizes..." em `src/app/portal/gabaritos/page.tsx` por `<GabaritoGridSkeleton />`.
  - [x] Implementar `<TableSkeleton />` na frequência do aluno e extrato de transações em `src/app/trilhatech/aulas/page.tsx`.

- [x] **Etapa 7.3: Stagger Transitions & Shared Element Layout (Regras 1, 4, 10)**
  - [x] Implementar entrada em cascata escalonada (`staggerContainer`/`staggerItem`) na lista de trilhas e missões (`src/app/portal/page.tsx`), certificados (`CertificadosModal.tsx`) e ranking docente (`RankingTutorModal.tsx`).
  - [x] Implementar Shared Element Transition com `layoutId` conectando o card da missão em `src/app/portal/page.tsx` ao `<ResponderMissaoModal.tsx>`, e os cards de certificado ao visualizador em `<CertificadosModal.tsx>`.
  - [x] Garantir animações interrompíveis e seguras com `useMotionConfig()` respeitando `prefers-reduced-motion`.

- [x] **Etapa 7.4: Psicologia do Aluno: Próximo Passo, Urgência & Metas (Regras 12, 16, 17, 19)**
  - [x] **Von Restorff Effect (16):** Card mestre *"Próximo Passo"* em destaque visual no Cockpit (`PortalCockpit.tsx`) com acesso direto à próxima missão aberta.
  - [x] **Zeigarnik Effect (19):** Banner de urgência no Cockpit para tarefas devolvidas pelo tutor aguardando correção com botão *"Corrigir Agora"*.
  - [x] **Goal-Gradient Effect (12):** Barra de evolução com porcentagem real, destaque de *"Reta Final"* (>= 75%) e texto dinâmico de proximidade de patente.
  - [x] **Serial Position Effect (17):** Posicionamento das ações de maior retenção nos extremos dos painéis.

- [x] **Etapa 7.5: Optimistic UI & Peak-End Rule (Regras 6, 18, 11, 13, 14, 15, 20)**
  - [x] **Optimistic UI (6):** Atualização instantânea (0ms) com rollback automático nas avaliações e reversões de entregas pelo tutor (`src/app/trilhatech/aulas/page.tsx`).
  - [x] **Peak-End Rule (18):** Micro-celebração com confetti (respeitando `prefers-reduced-motion`) no envio bem-sucedido de missões e respostas corretas de quiz (`src/app/portal/page.tsx`) e na visualização/download de certificados oficiais (`CertificadosModal.tsx`).
  - [x] **Auditoria de Proximidade, Similaridade e Região Comum (13, 14, 15, 20):** Validação final de espaçamentos, agrupamento contextual, zero `any`, e conservação de complexidade no backend CQRS.

---

## 7. 🚀 Fase 8: Ecossistema de Virada Anual (2026 → 2027), Governança de Status & Vitrine Hall da Fama

Plano estruturante para preparar o TrilhaTech para o encerramento do ciclo 2026 e início da temporada 2027, garantindo integridade de dados, regras claras por perfil (`Ativo`, `Reserva`, `Desistente`, `Veterano`, `Transferido`) e manutenção da cota do Firestore.

> 📊 **Impacto Firestore Previsto:** `+0 leituras` por acesso regular (mantém CQRS `portal_views` e cache em chunks particionados).

### 📋 Checklist de Execução por Etapas:

- [x] **Etapa 8.1: Governança de Status (`Veterano`, `Reserva`, `Desistente`) no Portal e APIs**
  - [x] Auditar e blindar APIs de ganho de XP/economia (`checkin`, `enviar-missao`, `jogos/salvar-pontuacao`, `comprar-rifa`, `transferir-xp`) via `src/lib/statusRules.ts` (`avaliarStatusTrilha`) para que apenas alunos com `statusTrilha === "Ativo"` pontuem ou transacionem.
  - [x] Permitir que `Veterano` acesse o portal em **Modo Santuário/Legado**: visualiza entregas antigas, joga mini-jogos (sem somar XP), visualiza/aplaude o Ranking, baixa Certificados e edita o Memorial (com banner adaptativo no `PortalCockpit.tsx`).
  - [x] Validar e exibir feedback claro na UI para alunos `Reserva` e `Desistente`.

- [x] **Etapa 8.2: Badges Permanentes vs Sazonais & Badge Exclusiva de Veterano**
  - [x] Separar em `src/utils/badges.ts` e `BadgesGallery.tsx` as **Badges Permanentes** (*"🎓 Veterano TrilhaTech"*, *"📜 Certificado Oficial PFT"*, *"🏅 Veterano de Temporada"*) das **Badges Sazonais**.
  - [x] Garantir que `Veterano` preserve todas as conquistas visíveis no perfil e no Hall da Fama, sem disparar resgate duplicado de XP.

- [x] **Etapa 8.3: Motor Seguro de Virada Anual (`encerrar_ciclo` + Arquivamento `anoLetivo`)**
  - [x] Atualizado `encerrar_ciclo` em `action-proxy/route.ts` e `GodModeModal.tsx` para:
    - Validar elegibilidade estrita: apenas inscritos no TrilhaTech e `Ativo` do 2º Ano são graduados como `Veterano` (congelando `memorialFormatura.xpFinal` e `nivelFinal` antes de zerar XP).
    - Promover alunos continuantes do **1º Ano → 2º Ano** (`turmaTrilha: "Turma 2 - 2º Ano"`), preservando `certificados` e `badgesPermanentes` (`perm_pioneiro`), salvando snapshot em `historicoAnual` e zerando `xp`, `xpGasto`, `nivel` e `badgesResgatadas`.
    - Arquivar atividades de 2026 com `anoLetivo: anoAtual, arquivadaCiclo: true` (ocultas por padrão para novas turmas, mas visíveis no histórico de quem cursou).
    - Sincronizar `portal_views` em batches seguros (< 400 ops) e invalidar todos os caches globais.

- [x] **Etapa 8.4: Tratamento de Alunos Transferidos na Importação Anual (SAEPE / Sisacad)**
  - [x] Na rotina `sincronizar_alunos` (`action-proxy/route.ts`), detecta automaticamente alunos ausentes da nova base da escola e marca como `Transferido` (com `dataTransferencia`), preservando histórico e reativando se retornarem.
  - [x] Adicionados filtros completos de status (`Ativo`, `Veterano`, `Reserva`, `Transferido`, `Desistente`) e `<TableSkeleton />` em `src/components/admin/AbaAlunos.tsx`.

- [x] **Etapa 8.5: Vitrine de Destaques da Turma 2026 na Landing Page**
  - [x] Adicionada seção *"Destaques do Hall da Fama"* na `LandingPage.tsx` consumindo `/api/alunos/veteranos` (cacheado em RAM, `+0 leituras`) com cards de formandos, selo honorífico e acesso direto ao `/hall-da-fama`.

- [x] **Etapa 8.6: Importador Direto SAEPE (Sem Apps Script) + Regras Escolares (3º Ano / Repetentes / Transferidos)**
  - [x] Atualizado `encerrar_ciclo` em `action-proxy/route.ts` para marcar alunos do **3º Ano** (não pertencentes ao TrilhaTech) como **`Egresso EM`** (concluintes do Ensino Médio).
  - [x] Protegido `"sincronizar_alunos"` e `"importar_alunos_saepe"` em `ROTAS_PROTEGIDAS` do `action-proxy/route.ts`, com handler nativo `importar_alunos_saepe` (100% independente do Google Apps Script).
  - [x] Criado [`ImportadorSaepeModal.tsx`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/components/admin/ImportadorSaepeModal.tsx) em `AbaAlunos.tsx` com pré-visualização instantânea classificando `Novos Alunos`, `Repetentes`, `Transferidos` e `Egressos EM`.

- [x] **Etapa 8.7: Ecossistema Web Push + PWA + Guia iOS/Android & Cobrança Automática (Concluído em 29/11/2026)**
  - [x] Criados [`public/sw.js`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/public/sw.js), [`public/badge-notification.png`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/public/badge-notification.png) e [`src/lib/notificacoesEngine.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/src/lib/notificacoesEngine.ts) com buffer rotativo (40 itens em `portal_views`), broadcasts em `configuracoes/AVISOS_TURMA`, coleção dedicada `push_subscriptions` e proteção anti-spam (tags agrupadas + rate-limit diário).
  - [x] Conectados gatilhos em tempo real para correções, XP manual, badges, publicações de aula, PIX de XP, curtidas de perfil, aplausos no Hall da Fama, fechamento de ciclos e cron de cobrança (`/api/cron/lembrete-entregas`).
  - [x] Criado [`PushGuiaModal.tsx`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/src/components/PushGuiaModal.tsx) com detecção automática de iPhone (Safari PWA / Ajustes), Android e Desktop, além da aba **🔔 Notificações & Push** em [`AbaNotificacoes.tsx`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/src/components/admin/AbaNotificacoes.tsx).

- [x] **Etapa 8.8: Central de Planejamento Semanal Inteligente (`/trilhatech/planejamento`)**
  - [x] Criado [`src/lib/planejamentoService.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/src/lib/planejamentoService.ts) integrando Google Sheets API (`2026_CRONOGRAMA_MÓDULOS_PFT` + `EM - Matriz instrucional`) e Google Drive API (`supportsAllDrives: true` + `jszip` para `.pptx`/`.docx`).
  - [x] Criada API [`/api/tutor/planejamento`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/src/app/api/tutor/planejamento/route.ts), compilador visual determinístico [`src/lib/labTemplates.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/src/lib/labTemplates.ts) (Mapa Mental SVG + IDE VS Code Dark+) e interface [`/trilhatech/planejamento`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/src/app/trilhatech/planejamento/page.tsx) com envio direto para o CodePen.

- [x] **Etapa 8.9: Modo Incentivo Inteligente (Duolingo) & Cron Noturno de Justificativa de Ofensiva**
  - [x] Criado [`src/lib/incentivoEngine.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/lib/incentivoEngine.ts) para ultrapassagens no Ranking Semanal (com cooldown 1x/dia), marcos de ofensiva, alertas de patente próxima (`≤ 50 XP`) e eventos de Duelo 1v1.
  - [x] Criado cron [`/api/cron/lembrete-ofensiva`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/app/api/cron/lembrete-ofensiva/route.ts) (20h BRT em [`vercel.json`](file:///c:/Users/Mario%20Renan/OneDrive/Área de Trabalho/painel-erem/vercel.json)) notificando alunos ausentes em dias com aula registrada para enviarem justificativa de falta antes de perderem a ofensiva.

---

## 8. 🛡️ Fase 9: Blindagem de Segurança, LGPD, Integridade de Turma/XP & Virada Anual (`2026 → 2027`)

Plano consolidado a partir da auditoria profunda linha a linha (Dezembro/2026), garantindo zero brechas de autenticação, conformidade estrita com a LGPD, travas contra mistura de turmas/XP e transição limpa para 2027.

### 📋 Checklist de Execução

- [x] **Etapa 9.1: Segurança, LGPD, Travas de Turma/XP & Blindagem 1MB**
  - [x] Exigir cookie `tutor_session === "active"` em `GET`/`POST` de `src/app/api/tutor/memorial/curadoria/route.ts`.
  - [x] Exigir header `Authorization: Bearer <CRON_SECRET>` (ou `tutor_session === "active"`) obrigatório em todos os 3 crons (`fechar-ciclo`, `lembrete-entregas`, `lembrete-ofensiva`).
  - [x] Criar `POST /api/alunos/logout` para limpar o cookie `HttpOnly` `aluno_session` no logout em `src/app/portal/page.tsx`.
  - [x] Validar `aluno_session`/`tutor_session` em `src/app/api/alunos/perfil-publico/route.ts` (removendo bypass por query param).
  - [x] Aplicar máscara LGPD em `/api/alunos/ranking` para visitantes externos (removendo `stack` do erro) e ocultar `linkedinUrl`/`githubUrl`/`fraseFormatura`/`projetoDestaque` em `/api/alunos/veteranos` quando `!isEscola && !consentimentoLGPD`.
  - [x] Validar `turma` do aluno vs `turmaAlvo` da atividade em `sincronizar-ava`, `avaSyncService.ts` e `enviar-missao` (via `src/lib/turmaUtils.ts`), impedindo mistura de XP entre Turma 1 e Turma 2.
  - [x] Estender o bloqueio `rankingCongelado` para `avaSyncService.ts`, `enviar-missao`, `cron/fechar-ciclo`, `ciclosEngine.ts` e ações de ganho de XP em `action-proxy/route.ts`.
  - [x] Impedir gravação de Base64 em `metadata/cache_alunos_geral_${i}` (`src/lib/cache.ts`) e limpar chunks excedentes antigos.

- [ ] **Etapa 9.2: Integridade CQRS, Idempotência, Fuso BRT & Virada Anual (`2026 → 2027`)**
  - [x] Corrigir `encerrar_ciclo` (`action-proxy/route.ts`) para usar `ANO_LETIVO_ATUAL`, garantir idempotência (`ULTIMO_ANO_ENCERRADO`), limpar `portal_views.entregasMap` / `extratoPix` para o novo ano e não misturar dados de 2026 no Wrapped 2027 (`hallStatsEngine.ts`).
  - [x] Atualizar `ranking/route.ts` para usar `ANO_LETIVO_ATUAL` na virada de ano.
  - [ ] Pendente (opcional): evitar `lastUpdated` não-XP no desempate de `ranking/route.ts` e flexibilizar filtro de `"Turma 2 - 2º Ano"` na curadoria após promoção.
  - [x] Corrigir `ciclosEngine.ts` para gravar bônus/estorno em `portal_views.entregasMap` (em vez de `entregas`), validar `turmaCorrespondeAtividade` e sincronizar `duelos/finalizar`, `salvar-avatar` e `curtir-perfil` (sem duplicar notificação).
  - [x] Corrigir fuso horário (`America/Sao_Paulo` via `dateUtils.ts`) no cálculo de atraso em `sincronizar-ava` e `enviar-missao` (evitando multa indevida entre 21h e 23h59 BRT).
  - [x] Blindar idempotência em `confirmar_whatsapp`, `enviar-missao` (reler `entregaRef` na transação), `reverter_entrega`/`excluir_entrega` (`set(..., { merge: true })` em `portal_views`) e `injetar_xp_manual` (`Math.max(0, ...)`).
  - [ ] Pendente (opcional): chunking de batch em `excluir_dia_letivo` e limite de profundidade/deduplicação em `sincronizar-certificados`.

---

### ⏳ Onde Retomar na Próxima Sessão (Checklist de Continuidade)
1. **Curadoria & Formatura 2026:**
   - Orientar os formandos a preencherem o Memorial no Perfil, revisar via `CuradoriaHallModal.tsx` e executar o encerramento anual ao término da última aula.
2. **Refatoração Modular do Backend:**
   - Desmembrar gradualmente [`src/app/api/action-proxy/route.ts`](file:///c:/Users/Mario%20Renan/OneDrive/Área%20de%20Trabalho/painel-erem/src/app/api/action-proxy/route.ts) em handlers dedicados por domínio.
