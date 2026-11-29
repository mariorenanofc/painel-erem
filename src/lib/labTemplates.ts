import type { CodePenBundle } from "@/src/types";

export interface LabNoCenario {
  label: string;
  visualHtml: string;
  nomeArquivo: string;
  codigo: string;
}

export interface LabNoFolha {
  id: string;
  tituloCurto: string;
  subtitulo: string;
  tag: string;
  eixo: string;
  tituloPainel: string;
  conceitoHtml: string;
  cenarios: LabNoCenario[];
}

export interface LabMindmapSpec {
  tituloHeader: string;
  subtituloHeader: string;
  badgeTopo: string;
  centroIcone: string;
  centroTitulo: string;
  centroSubtitulo: string;
  pilarEsquerdoBadge: string;
  pilarEsquerdoTitulo: string;
  pilarEsquerdoSubtitulo: string;
  pilarDireitoBadge: string;
  pilarDireitoTitulo: string;
  pilarDireitoSubtitulo: string;
  nosEsquerda: LabNoFolha[];
  nosDireita: LabNoFolha[];
  explicacao: string;
  roteiroSala: string;
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function compilarLabMindmapIde(spec: LabMindmapSpec): CodePenBundle {
  const nosEsquerda = (spec.nosEsquerda || []).slice(0, 3);
  const nosDireita = (spec.nosDireita || []).slice(0, 3);
  const todosNos = [...nosEsquerda, ...nosDireita];
  const primeiroId = todosNos[0]?.id || "no1";

  const renderLeafBtn = (no: LabNoFolha, sideClass: "leaf-a" | "leaf-b", isFirst: boolean) => `
            <button class="node node-leaf ${sideClass}${isFirst ? " active" : ""}" id="btn-${escapeHtmlAttr(no.id)}" onclick="selecionarNo('${escapeHtmlAttr(no.id)}', this)">
              <strong>${escapeHtmlAttr(no.tituloCurto)}</strong>
              <small>${escapeHtmlAttr(no.subtitulo)}</small>
            </button>`;

  const html = `<div class="mindmap-app">
  <header class="top-header">
    <div>
      <h1>${escapeHtmlAttr(spec.tituloHeader)}</h1>
      <p>${escapeHtmlAttr(spec.subtituloHeader)}</p>
    </div>
    <div class="badge-aula" id="badge-aula-topo">${escapeHtmlAttr(spec.badgeTopo)}</div>
  </header>

  <main class="workspace">
    <section class="mapa-container" id="mapa-container">
      <svg class="conexoes-svg" id="conexoes-svg"></svg>

      <div class="mindmap-tree">
        <div class="branch-side branch-left">
          <div class="leaves-col">
${nosEsquerda.map((n, idx) => renderLeafBtn(n, "leaf-a", idx === 0)).join("\n")}
          </div>

          <div class="node node-pilar pilar-a" id="pilar-a" onclick="selecionarNo('${escapeHtmlAttr(nosEsquerda[0]?.id || primeiroId)}', document.getElementById('btn-${escapeHtmlAttr(nosEsquerda[0]?.id || primeiroId)}'))">
            <span class="node-badge">${escapeHtmlAttr(spec.pilarEsquerdoBadge)}</span>
            <strong>${escapeHtmlAttr(spec.pilarEsquerdoTitulo)}</strong>
            <small>${escapeHtmlAttr(spec.pilarEsquerdoSubtitulo)}</small>
          </div>
        </div>

        <div class="center-col">
          <div class="node node-center" id="no-centro" onclick="selecionarNo('${escapeHtmlAttr(primeiroId)}', document.getElementById('btn-${escapeHtmlAttr(primeiroId)}'))">
            <span class="node-icon">${escapeHtmlAttr(spec.centroIcone || "🚀")}</span>
            <strong>${escapeHtmlAttr(spec.centroTitulo)}</strong>
            <small>${escapeHtmlAttr(spec.centroSubtitulo)}</small>
          </div>
        </div>

        <div class="branch-side branch-right">
          <div class="node node-pilar pilar-b" id="pilar-b" onclick="selecionarNo('${escapeHtmlAttr(nosDireita[0]?.id || primeiroId)}', document.getElementById('btn-${escapeHtmlAttr(nosDireita[0]?.id || primeiroId)}'))">
            <span class="node-badge">${escapeHtmlAttr(spec.pilarDireitoBadge)}</span>
            <strong>${escapeHtmlAttr(spec.pilarDireitoTitulo)}</strong>
            <small>${escapeHtmlAttr(spec.pilarDireitoSubtitulo)}</small>
          </div>

          <div class="leaves-col">
${nosDireita.map((n) => renderLeafBtn(n, "leaf-b", false)).join("\n")}
          </div>
        </div>
      </div>
    </section>

    <aside class="lab-panel">
      <div class="lab-header-row">
        <span class="lab-tag" id="lab-tag">LABORATÓRIO</span>
        <span class="lab-eixo-pill" id="lab-eixo">Interativo</span>
      </div>

      <h2 id="lab-titulo">Selecione um nó no mapa mental</h2>
      <p id="lab-conceito" class="lab-conceito"></p>

      <div id="lab-interativo" class="lab-interativo"></div>

      <div class="ide-window">
        <div class="ide-header">
          <div class="ide-dots">
            <span class="dot dot-red"></span>
            <span class="dot dot-yellow"></span>
            <span class="dot dot-green"></span>
          </div>
          <span class="ide-filename" id="ide-filename">📄 main.js</span>
          <button class="ide-copy-btn" onclick="copiarCodigoIDE()">📋 Copiar</button>
        </div>

        <div class="ide-body">
          <div class="ide-line-numbers" id="ide-lines">1</div>
          <pre class="ide-code-area"><code id="lab-codigo"></code></pre>
        </div>
      </div>
    </aside>
  </main>
</div>`;

  const css = `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}

body {
  background-color: #0b1120;
  color: #f8fafc;
  padding: 12px;
  min-height: 100vh;
}

.mindmap-app {
  width: 100%;
  max-width: 100%;
  background: #111827;
  border: 1px solid #1f2937;
  border-radius: 16px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.top-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  border-bottom: 1px solid #1f2937;
  padding-bottom: 12px;
}

.top-header h1 {
  font-size: 1.35rem;
  color: #38bdf8;
}

.top-header p {
  font-size: 0.88rem;
  color: #9ca3af;
}

.badge-aula {
  background: #1e293b;
  border: 1px solid #334155;
  color: #fbbf24;
  font-weight: bold;
  padding: 7px 14px;
  border-radius: 10px;
  font-size: 0.88rem;
}

.workspace {
  display: grid;
  grid-template-columns: 1.25fr 1.1fr;
  gap: 16px;
  align-items: stretch;
}

.mapa-container {
  position: relative;
  background: radial-gradient(circle at center, #1e293b 0%, #0f172a 100%);
  border: 1px solid #334155;
  border-radius: 14px;
  padding: 20px 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  min-height: 360px;
}

.conexoes-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 1;
}

.mindmap-tree {
  position: relative;
  z-index: 2;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.branch-side {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
}

.branch-left { justify-content: flex-end; }
.branch-right { justify-content: flex-start; }

.leaves-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.center-col {
  display: flex;
  align-items: center;
  justify-content: center;
}

.node {
  border-radius: 12px;
  padding: 10px 12px;
  text-align: center;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  display: flex;
  flex-direction: column;
  align-items: center;
  box-shadow: 0 5px 14px rgba(0, 0, 0, 0.4);
}

.node:hover { transform: scale(1.04); }

.node-center {
  background: linear-gradient(135deg, #6366f1, #4f46e5);
  border: 3px solid #c7d2fe;
  color: #ffffff;
  min-width: 112px;
  padding: 14px 10px;
}

.node-icon { font-size: 1.4rem; }
.node-pilar { min-width: 115px; }

.pilar-a {
  background: #78350f;
  border: 2px solid #f59e0b;
  color: #fef3c7;
}

.pilar-b {
  background: #0c4a6e;
  border: 2px solid #38bdf8;
  color: #e0f2fe;
}

.node-badge {
  font-size: 0.65rem;
  text-transform: uppercase;
  font-weight: 800;
  background: rgba(0, 0, 0, 0.35);
  padding: 2px 8px;
  border-radius: 10px;
  margin-bottom: 4px;
}

.node-leaf {
  width: 100%;
  max-width: 195px;
  background: #1e293b;
  color: #f8fafc;
  border: 2px solid #475569;
  font-size: 0.81rem;
}

.node-leaf small {
  font-size: 0.7rem;
  color: #94a3b8;
  margin-top: 2px;
}

.leaf-a.active {
  background: #d97706;
  border-color: #fef3c7;
  color: #ffffff;
  box-shadow: 0 0 18px rgba(245, 158, 11, 0.65);
}

.leaf-b.active {
  background: #0284c7;
  border-color: #e0f2fe;
  color: #ffffff;
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.65);
}

.node-leaf.active small { color: #f8fafc; }

.lab-panel {
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 14px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
}

.lab-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.lab-tag {
  background: rgba(56, 189, 248, 0.15);
  color: #38bdf8;
  font-size: 0.72rem;
  font-weight: 800;
  padding: 4px 10px;
  border-radius: 8px;
}

.lab-eixo-pill {
  font-size: 0.72rem;
  color: #94a3b8;
  background: #1e293b;
  padding: 4px 10px;
  border-radius: 8px;
}

.lab-panel h2 {
  font-size: 1.15rem;
  color: #ffffff;
}

.lab-conceito {
  font-size: 0.84rem;
  color: #cbd5e1;
  line-height: 1.45;
  background: #1e293b;
  padding: 9px 12px;
  border-radius: 8px;
  border-left: 4px solid #38bdf8;
}

.lab-conceito code {
  color: #fbbf24;
  font-family: monospace;
}

.lab-interativo {
  background: #1e293b;
  border: 1px solid #334155;
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.chip-btn {
  background: #0f172a;
  color: #cbd5e1;
  border: 1px solid #475569;
  padding: 5px 10px;
  border-radius: 7px;
  font-size: 0.78rem;
  font-weight: bold;
  cursor: pointer;
  transition: all 0.15s;
}

.chip-btn:hover { border-color: #38bdf8; color: #fff; }
.chip-btn.active {
  background: #2563eb;
  border-color: #60a5fa;
  color: #ffffff;
}

.palco-visual {
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 12px;
  font-size: 0.84rem;
  color: #e2e8f0;
  line-height: 1.5;
}

.palco-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.palco-pill {
  background: #1e293b;
  border: 1px solid #475569;
  padding: 6px 10px;
  border-radius: 8px;
  font-family: monospace;
  font-size: 0.8rem;
  color: #38bdf8;
}

.ide-window {
  background: #1e1e1e;
  border: 1px solid #333333;
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
}

.ide-header {
  background: #252526;
  padding: 7px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #141414;
}

.ide-dots { display: flex; gap: 6px; }
.dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.dot-red { background: #ff5f56; }
.dot-yellow { background: #ffbd2e; }
.dot-green { background: #27c93f; }

.ide-filename {
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 0.76rem;
  color: #cccccc;
  background: #1e1e1e;
  padding: 2px 10px;
  border-radius: 5px;
  border: 1px solid #333333;
}

.ide-copy-btn {
  background: #333333;
  color: #e2e8f0;
  border: 1px solid #475569;
  border-radius: 5px;
  padding: 2px 8px;
  font-size: 0.72rem;
  cursor: pointer;
}

.ide-copy-btn:hover { background: #0284c7; color: #ffffff; }

.ide-body {
  display: flex;
  align-items: stretch;
  padding: 10px 0;
  overflow-x: auto;
  font-family: 'Fira Code', 'Consolas', 'Courier New', monospace;
  font-size: 0.8rem;
  line-height: 1.5;
}

.ide-line-numbers {
  user-select: none;
  text-align: right;
  padding: 0 10px;
  color: #6e7681;
  border-right: 1px solid #2d2d2d;
  min-width: 34px;
  white-space: pre;
}

.ide-code-area {
  margin: 0;
  padding: 0 12px;
  color: #d4d4d4;
  white-space: pre;
  flex: 1;
}

.tok-kw { color: #c586c0; font-weight: bold; }
.tok-prop { color: #9cdcfe; }
.tok-str { color: #ce9178; }
.tok-num { color: #b5cea8; }
.tok-comment { color: #6a9955; font-style: italic; }

@media (max-width: 1150px) {
  .workspace { grid-template-columns: 1fr; }
}

@media (max-width: 680px) {
  .mindmap-tree { flex-direction: column; gap: 16px; }
  .branch-side { flex-direction: column; width: 100%; }
  .branch-left { flex-direction: column-reverse; }
  .leaves-col { width: 100%; align-items: center; }
  .node-leaf { max-width: 100%; }
}`;

  const nosMapa: Record<string, LabNoFolha> = {};
  todosNos.forEach((n) => {
    nosMapa[n.id] = n;
  });

  const ligacoesEsq = nosEsquerda.map((n) => ({
    de: "pilar-a",
    para: `btn-${n.id}`,
    cor: "#f59e0b",
    grossura: 2.2,
    tracejado: true,
  }));
  const ligacoesDir = nosDireita.map((n) => ({
    de: "pilar-b",
    para: `btn-${n.id}`,
    cor: "#38bdf8",
    grossura: 2.2,
    tracejado: true,
  }));
  const todasLigacoes = [
    { de: "no-centro", para: "pilar-a", cor: "#f59e0b", grossura: 3.5, tracejado: false },
    { de: "no-centro", para: "pilar-b", cor: "#38bdf8", grossura: 3.5, tracejado: false },
    ...ligacoesEsq,
    ...ligacoesDir,
  ];

  const js = `const NOS_MAPA = ${JSON.stringify(nosMapa, null, 2)};
const LIGACOES_SVG = ${JSON.stringify(todasLigacoes)};

let codigoBrutoAtual = "";

function renderizarCodigoIDE(nomeArquivo, codigoFonte) {
  codigoBrutoAtual = codigoFonte || "";
  const elFilename = document.getElementById("ide-filename");
  const elLines = document.getElementById("ide-lines");
  const elCodigo = document.getElementById("lab-codigo");
  if (!elFilename || !elLines || !elCodigo) return;

  elFilename.textContent = "📄 " + nomeArquivo;
  const totalLinhas = codigoBrutoAtual.split("\\n").length;
  elLines.textContent = Array.from({ length: totalLinhas }, (_, i) => i + 1).join("\\n");

  const seguro = codigoBrutoAtual
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const colorido = seguro.replace(
    /(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/.*$)|(["'\`][^"'\`]*["'\`])|\\b(const|let|var|function|return|import|export|from|class|new|if|else|for|while|async|await|interface|type|display|grid|flex)\\b|([a-z-]+(?=\\s*:))|\\b(\\d+(?:px|fr|em|rem|%)?)\\b/gm,
    (m, com, str, kw, prop, num) => {
      if (com) return '<span class="tok-comment">' + com + '</span>';
      if (str) return '<span class="tok-str">' + str + '</span>';
      if (kw) return '<span class="tok-kw">' + kw + '</span>';
      if (prop) return '<span class="tok-prop">' + prop + '</span>';
      if (num) return '<span class="tok-num">' + num + '</span>';
      return m;
    }
  );

  elCodigo.innerHTML = colorido;
}

function copiarCodigoIDE() {
  navigator.clipboard.writeText(codigoBrutoAtual);
  const btn = document.querySelector(".ide-copy-btn");
  if (btn) {
    btn.textContent = "✅ Copiado!";
    setTimeout(() => (btn.textContent = "📋 Copiar"), 1500);
  }
}

function desenharConexoes() {
  const container = document.getElementById("mapa-container");
  const svg = document.getElementById("conexoes-svg");
  if (!container || !svg) return;

  const rectCont = container.getBoundingClientRect();
  svg.setAttribute("viewBox", "0 0 " + rectCont.width + " " + rectCont.height);
  svg.innerHTML = "";

  LIGACOES_SVG.forEach((lig) => {
    const elDe = document.getElementById(lig.de);
    const elPara = document.getElementById(lig.para);
    if (!elDe || !elPara) return;

    const r1 = elDe.getBoundingClientRect();
    const r2 = elPara.getBoundingClientRect();
    const x1 = r1.left + r1.width / 2 - rectCont.left;
    const y1 = r1.top + r1.height / 2 - rectCont.top;
    const x2 = r2.left + r2.width / 2 - rectCont.left;
    const y2 = r2.top + r2.height / 2 - rectCont.top;
    const meioX = (x1 + x2) / 2;

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M " + x1 + " " + y1 + " C " + meioX + " " + y1 + ", " + meioX + " " + y2 + ", " + x2 + " " + y2);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", lig.cor);
    path.setAttribute("stroke-width", lig.grossura);
    path.setAttribute("opacity", "0.8");
    if (lig.tracejado) path.setAttribute("stroke-dasharray", "6 4");
    svg.appendChild(path);
  });
}

function ativarCenario(noId, idx, btn) {
  const no = NOS_MAPA[noId];
  if (!no || !no.cenarios || !no.cenarios[idx]) return;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll(".chip-btn").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
  }
  const cen = no.cenarios[idx];
  const palco = document.getElementById("palco-cenario");
  if (palco) palco.innerHTML = cen.visualHtml;
  renderizarCodigoIDE(cen.nomeArquivo, cen.codigo);
}

function selecionarNo(noId, elemento) {
  const no = NOS_MAPA[noId];
  if (!no) return;

  document.querySelectorAll(".node").forEach((n) => n.classList.remove("active"));
  if (elemento) elemento.classList.add("active");

  document.getElementById("lab-tag").textContent = no.tag;
  document.getElementById("lab-eixo").textContent = no.eixo;
  document.getElementById("lab-titulo").textContent = no.tituloPainel;
  document.getElementById("lab-conceito").innerHTML = no.conceitoHtml;

  const area = document.getElementById("lab-interativo");
  const chips = (no.cenarios || [])
    .map((c, i) => '<button class="chip-btn' + (i === 0 ? ' active' : '') + '" onclick="ativarCenario(\\'' + no.id + '\\', ' + i + ', this)">' + c.label + '</button>')
    .join("");

  area.innerHTML = '<div class="chip-row">' + chips + '</div><div id="palco-cenario" class="palco-visual"></div>';
  ativarCenario(no.id, 0, null);
  setTimeout(desenharConexoes, 50);
}

window.addEventListener("resize", desenharConexoes);
window.addEventListener("load", desenharConexoes);
selecionarNo("${primeiroId}", document.getElementById("btn-${primeiroId}"));
`;

  return {
    titulo: spec.tituloHeader,
    explicacao: spec.explicacao,
    html,
    css,
    js,
    roteiroSala: spec.roteiroSala,
  };
}
