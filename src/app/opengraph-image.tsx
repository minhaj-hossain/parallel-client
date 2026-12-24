import { ImageResponse } from "next/og";
import { siteConfig } from "@/lib/siteConfig";

export const alt = `${siteConfig.name} — Anonymous 1-on-1 Chat`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0B132B",
          backgroundImage:
            "radial-gradient(circle at 50% 0%, rgba(91, 192, 190, 0.18), transparent 55%)",
          color: "#F0F4F8",
          padding: "64px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 96,
            height: 96,
            borderRadius: 28,
            backgroundColor: "#1C2541",
            border: "1px solid #2B3A5E",
            marginBottom: 32,
          }}
        >
          <svg
            width="56"
            height="56"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 7.5A9.5 9.5 0 0 0 12 24.5"
              stroke="#5BC0BE"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M20 7.5A9.5 9.5 0 0 1 20 24.5"
              stroke="#5BC0BE"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <circle cx="16" cy="16" r="2.2" fill="#5BC0BE" />
          </svg>
        </div>

        <div
          style={{
            fontSize: 72,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.05,
            marginBottom: 20,
          }}
        >
          {siteConfig.name}
        </div>

        <div
          style={{
            fontSize: 30,
            color: "#94A3B8",
            textAlign: "center",
            maxWidth: 780,
            lineHeight: 1.4,
          }}
        >
          Anonymous 1-on-1 text chat for 18+ adults. Instant match, zero sign-up.
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 40,
            padding: "12px 28px",
            borderRadius: 9999,
            backgroundColor: "#1C2541",
            border: "1px solid #2B3A5E",
            color: "#5BC0BE",
            fontSize: 22,
            fontWeight: 600,
          }}
        >
          18+ · No account · Saved only in your browser
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
