import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "PressiPro — Logiciel de Gestion de Pressing au Sénégal";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          background: "linear-gradient(135deg, #172554 0%, #1d4ed8 55%, #2563eb 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            marginBottom: "32px",
          }}
        >
          <div
            style={{
              width: "76px",
              height: "76px",
              borderRadius: "20px",
              background: "linear-gradient(135deg, #1E3A8A 0%, #2563EB 52%, #3B82F6 100%)",
              border: "2px solid rgba(255,255,255,0.28)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="60" height="60" viewBox="0 0 64 64" fill="none">
              <path
                d="M28.2 18.8C28.2 15.8 30.1 14 32.3 14C34.8 14 36.4 15.7 36.4 17.9C36.4 20.1 34.4 21.3 32 22.7V25.5"
                stroke="#FFFFFF"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M19.5 34.5L11.8 39.2C10.4 40.1 11 42.2 12.7 42.2H20.8"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M44.5 34.5L52.2 39.2C53.6 40.1 53 42.2 51.3 42.2H43.2"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M23.5 28.4C26.1 26.6 29 25.8 32 25.8C35 25.8 37.9 26.6 40.5 28.4L38.7 33.4C36.7 31.9 34.4 31.2 32 31.2C29.6 31.2 27.3 31.9 25.3 33.4L23.5 28.4Z"
                fill="#FFFFFF"
              />
              <path
                d="M21.4 29.8L29.6 39.2L22.6 47.6L17.8 36.8C17.2 35.4 17.6 33.7 18.7 32.6L21.4 29.8Z"
                fill="#FFFFFF"
              />
              <path
                d="M42.6 29.8L34.4 39.2L41.4 47.6L46.2 36.8C46.8 35.4 46.4 33.7 45.3 32.6L42.6 29.8Z"
                fill="#FFFFFF"
              />
              <circle cx="32" cy="44.2" r="1.9" fill="#FFFFFF" />
              <path
                d="M48.5 18.5L50.1 22.4L54 24L50.1 25.6L48.5 29.5L46.9 25.6L43 24L46.9 22.4L48.5 18.5Z"
                fill="#FFFFFF"
              />
            </svg>
          </div>
          <span
            style={{
              fontSize: "56px",
              fontWeight: 800,
              display: "flex",
            }}
          >
            <span style={{ color: "#ffffff" }}>Pressi</span>
            <span style={{ color: "#93C5FD" }}>Pro</span>
          </span>
        </div>
        <div
          style={{
            fontSize: "32px",
            fontWeight: 600,
            color: "rgba(255,255,255,0.9)",
            textAlign: "center",
            maxWidth: "800px",
            lineHeight: 1.4,
          }}
        >
          Logiciel de Gestion de Pressing au Sénégal
        </div>
        <div
          style={{
            fontSize: "20px",
            color: "rgba(255,255,255,0.75)",
            marginTop: "20px",
            textAlign: "center",
            maxWidth: "700px",
          }}
        >
          Commandes · Paiements Wave/OM · Reçus PDF · Dashboard temps réel
        </div>
        <div
          style={{
            display: "flex",
            gap: "12px",
            marginTop: "40px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              color: "#2563eb",
              padding: "12px 32px",
              borderRadius: "12px",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            Démarrage gratuit — pressipro.vercel.app
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
