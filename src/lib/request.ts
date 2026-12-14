// NextRequest.url can contain the bind address (0.0.0.0) on a LAN server,
// and Cloudflare Tunnel / reverse proxies forward the public domain via X-Forwarded-Host.
// Compare the browser Origin against Host or X-Forwarded-Host (or configured APP_ORIGIN).

const HOST_PATTERN = /^(?:[a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]+(?::\d{1,5})?$|^\[[0-9a-fA-F:]+\](?::\d{1,5})?$/;

export function sanitizeHost(raw: string): string {
  const candidate = raw.split(",")[0].trim();
  return HOST_PATTERN.test(candidate) ? candidate : "";
}

export function clientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf && cf.length <= 64) return cf;
  const xff = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xff && xff.length <= 64) return xff;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64) return realIp;
  return "local";
}

export function publicOrigin(request: Request) {
  if (process.env.APP_ORIGIN) {
    const first = process.env.APP_ORIGIN.split(",").map(s => s.trim()).find(Boolean);
    if (first) {
      try { return new URL(first).origin; } catch {}
    }
  }
  const fwdHost = sanitizeHost(request.headers.get("x-forwarded-host") || "") || sanitizeHost(request.headers.get("host") || "");
  const rawProto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  const fwdProto = rawProto === "https" || rawProto === "http" ? rawProto : (request.url.startsWith("https:") ? "https" : "http");
  if (fwdHost) return `${fwdProto}://${fwdHost}`;
  try { return new URL(request.url).origin; } catch { return "http://localhost:5000"; }
}

export function isHttpsRequest(request: Request) {
  const fwdProto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  return process.env.COOKIE_SECURE === "true" || fwdProto === "https" || request.url.startsWith("https:");
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    const parsed = new URL(origin);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    if (process.env.APP_ORIGIN) {
      const allowed = process.env.APP_ORIGIN.split(",").map(s => s.trim()).filter(Boolean);
      return allowed.some(item => {
        try { return parsed.origin === new URL(item).origin; } catch { return false; }
      });
    }
    const originHost = parsed.host.toLowerCase();
    const directHost = sanitizeHost(request.headers.get("host") || "").toLowerCase();
    const forwardedHost = sanitizeHost(request.headers.get("x-forwarded-host") || "").toLowerCase();
    return Boolean(originHost) && (originHost === directHost || (Boolean(forwardedHost) && originHost === forwardedHost));
  } catch { return false; }
}

export function deviceFromRequest(request: Request) {
  const ua = (request.headers.get("user-agent") || "").slice(0, 240);
  if (!ua) return "Perangkat tidak diketahui";
  const browser =
    /Edg\/([\d.]+)/.exec(ua) ? "Edge" :
    /OPR\/([\d.]+)/.exec(ua) ? "Opera" :
    /Chrome\/([\d.]+)/.exec(ua) && !/Edg\//.test(ua) ? "Chrome" :
    /Firefox\/([\d.]+)/.exec(ua) ? "Firefox" :
    /Safari\/([\d.]+)/.exec(ua) && !/Chrome\//.test(ua) ? "Safari" : "Browser";
  const os =
    /Windows NT/i.test(ua) ? "Windows" :
    /Android/i.test(ua) ? "Android" :
    /iPhone|iPad|iPod/i.test(ua) ? "iOS" :
    /Mac OS X/i.test(ua) ? "macOS" :
    /Linux/i.test(ua) ? "Linux" : "OS lain";
  const device = /Mobi|Android|iPhone/i.test(ua) ? "Mobile" : "Desktop";
  const ip = clientIp(request);
  return `${browser} · ${os} · ${device} · IP ${ip}`;
}
