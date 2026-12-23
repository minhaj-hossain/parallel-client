const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";

export const siteConfig = {
  name: process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "Whispr",
  description:
    "Anonymous 1-on-1 text chat for 18+ adults. No sign-up, fast matching, local browser history, and real-time moderation.",
  url: rawSiteUrl.replace(/\/+$/, ""),
  wsUrl: process.env.NEXT_PUBLIC_WS_URL?.trim() || "http://localhost:4000",
  locale: "en_US",
  googleSiteVerification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || "",
} as const;
