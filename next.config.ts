import type { NextConfig } from "next";

const extraOrigins = (process.env.ALLOWED_DEV_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
const isDev = process.env.NODE_ENV !== "production";

const noCacheHeaders = [
  { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
  { key: "CDN-Cache-Control", value: "no-store" },
  { key: "Cloudflare-CDN-Cache-Control", value: "no-store" },
  { key: "Vary", value: "Cookie" }
];

const cspDirectives = [
  "default-src 'self'",
  isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  isDev ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ["erapor.pkbmcahayailmu.sch.id", "*.pkbmcahayailmu.sch.id", "localhost", "127.0.0.1", ...extraOrigins],
  serverExternalPackages: ["playwright", "read-excel-file", "write-excel-file"],
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Content-Security-Policy", value: cspDirectives },
          ...(!isDev ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
          ...(isDev ? noCacheHeaders : [])
        ]
      },
      ...(!isDev
        ? [{
            source: "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)",
            headers: noCacheHeaders
          }]
        : [])
    ];
  }
};

export default config;
