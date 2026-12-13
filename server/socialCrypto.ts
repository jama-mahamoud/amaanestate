import crypto from "crypto";
import type express from "express";
import { assertPublicHttpsImageUrl } from "./networkSecurity";

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
}

export interface VerifiedSocialAdmin {
  userId: string;
  email: string;
  role: "admin" | "editor" | "local-demo";
  bearerToken: string | null;
}

export type SocialAdminAuthResult =
  | { ok: true; admin: VerifiedSocialAdmin; status?: number; error?: string }
  | { ok: false; status: number; error: string; admin?: VerifiedSocialAdmin };

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

export function getSupabaseRuntime(): SupabaseRuntimeConfig | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() || undefined;
  if (!url || !anonKey) return null;
  return { url, anonKey, serviceRoleKey };
}

export function getSocialAppBaseUrl(): string {
  const raw = (
    process.env.APP_URL ||
    process.env.CANONICAL_SITE_URL ||
    "https://www.amaanestate.com"
  )
    .trim()
    .replace(/\/+$/, "");
  return raw || "https://www.amaanestate.com";
}

export function isSocialTokenEncryptionConfigured(): boolean {
  return Boolean(
    (process.env.SOCIAL_TOKEN_ENCRYPTION_KEY || "").trim() ||
      (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim()
  );
}

function getDerivedAesKey(): Buffer {
  const explicitKey = (process.env.SOCIAL_TOKEN_ENCRYPTION_KEY || "").trim();
  if (explicitKey) {
    return crypto.createHash("sha256").update(`amaan-social:${explicitKey}`).digest();
  }
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (serviceKey) {
    return crypto.createHash("sha256").update(`amaan-social-sb:${serviceKey}`).digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

export function encryptSocialSecret(plainText?: string | null): string | null {
  if (!plainText) return null;
  const key = getDerivedAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSocialSecret(payload?: string | null): string | null {
  if (!payload) return null;
  if (!payload.startsWith("enc:v1:")) {
    return payload;
  }
  const parts = payload.split(":");
  if (parts.length !== 5) return null;
  try {
    const iv = Buffer.from(parts[2], "base64");
    const authTag = Buffer.from(parts[3], "base64");
    const ciphertext = Buffer.from(parts[4], "base64");
    const key = getDerivedAesKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string | string[]): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : cookieHeader || "";
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const segment of raw.split(";")) {
    const eqIdx = segment.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = segment.slice(0, eqIdx).trim();
    const val = segment.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export async function verifySocialAdminRequest(
  req: express.Request
): Promise<SocialAdminAuthResult> {
  const sb = getSupabaseRuntime();
  if (!sb) {
    return {
      ok: true,
      admin: {
        userId: "demo-admin",
        email: "demo@amaanestate.com",
        role: "local-demo",
        bearerToken: null,
      },
    };
  }

  const authHeader = (req.headers.authorization || "").toString().trim();
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Authentication token is required." };
  }

  try {
    const userRes = await fetch(`${sb.url}/auth/v1/user`, {
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userRes.ok) {
      return {
        ok: false,
        status: 401,
        error: "Your editorial session has expired. Please sign in again.",
      };
    }

    const userData = (await userRes.json()) as { id?: string; email?: string };
    if (!userData?.id) {
      return { ok: false, status: 401, error: "Unable to verify Supabase user." };
    }

    const dbKey = sb.serviceRoleKey || token;
    const profileRes = await fetch(
      `${sb.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=id,email,roles(name)&limit=1`,
      {
        headers: {
          apikey: sb.anonKey,
          Authorization: `Bearer ${dbKey}`,
        },
      }
    );

    if (!profileRes.ok) {
      return { ok: false, status: 403, error: "Unable to verify editorial role permissions." };
    }

    const rows = (await profileRes.json()) as Array<{
      id: string;
      email?: string;
      roles?: { name?: string };
    }>;
    const roleName = rows?.[0]?.roles?.name;
    if (roleName !== "admin" && roleName !== "editor") {
      return { ok: false, status: 403, error: "Admin or Editor permissions are required." };
    }

    return {
      ok: true,
      admin: {
        userId: userData.id,
        email: userData.email || rows[0]?.email || "",
        role: roleName,
        bearerToken: token,
      },
    };
  } catch (err) {
    console.error("[Social Studio Auth] Verification failed:", err);
    return { ok: false, status: 500, error: "Failed to verify administrative permissions." };
  }
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<string> {
  const cleaned = (rawUrl || "").trim();
  if (!cleaned) {
    throw new Error("URL is required.");
  }
  const parsed = await assertPublicHttpsImageUrl(cleaned);
  return parsed.toString();
}
