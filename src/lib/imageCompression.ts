export interface CompressedAvatarResult {
  dataUrl: string;
  sizeKB: number;
  originalSizeKB: number;
  width: number;
  height: number;
  mimeType: string;
}

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

function estimarBytesBase64(dataUrl: string): number {
  const idx = dataUrl.indexOf(",");
  if (idx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(idx + 1);
  return Math.ceil((base64.length * 3) / 4);
}

function carregarImagem(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível ler a imagem selecionada."));
    img.src = url;
  });
}

/**
 * Redimensiona a imagem para um quadrado central (padrão 280x280) e comprime
 * progressivamente em WebP (com fallback JPEG) até atingir o teto seguro para o Firestore.
 */
export async function comprimirAvatarParaWebP(
  file: File,
  options?: { maxDimension?: number; maxBytes?: number }
): Promise<CompressedAvatarResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido (JPG, PNG ou WebP).");
  }
  if (file.type === "image/svg+xml") {
    throw new Error("Arquivos SVG não são permitidos no upload direto.");
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error("A imagem original é muito grande (máximo 15 MB).");
  }

  const maxDimension = options?.maxDimension ?? 280;
  const maxBytes = options?.maxBytes ?? 45 * 1024; // 45 KB
  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await carregarImagem(objectUrl);

    const ladoOrigem = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (ladoOrigem <= 0) {
      throw new Error("Dimensões inválidas na imagem selecionada.");
    }

    const sx = Math.floor(((img.naturalWidth || img.width) - ladoOrigem) / 2);
    const sy = Math.floor(((img.naturalHeight || img.height) - ladoOrigem) / 2);
    const destino = Math.min(maxDimension, ladoOrigem);

    const canvas = document.createElement("canvas");
    canvas.width = destino;
    canvas.height = destino;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Navegador sem suporte a processamento gráfico (Canvas).");
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, ladoOrigem, ladoOrigem, 0, 0, destino, destino);

    const qualidades = [0.84, 0.76, 0.68, 0.58, 0.48];
    let melhorDataUrl = "";
    let mimeUsado = "image/webp";

    for (const q of qualidades) {
      let candidate = canvas.toDataURL("image/webp", q);
      if (!candidate.startsWith("data:image/webp")) {
        mimeUsado = "image/jpeg";
        candidate = canvas.toDataURL("image/jpeg", q);
      } else {
        mimeUsado = "image/webp";
      }

      melhorDataUrl = candidate;
      if (estimarBytesBase64(candidate) <= maxBytes) {
        break;
      }
    }

    const bytesFinais = estimarBytesBase64(melhorDataUrl);
    if (bytesFinais > 62 * 1024) {
      throw new Error("Não foi possível compactar a imagem para menos de 60 KB. Tente outra foto.");
    }

    return {
      dataUrl: melhorDataUrl,
      sizeKB: Math.max(1, Math.round(bytesFinais / 1024)),
      originalSizeKB,
      width: destino,
      height: destino,
      mimeType: mimeUsado,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
