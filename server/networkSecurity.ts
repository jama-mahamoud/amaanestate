import dns from "node:dns";
import net from "node:net";

export function isDisallowedIpAddress(ip: string): boolean {
  const clean = ip.toLowerCase().replace(/^::ffff:/, "");
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === "::" || clean === "::1") return true;
    if (clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd")) return true;
    return false;
  }
  return true;
}

export async function assertPublicHttpsImageUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS URLs are allowed");
  }
  if (parsed.username || parsed.password || (parsed.port && parsed.port !== "443")) {
    throw new Error("Disallowed URL authority");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Local hostnames are disallowed");
  }
  if (net.isIP(host)) {
    if (isDisallowedIpAddress(host)) throw new Error("Disallowed IP address");
    return parsed;
  }
  const records = await dns.promises.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error("Hostname resolution failed");
  }
  for (const record of records) {
    if (isDisallowedIpAddress(record.address)) {
      throw new Error("Resolved private IP is disallowed");
    }
  }
  return parsed;
}

export async function fetchVerifiedPublicHttpsImageBuffer(
  rawUrl: string,
  options?: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number }
): Promise<{ buffer: Buffer; contentType: string }> {
  const timeoutMs = options?.timeoutMs ?? 8000;
  const maxBytes = options?.maxBytes ?? 10 * 1024 * 1024;
  const maxRedirects = options?.maxRedirects ?? 2;

  let currentUrl = await assertPublicHttpsImageUrl(rawUrl);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(currentUrl.toString(), {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
          "User-Agent": "AmaanEstate-OGImageGenerator/1.0",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location || hop >= maxRedirects) {
          throw new Error("Disallowed redirect while fetching image");
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertPublicHttpsImageUrl(nextUrl);
        continue;
      }

      if (!response.ok) {
        throw new Error(`Upstream image returned HTTP ${response.status}`);
      }

      const contentType = String(response.headers.get("content-type") || "").toLowerCase();
      if (contentType && !contentType.startsWith("image/") && !contentType.includes("octet-stream")) {
        throw new Error("Upstream URL did not return an image content type");
      }

      const declaredLength = Number(response.headers.get("content-length") || 0);
      if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
        throw new Error("Upstream image exceeds maximum allowed size");
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > maxBytes) {
        throw new Error("Upstream image buffer invalid or exceeds size limit");
      }

      return {
        buffer: Buffer.from(arrayBuffer),
        contentType: contentType || "image/jpeg",
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error("Too many redirects while fetching image");
}
