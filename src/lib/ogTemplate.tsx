import { ImageResponse } from "next/og";

export interface OgCardConfig {
  badge: string;
  titulo: string;
  subtitulo: string;
  tags: string[];
  accentHex?: string;
  rotaLabel: string;
}

export const OG_SIZE = { width: 1200, height: 630 };

export function gerarOgImageResponse(config: OgCardConfig): ImageResponse {
  const accent = config.accentHex || "#f97316";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #061224 0%, #0b1d38 55%, #13284a 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Glow decorativo superior direito */}
        <div
          style={{
            position: "absolute",
            top: "-120px",
            right: "-80px",
            width: "460px",
            height: "460px",
            borderRadius: "9999px",
            background: accent,
            opacity: 0.16,
            filter: "blur(90px)",
            display: "flex",
          }}
        />

        {/* Topo: Marca + Badge */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "10px 20px",
              borderRadius: "9999px",
              background: "rgba(255,255,255,0.06)",
              border: `1.5px solid ${accent}`,
              color: "#fde68a",
              fontSize: "20px",
              fontWeight: 800,
              letterSpacing: "0.06em",
            }}
          >
            <span>{config.badge}</span>
          </div>

          <div
            style={{
              display: "flex",
              fontSize: "18px",
              fontWeight: 700,
              color: "#94a3b8",
            }}
          >
            {config.rotaLabel}
          </div>
        </div>

        {/* Centro: Título e Subtítulo */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "1020px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "62px",
              fontWeight: 900,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              color: "#ffffff",
            }}
          >
            {config.titulo}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "27px",
              fontWeight: 500,
              lineHeight: 1.38,
              color: "#cbd5e1",
            }}
          >
            {config.subtitulo}
          </div>
        </div>

        {/* Rodapé: Tags + Identidade PFT */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            paddingTop: "24px",
          }}
        >
          <div style={{ display: "flex", gap: "12px" }}>
            {config.tags.map((tag) => (
              <div
                key={tag}
                style={{
                  display: "flex",
                  padding: "8px 18px",
                  borderRadius: "12px",
                  background: "rgba(15, 23, 42, 0.75)",
                  border: "1px solid rgba(148, 163, 184, 0.25)",
                  color: "#e2e8f0",
                  fontSize: "18px",
                  fontWeight: 700,
                }}
              >
                {tag}
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              fontSize: "20px",
              fontWeight: 800,
              color: accent,
            }}
          >
            <span>Trilha Tech • EREM Barão de Exu</span>
          </div>
        </div>
      </div>
    ),
    OG_SIZE
  );
}
