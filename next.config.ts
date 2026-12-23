import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

function buildConnectSrc(): string {
  const sources = new Set<string>(["'self'"]);
  const rawWsUrl = process.env.NEXT_PUBLIC_WS_URL?.trim() || "http://localhost:4000";

  try {
    const parsed = new URL(rawWsUrl);
    const wsProtocol =
      parsed.protocol === "https:" || parsed.protocol === "wss:" ? "wss:" : "ws:";
    const httpProtocol =
      parsed.protocol === "https:" || parsed.protocol === "wss:" ? "https:" : "http:";

    sources.add(`${httpProtocol}//${parsed.host}`);
    sources.add(`${wsProtocol}//${parsed.host}`);
  } catch {
    // Invalid URL falls back safely to 'self'
  }

  return Array.from(sources).join(" ");
}

const scriptSrc = isProd
  ? "script-src 'self' 'unsafe-inline'"
  : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

const cspHeader = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${buildConnectSrc()}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const baseSecurityHeaders = [
  { key: "Content-Security-Policy", value: cspHeader },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(isProd
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const privateNoReferrer = [{ key: "Referrer-Policy", value: "no-referrer" }];
    const staffSlug = process.env.STAFF_ROUTE_SLUG?.trim().replace(/^\/+|\/+$/g, "");

    return [
      { source: "/(.*)", headers: baseSecurityHeaders },
      { source: "/chat", headers: privateNoReferrer },
      { source: "/chat/:path*", headers: privateNoReferrer },
      { source: "/friends", headers: privateNoReferrer },
      { source: "/friends/:path*", headers: privateNoReferrer },
      ...(staffSlug
        ? [
            { source: `/${staffSlug}`, headers: privateNoReferrer },
            { source: `/${staffSlug}/:path*`, headers: privateNoReferrer },
          ]
        : []),
    ];
  },
  async rewrites() {
    const apiBase = (
      process.env.API_PROXY_TARGET ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:4000"
    ).replace(/\/+$/, "");

    return [
      { source: "/api/auth/:path*", destination: `${apiBase}/api/auth/:path*` },
      { source: "/api/mod/:path*", destination: `${apiBase}/api/mod/:path*` },
      { source: "/api/admin/:path*", destination: `${apiBase}/api/admin/:path*` },
    ];
  },
};

export default nextConfig;
