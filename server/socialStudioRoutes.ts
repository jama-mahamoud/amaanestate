import crypto from "crypto";
import fs from "fs";
import type express from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { ALL_SEED_EDITORIAL_ARTICLES } from "../src/data/allArticles";
import {
  formatMarketCurrency,
  formatMarketTrend,
  resolveCityMarketBasis,
  resolveComparisonCanonicalUrl,
  resolveComparisonSocialImageMetadata,
  resolveMarketSocialImageMetadata,
  resolveReportCanonicalUrl,
  slugifyMarketSegment,
} from "../src/lib/globalMarkets";
import {
  assertSafeExternalUrl,
  decryptSocialSecret,
  encryptSocialSecret,
  getSocialAppBaseUrl,
  getSupabaseRuntime,
  isSocialTokenEncryptionConfigured,
  parseCookies,
  sha256Hex,
  timingSafeEqualHex,
  verifySocialAdminRequest,
} from "./socialCrypto";

export type SocialPlatform = "facebook" | "linkedin" | "instagram" | "x";
export type SocialSourceType = "article" | "market_report" | "comparison";

interface StoredConnectionRow {
  id?: string;
  platform: SocialPlatform;
  status: "disconnected" | "profile_only" | "connected" | "expired" | "error";
  account_name: string | null;
  account_handle: string | null;
  profile_url: string | null;
  external_account_id: string | null;
  page_id: string | null;
  page_name: string | null;
  granted_scopes: string[];
  can_publish: boolean;
  access_token_encrypted: string | null;
  refresh_token_encrypted: string | null;
  token_expires_at: string | null;
  metadata: Record<string, any>;
  last_verified_at: string | null;
  last_error: string | null;
  connected_by: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SocialPostVariantRecord {
  id: string;
  post_id: string;
  platform: SocialPlatform;
  enabled: boolean;
  headline: string;
  body: string;
  short_description: string;
  verified_facts: string[];
  hashtags: string[];
  cta: string;
  target_url: string;
  image_url: string | null;
  image_alt: string | null;
  platform_status:
    | "draft"
    | "ready_for_review"
    | "approved"
    | "scheduled_manually"
    | "shared_manually"
    | "published_manually"
    | "scheduled"
    | "publishing"
    | "published"
    | "failed"
    | "manual_ready"
    | "manual_shared"
    | "cancelled";
  external_post_id: string | null;
  external_post_url: string | null;
  idempotency_key: string;
  published_at: string | null;
  manual_shared_at?: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocialPostRecord {
  id: string;
  source_type: SocialSourceType;
  source_id: string;
  source_slug: string;
  source_title: string;
  source_url: string;
  source_updated_at: string | null;
  source_content_hash: string | null;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  image_url: string | null;
  image_alt: string | null;
  status:
    | "draft"
    | "ready_for_review"
    | "approved"
    | "scheduled_manually"
    | "shared_manually"
    | "published_manually"
    | "scheduled"
    | "publishing"
    | "published"
    | "partially_published"
    | "failed"
    | "cancelled";
  scheduled_for: string | null;
  manual_shared_at?: string | null;
  timezone: string;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  variants: SocialPostVariantRecord[];
}

export interface SocialPublishLogRecord {
  id: string;
  post_id: string | null;
  variant_id: string | null;
  platform: SocialPlatform | "system";
  action: string;
  status: "success" | "failed" | "skipped" | "info";
  request_summary: Record<string, any>;
  response_summary: Record<string, any>;
  error_message: string | null;
  actor_id: string | null;
  created_at: string;
}

export interface SocialSourceItem {
  sourceType: SocialSourceType;
  id: string;
  slug: string;
  title: string;
  status: string;
  categoryOrRegion: string;
  summary: string;
  plainBody: string;
  verifiedMetrics: string[];
  canonicalUrl: string;
  imageUrl: string | null;
  imageAlt: string;
  updatedAt: string | null;
  publishedAt: string | null;
  contentHash: string;
}

interface LocalSocialStudioStore {
  connections: StoredConnectionRow[];
  posts: SocialPostRecord[];
  logs: SocialPublishLogRecord[];
}

const LOCAL_STORE_FILE = "/tmp/amaanestate_social_studio.json";
const GA4_MEASUREMENT_ID = "G-F9LW304JWK";
const CANONICAL_ORIGIN = "https://www.amaanestate.com";
const LINKEDIN_TARGET_PROFILE_URL = "https://www.linkedin.com/in/jama-abdulahi-6bb0a7195/";
const FACEBOOK_DEFAULT_PAGE_URL = "https://facebook.com/amaanestate";

const DEV_PREVIEW_BASE = "https://ais-dev-lmppa4g25qlh4dmpkqrps4-294071819485.us-east1.run.app";
const SHARED_PREVIEW_BASE = "https://ais-pre-lmppa4g25qlh4dmpkqrps4-294071819485.us-east1.run.app";

const pendingOAuthStates = new Map<
  string,
  {
    platform: "linkedin" | "facebook";
    nonceHash: string;
    userId: string;
    bearerToken: string | null;
    createdAt: number;
  }
>();

const activePublishLocks = new Set<string>();
let schedulerRunning = false;

function defaultSeedConnections(): StoredConnectionRow[] {
  const now = new Date().toISOString();
  return [
    {
      platform: "facebook",
      status: "profile_only",
      account_name: "AMAAN ESTATE",
      account_handle: "amaanestate",
      profile_url: FACEBOOK_DEFAULT_PAGE_URL,
      external_account_id: null,
      page_id: null,
      page_name: null,
      granted_scopes: [],
      can_publish: false,
      access_token_encrypted: null,
      refresh_token_encrypted: null,
      token_expires_at: null,
      metadata: {
        mode: "manual_sharing",
        note: "Manual sharing available to https://facebook.com/amaanestate. Automatic publishing is not enabled.",
      },
      last_verified_at: null,
      last_error: null,
      connected_by: null,
      created_at: now,
      updated_at: now,
    },
    {
      platform: "linkedin",
      status: "profile_only",
      account_name: "Jama Abdulahi",
      account_handle: "jama-abdulahi-6bb0a7195",
      profile_url: LINKEDIN_TARGET_PROFILE_URL,
      external_account_id: null,
      page_id: null,
      page_name: null,
      granted_scopes: [],
      can_publish: false,
      access_token_encrypted: null,
      refresh_token_encrypted: null,
      token_expires_at: null,
      metadata: {
        destinationType: "personal_profile",
        mode: "manual_sharing",
        note: "Manual sharing available to https://www.linkedin.com/in/jama-abdulahi-6bb0a7195/. Automatic publishing is not enabled.",
      },
      last_verified_at: null,
      last_error: null,
      connected_by: null,
      created_at: now,
      updated_at: now,
    },
    {
      platform: "instagram",
      status: "disconnected",
      account_name: "AMAAN ESTATE",
      account_handle: "amaanestate",
      profile_url: "https://instagram.com/amaanestate",
      external_account_id: null,
      page_id: null,
      page_name: null,
      granted_scopes: [],
      can_publish: false,
      access_token_encrypted: null,
      refresh_token_encrypted: null,
      token_expires_at: null,
      metadata: { planned: true },
      last_verified_at: null,
      last_error: null,
      connected_by: null,
      created_at: now,
      updated_at: now,
    },
    {
      platform: "x",
      status: "disconnected",
      account_name: "AMAAN ESTATE",
      account_handle: "amaanestate",
      profile_url: null,
      external_account_id: null,
      page_id: null,
      page_name: null,
      granted_scopes: [],
      can_publish: false,
      access_token_encrypted: null,
      refresh_token_encrypted: null,
      token_expires_at: null,
      metadata: { planned: true },
      last_verified_at: null,
      last_error: null,
      connected_by: null,
      created_at: now,
      updated_at: now,
    },
  ];
}

function readLocalStore(): LocalSocialStudioStore {
  try {
    if (fs.existsSync(LOCAL_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_FILE, "utf8")) as Partial<LocalSocialStudioStore>;
      const defaults = defaultSeedConnections();
      const map = new Map<SocialPlatform, StoredConnectionRow>();
      for (const c of defaults) map.set(c.platform, c);
      if (Array.isArray(parsed.connections)) {
        for (const c of parsed.connections) {
          if (c?.platform) map.set(c.platform, c);
        }
      }
      return {
        connections: Array.from(map.values()),
        posts: Array.isArray(parsed.posts) ? parsed.posts : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      };
    }
  } catch {
    // ignore corrupt temp cache
  }
  return {
    connections: defaultSeedConnections(),
    posts: [],
    logs: [],
  };
}

function writeLocalStore(store: LocalSocialStudioStore): void {
  try {
    fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // ignore read-only fs in serverless edge fallback
  }
}

function isMissingRelationOrColumn(status: number, text: string): boolean {
  return (
    status === 404 ||
    text.includes("PGRST205") ||
    text.includes("PGRST204") ||
    text.includes("42P01") ||
    text.includes("42703") ||
    text.includes("23514") ||
    text.includes("does not exist")
  );
}

function stripHtml(html?: string | null): string {
  return (html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function computeSourceContentHash(parts: Array<string | number | null | undefined>): string {
  return sha256Hex(parts.map((p) => String(p ?? "")).join("|"));
}

function buildUtmUrl(
  baseUrl: string,
  params: {
    utm_source: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
  }
): string {
  try {
    const parsed = new URL(baseUrl);
    if (params.utm_source) parsed.searchParams.set("utm_source", params.utm_source);
    if (params.utm_medium) parsed.searchParams.set("utm_medium", params.utm_medium);
    if (params.utm_campaign) parsed.searchParams.set("utm_campaign", params.utm_campaign);
    if (params.utm_content) parsed.searchParams.set("utm_content", params.utm_content);
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

function sanitizeConnectionForClient(row: StoredConnectionRow) {
  return {
    platform: row.platform,
    status: row.status,
    accountName: row.account_name,
    accountHandle: row.account_handle,
    profileUrl: row.profile_url,
    externalAccountId: row.external_account_id,
    pageId: row.page_id,
    pageName: row.page_name,
    grantedScopes: Array.isArray(row.granted_scopes) ? row.granted_scopes : [],
    canPublish: Boolean(row.can_publish),
    hasStoredToken: Boolean(row.access_token_encrypted),
    tokenExpiresAt: row.token_expires_at,
    metadata: row.metadata || {},
    lastVerifiedAt: row.last_verified_at,
    lastError: row.last_error,
    updatedAt: row.updated_at || null,
  };
}

function getOAuthRedirectUri(platform: "linkedin" | "facebook"): string {
  return `${getSocialAppBaseUrl()}/api/social/oauth/${platform}/callback`;
}

function getAllCallbackUrls(platform: "linkedin" | "facebook") {
  return {
    configured: getOAuthRedirectUri(platform),
    development: `${DEV_PREVIEW_BASE}/api/social/oauth/${platform}/callback`,
    sharedPreview: `${SHARED_PREVIEW_BASE}/api/social/oauth/${platform}/callback`,
    production: `${CANONICAL_ORIGIN}/api/social/oauth/${platform}/callback`,
  };
}

function buildOAuthStateSigningSecret(): string {
  return (
    (process.env.SOCIAL_TOKEN_ENCRYPTION_KEY || "").trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() ||
    (process.env.LINKEDIN_CLIENT_SECRET || "").trim() ||
    (process.env.FACEBOOK_APP_SECRET || "").trim() ||
    "amaanestate-ephemeral-social-oauth"
  );
}

function createSignedOAuthState(
  platform: "linkedin" | "facebook",
  userId: string,
  nonce: string
): string {
  const payload = Buffer.from(
    JSON.stringify({
      platform,
      userId,
      nonceHash: sha256Hex(nonce),
      exp: Date.now() + 15 * 60_000,
      r: crypto.randomBytes(8).toString("hex"),
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", buildOAuthStateSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyStatelessSignedOAuthState(
  state: string,
  expectedPlatform: "linkedin" | "facebook"
): { platform: "linkedin" | "facebook"; userId: string; nonceHash: string } | null {
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", buildOAuthStateSigningSecret())
    .update(payload)
    .digest("base64url");
  if (sig !== expectedSig) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (parsed.platform !== expectedPlatform) return null;
    if (!parsed.exp || Date.now() > Number(parsed.exp)) return null;
    return {
      platform: parsed.platform,
      userId: String(parsed.userId || "admin"),
      nonceHash: String(parsed.nonceHash || ""),
    };
  } catch {
    return null;
  }
}

async function fetchConnectionsStore(bearerToken?: string | null): Promise<{
  connections: StoredConnectionRow[];
  schemaPending: boolean;
}> {
  const sb = getSupabaseRuntime();
  const dbToken = sb?.serviceRoleKey || bearerToken || null;
  if (!sb || !dbToken) {
    return { connections: readLocalStore().connections, schemaPending: false };
  }

  try {
    const res = await fetch(`${sb.url}/rest/v1/social_connections?select=*&order=platform.asc`, {
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${dbToken}`,
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      if (isMissingRelationOrColumn(res.status, text)) {
        return { connections: readLocalStore().connections, schemaPending: true };
      }
      return { connections: readLocalStore().connections, schemaPending: false };
    }
    const rows = (await res.json()) as StoredConnectionRow[];
    const map = new Map<SocialPlatform, StoredConnectionRow>();
    for (const def of defaultSeedConnections()) map.set(def.platform, def);
    for (const row of Array.isArray(rows) ? rows : []) {
      map.set(row.platform, row);
    }
    return { connections: Array.from(map.values()), schemaPending: false };
  } catch {
    return { connections: readLocalStore().connections, schemaPending: true };
  }
}

async function upsertConnectionStore(
  row: Partial<StoredConnectionRow> & { platform: SocialPlatform },
  bearerToken?: string | null
): Promise<{ connection: StoredConnectionRow; schemaPending: boolean }> {
  const now = new Date().toISOString();
  const existingLocal = readLocalStore();
  const base =
    existingLocal.connections.find((c) => c.platform === row.platform) ||
    defaultSeedConnections().find((c) => c.platform === row.platform)!;
  const merged: StoredConnectionRow = {
    ...base,
    ...row,
    updated_at: now,
  };

  // Update local fallback mirror
  const idx = existingLocal.connections.findIndex((c) => c.platform === row.platform);
  if (idx >= 0) existingLocal.connections[idx] = merged;
  else existingLocal.connections.push(merged);
  writeLocalStore(existingLocal);

  const sb = getSupabaseRuntime();
  const dbToken = sb?.serviceRoleKey || bearerToken || null;
  if (!sb || !dbToken) {
    return { connection: merged, schemaPending: false };
  }

  try {
    const res = await fetch(`${sb.url}/rest/v1/social_connections?on_conflict=platform`, {
      method: "POST",
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${dbToken}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify({
        platform: merged.platform,
        status: merged.status,
        account_name: merged.account_name,
        account_handle: merged.account_handle,
        profile_url: merged.profile_url,
        external_account_id: merged.external_account_id,
        page_id: merged.page_id,
        page_name: merged.page_name,
        granted_scopes: merged.granted_scopes || [],
        can_publish: Boolean(merged.can_publish),
        access_token_encrypted: merged.access_token_encrypted,
        refresh_token_encrypted: merged.refresh_token_encrypted,
        token_expires_at: merged.token_expires_at,
        metadata: merged.metadata || {},
        last_verified_at: merged.last_verified_at,
        last_error: merged.last_error,
        connected_by: merged.connected_by,
        updated_at: now,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      if (isMissingRelationOrColumn(res.status, errText)) {
        return { connection: merged, schemaPending: true };
      }
    } else {
      const saved = (await res.json()) as StoredConnectionRow[];
      if (Array.isArray(saved) && saved[0]) {
        return { connection: saved[0], schemaPending: false };
      }
    }
  } catch {
    return { connection: merged, schemaPending: true };
  }

  return { connection: merged, schemaPending: false };
}

async function appendAuditLog(
  entry: Omit<SocialPublishLogRecord, "id" | "created_at">,
  bearerToken?: string | null
): Promise<void> {
  const fullEntry: SocialPublishLogRecord = {
    ...entry,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };

  const local = readLocalStore();
  local.logs.unshift(fullEntry);
  local.logs = local.logs.slice(0, 250);
  writeLocalStore(local);

  const sb = getSupabaseRuntime();
  const dbToken = sb?.serviceRoleKey || bearerToken || null;
  if (!sb || !dbToken) return;

  try {
    await fetch(`${sb.url}/rest/v1/social_publish_logs`, {
      method: "POST",
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${dbToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        post_id: entry.post_id,
        variant_id: entry.variant_id,
        platform: entry.platform,
        action: entry.action,
        status: entry.status,
        request_summary: entry.request_summary || {},
        response_summary: entry.response_summary || {},
        error_message: entry.error_message || null,
        actor_id:
          entry.actor_id && entry.actor_id !== "demo-admin" ? entry.actor_id : null,
      }),
    });
  } catch {
    // Non-blocking audit log write
  }
}

async function fetchPostsStore(bearerToken?: string | null): Promise<{
  posts: SocialPostRecord[];
  logs: SocialPublishLogRecord[];
  schemaPending: boolean;
}> {
  const sb = getSupabaseRuntime();
  const dbToken = sb?.serviceRoleKey || bearerToken || null;
  if (!sb || !dbToken) {
    const local = readLocalStore();
    return { posts: local.posts, logs: local.logs, schemaPending: false };
  }

  try {
    const [postsRes, variantsRes, logsRes] = await Promise.all([
      fetch(`${sb.url}/rest/v1/social_posts?select=*&order=created_at.desc&limit=200`, {
        headers: { apikey: sb.anonKey, Authorization: `Bearer ${dbToken}` },
      }),
      fetch(`${sb.url}/rest/v1/social_post_variants?select=*&order=platform.asc&limit=800`, {
        headers: { apikey: sb.anonKey, Authorization: `Bearer ${dbToken}` },
      }),
      fetch(`${sb.url}/rest/v1/social_publish_logs?select=*&order=created_at.desc&limit=150`, {
        headers: { apikey: sb.anonKey, Authorization: `Bearer ${dbToken}` },
      }),
    ]);

    if (!postsRes.ok || !variantsRes.ok) {
      const txt = await postsRes.text().catch(() => "");
      if (isMissingRelationOrColumn(postsRes.status, txt) || variantsRes.status === 404) {
        const local = readLocalStore();
        return { posts: local.posts, logs: local.logs, schemaPending: true };
      }
      const local = readLocalStore();
      return { posts: local.posts, logs: local.logs, schemaPending: false };
    }

    const rawPosts = (await postsRes.json()) as any[];
    const rawVariants = (await variantsRes.json()) as SocialPostVariantRecord[];
    const rawLogs = logsRes.ok ? ((await logsRes.json()) as SocialPublishLogRecord[]) : [];

    const variantsByPost = new Map<string, SocialPostVariantRecord[]>();
    for (const v of Array.isArray(rawVariants) ? rawVariants : []) {
      const list = variantsByPost.get(v.post_id) || [];
      list.push({
        ...v,
        verified_facts: Array.isArray(v.verified_facts) ? v.verified_facts : [],
        hashtags: Array.isArray(v.hashtags) ? v.hashtags : [],
      });
      variantsByPost.set(v.post_id, list);
    }

    const hydrated: SocialPostRecord[] = (Array.isArray(rawPosts) ? rawPosts : []).map((p) => ({
      ...p,
      variants: variantsByPost.get(p.id) || [],
    }));

    return {
      posts: hydrated,
      logs: Array.isArray(rawLogs) ? rawLogs : [],
      schemaPending: false,
    };
  } catch {
    const local = readLocalStore();
    return { posts: local.posts, logs: local.logs, schemaPending: true };
  }
}

async function savePostStore(
  post: SocialPostRecord,
  bearerToken?: string | null
): Promise<{ post: SocialPostRecord; schemaPending: boolean }> {
  // Mirror in local store when Supabase is unconfigured or schema pending
  const sb = getSupabaseRuntime();
  const dbToken = sb?.serviceRoleKey || bearerToken || null;
  if (!sb || !dbToken) {
    const local = readLocalStore();
    const idx = local.posts.findIndex((p) => p.id === post.id);
    if (idx >= 0) local.posts[idx] = post;
    else local.posts.unshift(post);
    writeLocalStore(local);
    return { post, schemaPending: false };
  }

  try {
    const postRes = await fetch(`${sb.url}/rest/v1/social_posts?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${dbToken}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify({
        id: post.id,
        source_type: post.source_type,
        source_id: post.source_id,
        source_slug: post.source_slug,
        source_title: post.source_title,
        source_url: post.source_url,
        source_updated_at: post.source_updated_at,
        source_content_hash: post.source_content_hash,
        utm_source: post.utm_source,
        utm_medium: post.utm_medium,
        utm_campaign: post.utm_campaign,
        utm_content: post.utm_content,
        image_url: post.image_url,
        image_alt: post.image_alt,
        status: post.status,
        scheduled_for: post.scheduled_for,
        manual_shared_at: post.manual_shared_at || null,
        timezone: post.timezone || "UTC",
        approved_by:
          post.approved_by && post.approved_by !== "demo-admin" ? post.approved_by : null,
        approved_at: post.approved_at,
        created_by:
          post.created_by && post.created_by !== "demo-admin" ? post.created_by : null,
        updated_at: post.updated_at,
      }),
    });

    if (!postRes.ok) {
      const errText = await postRes.text().catch(() => "");
      if (isMissingRelationOrColumn(postRes.status, errText)) {
        const local = readLocalStore();
        const idx = local.posts.findIndex((p) => p.id === post.id);
        if (idx >= 0) local.posts[idx] = post;
        else local.posts.unshift(post);
        writeLocalStore(local);
        return { post, schemaPending: true };
      }
      throw new Error(errText || `Failed to save social post (${postRes.status})`);
    }

    if (post.variants.length > 0) {
      const variantRes = await fetch(
        `${sb.url}/rest/v1/social_post_variants?on_conflict=post_id,platform`,
        {
          method: "POST",
          headers: {
            apikey: sb.anonKey,
            Authorization: `Bearer ${dbToken}`,
            "Content-Type": "application/json",
            Prefer: "resolution=merge-duplicates,return=representation",
          },
          body: JSON.stringify(
            post.variants.map((v) => ({
              id: v.id,
              post_id: post.id,
              platform: v.platform,
              enabled: v.enabled,
              headline: v.headline,
              body: v.body,
              short_description: v.short_description,
              verified_facts: v.verified_facts || [],
              hashtags: v.hashtags || [],
              cta: v.cta,
              target_url: v.target_url,
              image_url: v.image_url,
              image_alt: v.image_alt,
              platform_status: v.platform_status,
              external_post_id: v.external_post_id,
              external_post_url: v.external_post_url,
              idempotency_key: v.idempotency_key,
              published_at: v.published_at,
              manual_shared_at: v.manual_shared_at || null,
              last_error: v.last_error,
              updated_at: v.updated_at,
            }))
          ),
        }
      );
      if (!variantRes.ok) {
        const errText = await variantRes.text().catch(() => "");
        if (isMissingRelationOrColumn(variantRes.status, errText)) {
          const local = readLocalStore();
          const idx = local.posts.findIndex((p) => p.id === post.id);
          if (idx >= 0) local.posts[idx] = post;
          else local.posts.unshift(post);
          writeLocalStore(local);
          return { post, schemaPending: true };
        }
      }
    }

    return { post, schemaPending: false };
  } catch (err) {
    console.warn("[Social Studio] Falling back to local store:", err);
    const local = readLocalStore();
    const idx = local.posts.findIndex((p) => p.id === post.id);
    if (idx >= 0) local.posts[idx] = post;
    else local.posts.unshift(post);
    writeLocalStore(local);
    return { post, schemaPending: true };
  }
}

async function deletePostStore(
  postId: string,
  bearerToken?: string | null
): Promise<{ deleted: boolean; schemaPending: boolean }> {
  const local = readLocalStore();
  local.posts = local.posts.filter((p) => p.id !== postId);
  writeLocalStore(local);

  const sb = getSupabaseRuntime();
  const dbToken = sb?.serviceRoleKey || bearerToken || null;
  if (!sb || !dbToken) return { deleted: true, schemaPending: false };

  try {
    const res = await fetch(`${sb.url}/rest/v1/social_posts?id=eq.${encodeURIComponent(postId)}`, {
      method: "DELETE",
      headers: {
        apikey: sb.anonKey,
        Authorization: `Bearer ${dbToken}`,
      },
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { deleted: true, schemaPending: isMissingRelationOrColumn(res.status, txt) };
    }
    return { deleted: true, schemaPending: false };
  } catch {
    return { deleted: true, schemaPending: true };
  }
}

async function loadCmsSources(bearerToken?: string | null): Promise<SocialSourceItem[]> {
  const items: SocialSourceItem[] = [];
  const sb = getSupabaseRuntime();
  const authKey = sb?.serviceRoleKey || bearerToken || sb?.anonKey || "";

  let loadedArticles: any[] = [];
  let loadedMarkets: any[] = [];
  let loadedComparisons: any[] = [];
  let loadedComparisonCities: any[] = [];

  if (sb && authKey) {
    try {
      const [artRes, mktRes, cmpRes, cmpCitiesRes] = await Promise.all([
        fetch(
          `${sb.url}/rest/v1/articles?select=id,title,slug,excerpt,content,featured_image,featured_image_alt,og_image,status,published_at,updated_at,created_at,categories(name,slug)&order=updated_at.desc&limit=200`,
          { headers: { apikey: sb.anonKey, Authorization: `Bearer ${authKey}` } }
        ),
        fetch(
          `${sb.url}/rest/v1/global_market_reports?select=*&order=updated_at.desc&limit=200`,
          { headers: { apikey: sb.anonKey, Authorization: `Bearer ${authKey}` } }
        ),
        fetch(
          `${sb.url}/rest/v1/global_market_comparisons?select=*&order=updated_at.desc&limit=200`,
          { headers: { apikey: sb.anonKey, Authorization: `Bearer ${authKey}` } }
        ),
        fetch(
          `${sb.url}/rest/v1/global_market_comparison_cities?select=*&limit=400`,
          { headers: { apikey: sb.anonKey, Authorization: `Bearer ${authKey}` } }
        ),
      ]);

      if (artRes.ok) loadedArticles = (await artRes.json()) as any[];
      if (mktRes.ok) loadedMarkets = (await mktRes.json()) as any[];
      if (cmpRes.ok) loadedComparisons = (await cmpRes.json()) as any[];
      if (cmpCitiesRes.ok) loadedComparisonCities = (await cmpCitiesRes.json()) as any[];
    } catch (err) {
      console.warn("[Social Studio] Failed loading live CMS sources:", err);
    }
  }

  const SEED_CATEGORY_LABELS: Record<string, string> = {
    investment: "Investment",
    architecture: "Architecture",
    construction: "Construction",
    "home-living": "Home & Living",
    news: "News",
  };

  if (loadedArticles.length === 0) {
    loadedArticles = ALL_SEED_EDITORIAL_ARTICLES.map((a) => ({
      ...a,
      categories: {
        name: SEED_CATEGORY_LABELS[a.category_slug] || "Editorial",
        slug: a.category_slug,
      },
    }));
  }

  for (const art of loadedArticles) {
    if (!art?.slug || !art?.title) continue;
    const plainBody = stripHtml(art.content);
    const canonicalUrl = `${CANONICAL_ORIGIN}/articles/${encodeURIComponent(art.slug)}`;
    const rawImg = art.og_image || art.featured_image || null;
    const imageUrl =
      rawImg && typeof rawImg === "string" && rawImg.startsWith("/")
        ? `${CANONICAL_ORIGIN}${rawImg}`
        : rawImg;
    items.push({
      sourceType: "article",
      id: String(art.id || art.slug),
      slug: String(art.slug),
      title: String(art.title),
      status: String(art.status || "published"),
      categoryOrRegion: String(art.categories?.name || art.category?.name || "Editorial"),
      summary: String(art.excerpt || plainBody.slice(0, 240)),
      plainBody: plainBody.slice(0, 9000),
      verifiedMetrics: [],
      canonicalUrl,
      imageUrl,
      imageAlt: String(art.featured_image_alt || art.title),
      updatedAt: art.updated_at || art.published_at || art.created_at || null,
      publishedAt: art.published_at || null,
      contentHash: computeSourceContentHash([
        art.title,
        art.excerpt,
        plainBody.slice(0, 4000),
        art.updated_at,
      ]),
    });
  }

  for (const m of loadedMarkets) {
    if (!m?.slug || !m?.title) continue;
    const metrics: string[] = [];
    if (m.avg_sale_price !== null && m.avg_sale_price !== undefined) {
      metrics.push(`Average Sale Price: ${formatMarketCurrency(Number(m.avg_sale_price), m.currency || "USD")}`);
    }
    if (m.avg_monthly_rent !== null && m.avg_monthly_rent !== undefined) {
      metrics.push(`Average Monthly Rent: ${formatMarketCurrency(Number(m.avg_monthly_rent), m.currency || "USD")}/mo`);
    }
    if (m.property_price_trend_pct !== null && m.property_price_trend_pct !== undefined) {
      metrics.push(`Price Trend: ${formatMarketTrend(Number(m.property_price_trend_pct), m.property_price_trend_dir)}`);
    }
    if (m.rental_price_trend_pct !== null && m.rental_price_trend_pct !== undefined) {
      metrics.push(`Rental Trend: ${formatMarketTrend(Number(m.rental_price_trend_pct), m.rental_price_trend_dir)}`);
    }
    if (m.data_period) metrics.push(`Period: ${m.data_period}`);
    if (m.data_source_name) metrics.push(`Source: ${m.data_source_name}`);

    const plainBody = [
      m.market_overview,
      m.market_analysis,
      m.investment_insights,
    ]
      .filter(Boolean)
      .join("\n\n");
    const socialMeta = resolveMarketSocialImageMetadata({ report: m, fallbackTitle: m.title });
    const canonicalUrl = resolveReportCanonicalUrl(m, loadedMarkets, CANONICAL_ORIGIN);

    items.push({
      sourceType: "market_report",
      id: String(m.id),
      slug: String(m.slug),
      title: String(m.title),
      status: String(m.status || "draft"),
      categoryOrRegion: m.city_name
        ? `${m.city_name}, ${m.country_name}`
        : String(m.country_name || "Global Markets"),
      summary: String(m.market_overview || m.seo_description || ""),
      plainBody: plainBody.slice(0, 9000),
      verifiedMetrics: metrics,
      canonicalUrl,
      imageUrl: socialMeta.image || m.social_image || m.cover_image || null,
      imageAlt: socialMeta.imageAlt || m.social_image_alt || m.cover_image_alt || m.title,
      updatedAt: m.updated_at || m.published_at || m.created_at || null,
      publishedAt: m.published_at || null,
      contentHash: computeSourceContentHash([
        m.title,
        m.market_overview,
        m.market_analysis,
        m.investment_insights,
        metrics.join(";"),
        m.updated_at,
      ]),
    });
  }

  for (const cmp of loadedComparisons) {
    const cities = loadedComparisonCities.filter((c) => c.comparison_id === cmp.id);
    const cityA = cities.find((c) => c.city_slot === "A");
    const cityB = cities.find((c) => c.city_slot === "B");
    if (!cmp?.slug || !cmp?.title || !cityA || !cityB) continue;

    const metrics: string[] = [];
    for (const c of [cityA, cityB]) {
      const basis = resolveCityMarketBasis(c);
      const benchmark = c.benchmark_sale_price;
      const sale = c.median_sale_price ?? c.avg_sale_price;
      const rent = c.median_monthly_rent ?? c.avg_monthly_rent;
      const saleLabel = c.median_sale_price != null ? basis.saleMedianLabel : basis.saleAvgLabel;
      const rentLabel = c.median_monthly_rent != null ? basis.rentMedianLabel : basis.rentAvgLabel;
      const labelPrefix = `${c.city_name}, ${c.country_name}`;
      if (benchmark !== null && benchmark !== undefined) {
        metrics.push(
          `${labelPrefix} ${basis.saleBenchmarkLabel}: ${formatMarketCurrency(Number(benchmark), c.currency || "USD")}`
        );
      }
      if (sale !== null && sale !== undefined) {
        metrics.push(
          `${labelPrefix} ${saleLabel}: ${formatMarketCurrency(Number(sale), c.currency || "USD")}`
        );
      }
      if (rent !== null && rent !== undefined) {
        metrics.push(
          `${labelPrefix} ${rentLabel}: ${formatMarketCurrency(Number(rent), c.currency || "USD")}/mo`
        );
      }
      if (c.property_price_trend_pct !== null && c.property_price_trend_pct !== undefined) {
        metrics.push(
          `${labelPrefix} Price Trend: ${formatMarketTrend(Number(c.property_price_trend_pct), c.property_price_trend_dir)}`
        );
      }
      if (c.data_source_name) {
        metrics.push(`${labelPrefix} Source: ${c.data_source_name} (${c.data_period || cmp.reporting_period || ""})`);
      }
    }

    const hydratedCmp = { ...cmp, city_a: cityA, city_b: cityB };
    const socialMeta = resolveComparisonSocialImageMetadata({ comparison: hydratedCmp });
    const canonicalUrl = resolveComparisonCanonicalUrl(hydratedCmp, CANONICAL_ORIGIN);
    const plainBody = [
      cmp.short_intro,
      `${cityA.city_name}: ${cityA.market_overview} ${cityA.market_analysis} ${cityA.investment_insights}`,
      `${cityB.city_name}: ${cityB.market_overview} ${cityB.market_analysis} ${cityB.investment_insights}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    items.push({
      sourceType: "comparison",
      id: String(cmp.id),
      slug: String(cmp.slug),
      title: String(cmp.title),
      status: String(cmp.status || "draft"),
      categoryOrRegion: `${cityA.city_name} vs ${cityB.city_name}`,
      summary: String(cmp.short_intro || ""),
      plainBody: plainBody.slice(0, 9000),
      verifiedMetrics: metrics,
      canonicalUrl,
      imageUrl: socialMeta.image || cmp.social_image || cityA.image_url || null,
      imageAlt: socialMeta.imageAlt || cmp.social_image_alt || `${cityA.city_name} vs ${cityB.city_name}`,
      updatedAt: cmp.updated_at || cmp.published_at || cmp.created_at || null,
      publishedAt: cmp.published_at || null,
      contentHash: computeSourceContentHash([
        cmp.title,
        cmp.short_intro,
        metrics.join(";"),
        plainBody.slice(0, 4000),
        cmp.updated_at,
      ]),
    });
  }

  return items;
}

async function publishToLinkedIn(params: {
  connection: StoredConnectionRow;
  variant: SocialPostVariantRecord;
}): Promise<{ ok: boolean; externalPostId?: string; externalPostUrl?: string; error?: string; needsReconnect?: boolean }> {
  const token = decryptSocialSecret(params.connection.access_token_encrypted);
  if (!token) {
    return {
      ok: false,
      needsReconnect: true,
      error: "LinkedIn OAuth access token is missing or expired. Connect LinkedIn again.",
    };
  }
  const scopes = Array.isArray(params.connection.granted_scopes)
    ? params.connection.granted_scopes
    : [];
  if (!params.connection.can_publish || !scopes.includes("w_member_social")) {
    return {
      ok: false,
      error:
        "LinkedIn connection lacks w_member_social publishing permission. Enable 'Share on LinkedIn' in the LinkedIn Developer Portal and reconnect, or use Manual LinkedIn Share.",
    };
  }
  const personId = params.connection.external_account_id;
  if (!personId) {
    return {
      ok: false,
      needsReconnect: true,
      error: "LinkedIn member ID (sub) is missing. Reconnect LinkedIn OAuth.",
    };
  }

  const authorUrn = personId.startsWith("urn:li:") ? personId : `urn:li:person:${personId}`;
  const hashtagLine =
    params.variant.hashtags.length > 0
      ? `\n\n${params.variant.hashtags.map((h) => (h.startsWith("#") ? h : `#${h.replace(/\s+/g, "")}`)).join(" ")}`
      : "";
  const commentary = [
    params.variant.headline,
    "",
    params.variant.body,
    params.variant.cta ? `\n${params.variant.cta}` : "",
    hashtagLine,
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n")
    .trim()
    .slice(0, 2950);

  const payload = {
    author: authorUrn,
    commentary,
    visibility: "PUBLIC",
    distribution: {
      feedDistribution: "MAIN_FEED",
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    content: {
      article: {
        source: params.variant.target_url,
        title: params.variant.headline.slice(0, 200) || "AMAAN ESTATE Market Intelligence",
        description: (params.variant.short_description || params.variant.body).slice(0, 300),
      },
    },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };

  try {
    const response = await fetch("https://api.linkedin.com/rest/posts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "LinkedIn-Version": "202501",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify(payload),
    });

    if (response.status === 401) {
      return {
        ok: false,
        needsReconnect: true,
        error: "LinkedIn access token expired or was revoked (HTTP 401). Please reconnect.",
      };
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return {
        ok: false,
        error: `LinkedIn API rejected post (${response.status}): ${errText.slice(0, 220)}`,
      };
    }

    const postUrn = response.headers.get("x-restli-id") || response.headers.get("x-linkedin-id") || "";
    const externalUrl = postUrn
      ? `https://www.linkedin.com/feed/update/${encodeURIComponent(postUrn)}/`
      : LINKEDIN_TARGET_PROFILE_URL;

    return {
      ok: true,
      externalPostId: postUrn || `li-${Date.now()}`,
      externalPostUrl: externalUrl,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Network error calling LinkedIn API." };
  }
}

async function publishToFacebook(params: {
  connection: StoredConnectionRow;
  variant: SocialPostVariantRecord;
}): Promise<{ ok: boolean; externalPostId?: string; externalPostUrl?: string; error?: string; needsReconnect?: boolean }> {
  const token = decryptSocialSecret(params.connection.access_token_encrypted);
  const pageId = params.connection.page_id;
  if (!token || !pageId || !params.connection.can_publish) {
    return {
      ok: false,
      error:
        "Facebook Page publishing is not authorized (only the public URL https://facebook.com/amaanestate is configured). Connect Meta Graph API with pages_manage_posts or use Manual Facebook Share.",
    };
  }

  const hashtagLine =
    params.variant.hashtags.length > 0
      ? `\n\n${params.variant.hashtags.map((h) => (h.startsWith("#") ? h : `#${h.replace(/\s+/g, "")}`)).join(" ")}`
      : "";
  const message = [
    params.variant.headline,
    "",
    params.variant.body,
    params.variant.cta ? `\n${params.variant.cta}` : "",
    hashtagLine,
  ]
    .join("\n")
    .trim();

  try {
    const form = new URLSearchParams({
      message,
      link: params.variant.target_url,
      access_token: token,
    });
    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string; code?: number } };
    if (!res.ok || !data.id) {
      const code = data?.error?.code;
      return {
        ok: false,
        needsReconnect: res.status === 401 || code === 190,
        error: data?.error?.message || `Facebook Graph API rejected post (${res.status}).`,
      };
    }

    return {
      ok: true,
      externalPostId: data.id,
      externalPostUrl: `https://www.facebook.com/${data.id}`,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Network error calling Facebook Graph API." };
  }
}

async function executePostPublish(params: {
  post: SocialPostRecord;
  bearerToken: string | null;
  actorId: string;
  targetPlatforms?: SocialPlatform[];
}): Promise<{ post: SocialPostRecord; results: Record<string, any> }> {
  const { post, bearerToken, actorId, targetPlatforms } = params;
  if (activePublishLocks.has(post.id)) {
    throw new Error("This social post is already being published. Duplicate request prevented.");
  }
  activePublishLocks.add(post.id);

  try {
    const now = new Date().toISOString();
    const { connections } = await fetchConnectionsStore(bearerToken);
    const connMap = new Map(connections.map((c) => [c.platform, c]));
    const results: Record<string, any> = {};

    const updatedVariants: SocialPostVariantRecord[] = [];
    for (const variant of post.variants) {
      const shouldRun =
        variant.enabled &&
        (!targetPlatforms || targetPlatforms.includes(variant.platform));
      if (!shouldRun) {
        updatedVariants.push(variant);
        continue;
      }

      // Idempotency check: never duplicate an already published variant
      if (variant.platform_status === "published" && variant.external_post_id) {
        results[variant.platform] = {
          status: "skipped",
          reason: "Already published (duplicate prevented via idempotency key).",
          externalPostId: variant.external_post_id,
        };
        await appendAuditLog(
          {
            post_id: post.id,
            variant_id: variant.id,
            platform: variant.platform,
            action: "publish_skipped_idempotent",
            status: "skipped",
            request_summary: { idempotencyKey: variant.idempotency_key },
            response_summary: { externalPostId: variant.external_post_id },
            error_message: null,
            actor_id: actorId,
          },
          bearerToken
        );
        updatedVariants.push(variant);
        continue;
      }

      if (variant.platform === "instagram" || variant.platform === "x") {
        const msg = `${variant.platform === "x" ? "X" : "Instagram"} publishing is queued as a planned integration and is not connected yet.`;
        results[variant.platform] = { status: "manual_ready", reason: msg };
        updatedVariants.push({
          ...variant,
          platform_status: "manual_ready",
          last_error: msg,
          updated_at: now,
        });
        continue;
      }

      const conn = connMap.get(variant.platform);
      if (!conn || !conn.can_publish || !conn.access_token_encrypted) {
        const reason =
          variant.platform === "facebook"
            ? "Facebook Graph API Page publishing is not connected yet (only footer URL https://facebook.com/amaanestate is configured). Ready for manual share."
            : "LinkedIn OAuth publishing permission (w_member_social) is not authorized yet. Connect LinkedIn or use Manual Share.";
        results[variant.platform] = {
          status: "failed",
          manualFallbackAvailable: true,
          reason,
        };
        await appendAuditLog(
          {
            post_id: post.id,
            variant_id: variant.id,
            platform: variant.platform,
            action: "publish_blocked_unconnected",
            status: "failed",
            request_summary: { idempotencyKey: variant.idempotency_key },
            response_summary: { manualFallbackAvailable: true },
            error_message: reason,
            actor_id: actorId,
          },
          bearerToken
        );
        updatedVariants.push({
          ...variant,
          platform_status: "failed",
          last_error: reason,
          updated_at: now,
        });
        continue;
      }

      const apiRes =
        variant.platform === "linkedin"
          ? await publishToLinkedIn({ connection: conn, variant })
          : await publishToFacebook({ connection: conn, variant });

      if (apiRes.needsReconnect) {
        await upsertConnectionStore(
          {
            platform: variant.platform,
            status: "expired",
            can_publish: false,
            last_error: apiRes.error || "Token expired",
          },
          bearerToken
        );
      }

      if (apiRes.ok) {
        results[variant.platform] = {
          status: "published",
          externalPostId: apiRes.externalPostId,
          externalPostUrl: apiRes.externalPostUrl,
        };
        await appendAuditLog(
          {
            post_id: post.id,
            variant_id: variant.id,
            platform: variant.platform,
            action: "publish_success",
            status: "success",
            request_summary: { idempotencyKey: variant.idempotency_key, targetUrl: variant.target_url },
            response_summary: {
              externalPostId: apiRes.externalPostId,
              externalPostUrl: apiRes.externalPostUrl,
            },
            error_message: null,
            actor_id: actorId,
          },
          bearerToken
        );
        updatedVariants.push({
          ...variant,
          platform_status: "published",
          external_post_id: apiRes.externalPostId || null,
          external_post_url: apiRes.externalPostUrl || null,
          published_at: now,
          last_error: null,
          updated_at: now,
        });
      } else {
        results[variant.platform] = {
          status: "failed",
          manualFallbackAvailable: true,
          reason: apiRes.error,
        };
        await appendAuditLog(
          {
            post_id: post.id,
            variant_id: variant.id,
            platform: variant.platform,
            action: "publish_failed",
            status: "failed",
            request_summary: { idempotencyKey: variant.idempotency_key },
            response_summary: { manualFallbackAvailable: true },
            error_message: apiRes.error || "Publish failed.",
            actor_id: actorId,
          },
          bearerToken
        );
        updatedVariants.push({
          ...variant,
          platform_status: "failed",
          last_error: apiRes.error || "Publish failed.",
          updated_at: now,
        });
      }
    }

    const enabled = updatedVariants.filter((v) => v.enabled);
    const publishedCount = enabled.filter(
      (v) => v.platform_status === "published" || v.platform_status === "manual_shared"
    ).length;
    const failedCount = enabled.filter((v) => v.platform_status === "failed").length;

    let overallStatus: SocialPostRecord["status"] = post.status;
    if (enabled.length > 0 && publishedCount === enabled.length) {
      overallStatus = "published";
    } else if (publishedCount > 0 && failedCount > 0) {
      overallStatus = "partially_published";
    } else if (failedCount > 0) {
      overallStatus = "failed";
    }

    const updatedPost: SocialPostRecord = {
      ...post,
      status: overallStatus,
      approved_by: post.approved_by || actorId,
      approved_at: post.approved_at || now,
      updated_at: now,
      variants: updatedVariants,
    };

    await savePostStore(updatedPost, bearerToken);
    return { post: updatedPost, results };
  } finally {
    activePublishLocks.delete(post.id);
  }
}

export async function runDueScheduledSocialPosts(): Promise<{ processed: number }> {
  // Current operating phase uses manual social sharing only.
  // Planned share dates ("scheduled_manually") remain calendar reminders and never auto-publish.
  if (schedulerRunning) return { processed: 0 };
  schedulerRunning = true;
  try {
    const sb = getSupabaseRuntime();
    const dbToken = sb?.serviceRoleKey || null;
    const { posts } = await fetchPostsStore(dbToken);
    const nowMs = Date.now();
    const dueAutoPosts = posts.filter(
      (p) =>
        p.status === "scheduled" &&
        p.approved_at &&
        p.scheduled_for &&
        Date.parse(p.scheduled_for) <= nowMs
    );

    let processed = 0;
    for (const post of dueAutoPosts) {
      await executePostPublish({
        post,
        bearerToken: dbToken,
        actorId: post.approved_by || "scheduler",
      });
      processed += 1;
    }
    return { processed };
  } catch (err) {
    console.warn("[Social Studio Scheduler] Tick error:", err);
    return { processed: 0 };
  } finally {
    schedulerRunning = false;
  }
}

export function registerSocialStudioRoutes(app: express.Application) {
  // 1. Operational Status & Platform Readiness (Gemini Drafting + Manual Social Sharing)
  app.get("/api/social/connections", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const { connections, schemaPending } = await fetchConnectionsStore(auth.admin.bearerToken);
    const geminiConfigured = Boolean((process.env.GEMINI_API_KEY || "").trim());
    const facebookConnected = connections.some(
      (c) => c.platform === "facebook" && c.can_publish && Boolean(c.access_token_encrypted)
    );
    const linkedinConnected = connections.some(
      (c) => c.platform === "linkedin" && c.can_publish && Boolean(c.access_token_encrypted)
    );

    const envStatus = {
      geminiConfigured,
      linkedinConfigured: Boolean(
        (process.env.LINKEDIN_CLIENT_ID || "").trim() &&
          (process.env.LINKEDIN_CLIENT_SECRET || "").trim()
      ),
      facebookConfigured: Boolean(
        (process.env.FACEBOOK_APP_ID || "").trim() &&
          (process.env.FACEBOOK_APP_SECRET || "").trim()
      ),
      encryptionConfigured: isSocialTokenEncryptionConfigured(),
      ga4MeasurementId: GA4_MEASUREMENT_ID,
      ga4PropertyIdConfigured: Boolean((process.env.GA4_PROPERTY_ID || "").trim()),
    };

    return res.status(200).json({
      connections: connections.map(sanitizeConnectionForClient),
      readiness: {
        geminiAi: geminiConfigured ? "connected" : "needs_api_key",
        facebook: facebookConnected ? "connected" : "manual_sharing_available",
        linkedin: linkedinConnected ? "connected" : "manual_sharing_available",
        ga4Utm: "available",
        automaticPublishing:
          facebookConnected || linkedinConnected ? "enabled" : "not_enabled",
        facebookDestinationUrl: FACEBOOK_DEFAULT_PAGE_URL,
        linkedinDestinationUrl: LINKEDIN_TARGET_PROFILE_URL,
        ga4MeasurementId: GA4_MEASUREMENT_ID,
      },
      envStatus,
      schemaPending,
      callbackUrls: {
        linkedin: getAllCallbackUrls("linkedin"),
        facebook: getAllCallbackUrls("facebook"),
      },
      existingIntegrationAudit: {
        existingSocialLinksTable: "public.social_links + site_settings.social_links",
        facebookFooterUrl: FACEBOOK_DEFAULT_PAGE_URL,
        facebookGraphApiConnected: facebookConnected,
        linkedinTargetProfileUrl: LINKEDIN_TARGET_PROFILE_URL,
        ga4MeasurementId: GA4_MEASUREMENT_ID,
        ga4LoaderLocation: "index.html -> Google Tag Manager (GTM-TGGX2LR5)",
        note: "Operating in Gemini AI Drafting + Manual Publishing mode. Social Media Studio drafts tailored Facebook & LinkedIn posts with verified facts, GA4 UTM links, and manual share tracking without requiring social API OAuth or encryption credentials.",
      },
    });
  });

  // 2. LinkedIn OAuth 2.0 Flow
  app.get("/api/social/oauth/linkedin/url", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const clientId = (process.env.LINKEDIN_CLIENT_ID || "").trim();
    const clientSecret = (process.env.LINKEDIN_CLIENT_SECRET || "").trim();
    if (!clientId || !clientSecret) {
      return res.status(400).json({
        code: "LINKEDIN_OAUTH_NOT_CONFIGURED",
        error:
          "Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in server environment secrets before connecting LinkedIn.",
        callbackUrls: getAllCallbackUrls("linkedin"),
      });
    }

    const nonce = crypto.randomBytes(24).toString("hex");
    const state = createSignedOAuthState("linkedin", auth.admin.userId, nonce);
    pendingOAuthStates.set(state, {
      platform: "linkedin",
      nonceHash: sha256Hex(nonce),
      userId: auth.admin.userId,
      bearerToken: auth.admin.bearerToken,
      createdAt: Date.now(),
    });
    for (const [k, v] of pendingOAuthStates.entries()) {
      if (Date.now() - v.createdAt > 15 * 60_000) pendingOAuthStates.delete(k);
    }

    const isHttps =
      req.secure ||
      String(req.headers["x-forwarded-proto"] || "").includes("https") ||
      getSocialAppBaseUrl().startsWith("https://");

    res.cookie("social_oauth_state_nonce", nonce, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      path: "/api/social/oauth",
      maxAge: 15 * 60 * 1000,
    });

    const scopeMode = req.query.scopeMode === "basic" ? "basic" : "publish";
    const scope =
      scopeMode === "basic"
        ? "openid profile email"
        : "openid profile email w_member_social";

    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: getOAuthRedirectUri("linkedin"),
      state,
      scope,
    });

    return res.status(200).json({
      url: `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`,
      redirectUri: getOAuthRedirectUri("linkedin"),
      scope,
    });
  });

  const handleLinkedInCallback: express.RequestHandler = async (req, res) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const oauthError = typeof req.query.error === "string" ? req.query.error : "";
    const oauthErrorDesc =
      typeof req.query.error_description === "string" ? req.query.error_description : "";

    const cookies = parseCookies(req.headers.cookie);
    const cookieNonce = cookies.social_oauth_state_nonce || "";
    const isHttps =
      req.secure ||
      String(req.headers["x-forwarded-proto"] || "").includes("https") ||
      getSocialAppBaseUrl().startsWith("https://");

    res.clearCookie("social_oauth_state_nonce", {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      path: "/api/social/oauth",
    });

    const renderPopup = (payload: Record<string, any>, heading: string) =>
      res.status(200).send(`<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>AMAAN ESTATE LinkedIn Authorization</title></head>
  <body style="font-family: system-ui, sans-serif; padding: 24px; color: #141413; background: #FAF8F5;">
    <p style="font-size: 14px;">${heading}</p>
    <script>
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(${JSON.stringify(payload)}, window.location.origin);
        window.close();
      } else {
        window.location.href = '/admin';
      }
    </script>
  </body>
</html>`);

    if (oauthError) {
      return renderPopup(
        {
          type: "SOCIAL_OAUTH_ERROR",
          platform: "linkedin",
          error: oauthErrorDesc || oauthError,
        },
        "LinkedIn authorization was cancelled or rejected. You may close this window."
      );
    }

    const memState = pendingOAuthStates.get(state);
    pendingOAuthStates.delete(state);
    const signedFallback = !memState ? verifyStatelessSignedOAuthState(state, "linkedin") : null;
    const stateMeta = memState || (signedFallback ? { ...signedFallback, bearerToken: null } : null);

    if (
      !code ||
      !stateMeta ||
      !cookieNonce ||
      !timingSafeEqualHex(sha256Hex(cookieNonce), stateMeta.nonceHash)
    ) {
      return renderPopup(
        {
          type: "SOCIAL_OAUTH_ERROR",
          platform: "linkedin",
          error: "Invalid or expired LinkedIn OAuth state/CSRF cookie.",
        },
        "Security check failed or session expired. Please close this window and retry."
      );
    }

    const clientId = (process.env.LINKEDIN_CLIENT_ID || "").trim();
    const clientSecret = (process.env.LINKEDIN_CLIENT_SECRET || "").trim();
    if (!clientId || !clientSecret) {
      return renderPopup(
        {
          type: "SOCIAL_OAUTH_ERROR",
          platform: "linkedin",
          error: "LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET not configured.",
        },
        "Server LinkedIn credentials are not configured."
      );
    }

    try {
      const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: getOAuthRedirectUri("linkedin"),
          client_id: clientId,
          client_secret: clientSecret,
        }),
      });

      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        return renderPopup(
          {
            type: "SOCIAL_OAUTH_ERROR",
            platform: "linkedin",
            error: tokenJson.error_description || `LinkedIn token exchange failed (${tokenRes.status}).`,
          },
          "LinkedIn token exchange failed. You may close this window."
        );
      }

      const grantedScopes = String(tokenJson.scope || "")
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const canPublish = grantedScopes.includes("w_member_social");

      const userInfoRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const userInfo = userInfoRes.ok
        ? ((await userInfoRes.json()) as { sub?: string; name?: string; email?: string; picture?: string })
        : {};

      const expiresAt = new Date(
        Date.now() + (Number(tokenJson.expires_in) || 5184000) * 1000
      ).toISOString();

      await upsertConnectionStore(
        {
          platform: "linkedin",
          status: "connected",
          account_name: userInfo.name || "Jama Abdulahi",
          account_handle: "jama-abdulahi-6bb0a7195",
          profile_url: LINKEDIN_TARGET_PROFILE_URL,
          external_account_id: userInfo.sub || null,
          granted_scopes: grantedScopes,
          can_publish: canPublish,
          access_token_encrypted: encryptSocialSecret(tokenJson.access_token),
          refresh_token_encrypted: encryptSocialSecret(tokenJson.refresh_token || null),
          token_expires_at: expiresAt,
          metadata: {
            destinationType: "personal_profile",
            email: userInfo.email || null,
            picture: userInfo.picture || null,
            missingPublishScopeNote: canPublish
              ? null
              : "Connected for identity inspection, but 'w_member_social' was not granted. Enable 'Share on LinkedIn' in LinkedIn Developer Portal for direct posting.",
          },
          last_verified_at: new Date().toISOString(),
          last_error: null,
          connected_by:
            stateMeta.userId && stateMeta.userId !== "demo-admin" ? stateMeta.userId : null,
        },
        stateMeta.bearerToken
      );

      await appendAuditLog(
        {
          post_id: null,
          variant_id: null,
          platform: "linkedin",
          action: "oauth_connected",
          status: "success",
          request_summary: { profileUrl: LINKEDIN_TARGET_PROFILE_URL },
          response_summary: { grantedScopes, canPublish },
          error_message: null,
          actor_id: stateMeta.userId,
        },
        stateMeta.bearerToken
      );

      return renderPopup(
        {
          type: "SOCIAL_OAUTH_SUCCESS",
          platform: "linkedin",
          accountName: userInfo.name || "Jama Abdulahi",
          canPublish,
          grantedScopes,
        },
        "LinkedIn connected successfully. This window will close automatically."
      );
    } catch (err: any) {
      return renderPopup(
        {
          type: "SOCIAL_OAUTH_ERROR",
          platform: "linkedin",
          error: err?.message || "Unexpected LinkedIn OAuth failure.",
        },
        "LinkedIn connection error. You may close this window."
      );
    }
  };

  app.get(
    ["/api/social/oauth/linkedin/callback", "/api/social/oauth/linkedin/callback/"],
    handleLinkedInCallback
  );

  // 3. Facebook / Meta Graph OAuth 2.0 Flow
  app.get("/api/social/oauth/facebook/url", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const appId = (process.env.FACEBOOK_APP_ID || "").trim();
    const appSecret = (process.env.FACEBOOK_APP_SECRET || "").trim();
    if (!appId || !appSecret) {
      return res.status(400).json({
        code: "FACEBOOK_OAUTH_NOT_CONFIGURED",
        error:
          "Set FACEBOOK_APP_ID and FACEBOOK_APP_SECRET in server environment secrets before connecting Facebook Page publishing.",
        callbackUrls: getAllCallbackUrls("facebook"),
      });
    }

    const nonce = crypto.randomBytes(24).toString("hex");
    const state = createSignedOAuthState("facebook", auth.admin.userId, nonce);
    pendingOAuthStates.set(state, {
      platform: "facebook",
      nonceHash: sha256Hex(nonce),
      userId: auth.admin.userId,
      bearerToken: auth.admin.bearerToken,
      createdAt: Date.now(),
    });

    const isHttps =
      req.secure ||
      String(req.headers["x-forwarded-proto"] || "").includes("https") ||
      getSocialAppBaseUrl().startsWith("https://");

    res.cookie("social_oauth_state_nonce", nonce, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      path: "/api/social/oauth",
      maxAge: 15 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: getOAuthRedirectUri("facebook"),
      state,
      scope: "pages_show_list,pages_read_engagement,pages_manage_posts",
      response_type: "code",
    });

    return res.status(200).json({
      url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`,
      redirectUri: getOAuthRedirectUri("facebook"),
    });
  });

  const handleFacebookCallback: express.RequestHandler = async (req, res) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const oauthError = typeof req.query.error === "string" ? req.query.error : "";

    const cookies = parseCookies(req.headers.cookie);
    const cookieNonce = cookies.social_oauth_state_nonce || "";
    const isHttps =
      req.secure ||
      String(req.headers["x-forwarded-proto"] || "").includes("https") ||
      getSocialAppBaseUrl().startsWith("https://");

    res.clearCookie("social_oauth_state_nonce", {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      path: "/api/social/oauth",
    });

    const renderPopup = (payload: Record<string, any>, heading: string) =>
      res.status(200).send(`<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>AMAAN ESTATE Facebook Authorization</title></head>
  <body style="font-family: system-ui, sans-serif; padding: 24px; color: #141413; background: #FAF8F5;">
    <p style="font-size: 14px;">${heading}</p>
    <script>
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(${JSON.stringify(payload)}, window.location.origin);
        window.close();
      } else {
        window.location.href = '/admin';
      }
    </script>
  </body>
</html>`);

    if (oauthError) {
      return renderPopup(
        { type: "SOCIAL_OAUTH_ERROR", platform: "facebook", error: oauthError },
        "Facebook authorization was cancelled or denied."
      );
    }

    const memState = pendingOAuthStates.get(state);
    pendingOAuthStates.delete(state);
    const signedFallback = !memState ? verifyStatelessSignedOAuthState(state, "facebook") : null;
    const stateMeta = memState || (signedFallback ? { ...signedFallback, bearerToken: null } : null);

    if (
      !code ||
      !stateMeta ||
      !cookieNonce ||
      !timingSafeEqualHex(sha256Hex(cookieNonce), stateMeta.nonceHash)
    ) {
      return renderPopup(
        {
          type: "SOCIAL_OAUTH_ERROR",
          platform: "facebook",
          error: "Invalid or expired Facebook OAuth state/CSRF cookie.",
        },
        "Security check failed or session expired. Please close this window and retry."
      );
    }

    const appId = (process.env.FACEBOOK_APP_ID || "").trim();
    const appSecret = (process.env.FACEBOOK_APP_SECRET || "").trim();
    if (!appId || !appSecret) {
      return renderPopup(
        { type: "SOCIAL_OAUTH_ERROR", platform: "facebook", error: "Server Facebook credentials missing." },
        "Facebook app credentials are not configured."
      );
    }

    try {
      const tokenParams = new URLSearchParams({
        client_id: appId,
        redirect_uri: getOAuthRedirectUri("facebook"),
        client_secret: appSecret,
        code,
      });
      const tokenRes = await fetch(
        `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`
      );
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
        error?: { message?: string };
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        return renderPopup(
          {
            type: "SOCIAL_OAUTH_ERROR",
            platform: "facebook",
            error: tokenJson?.error?.message || "Facebook token exchange failed.",
          },
          "Facebook token exchange failed."
        );
      }

      const [permRes, pagesRes] = await Promise.all([
        fetch(
          `https://graph.facebook.com/v21.0/me/permissions?access_token=${encodeURIComponent(
            tokenJson.access_token
          )}`
        ),
        fetch(
          `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,tasks&access_token=${encodeURIComponent(
            tokenJson.access_token
          )}`
        ),
      ]);

      const permJson = permRes.ok ? ((await permRes.json()) as { data?: any[] }) : { data: [] };
      const grantedScopes = (permJson.data || [])
        .filter((p) => p.status === "granted")
        .map((p) => String(p.permission));

      const pagesJson = pagesRes.ok ? ((await pagesRes.json()) as { data?: any[] }) : { data: [] };
      const pages = Array.isArray(pagesJson.data) ? pagesJson.data : [];
      const preferredPage =
        pages.find((p) => /amaan/i.test(String(p.name || ""))) || pages[0] || null;

      const canPublish = Boolean(
        preferredPage?.id &&
          preferredPage?.access_token &&
          grantedScopes.includes("pages_manage_posts")
      );

      await upsertConnectionStore(
        {
          platform: "facebook",
          status: preferredPage ? "connected" : "error",
          account_name: preferredPage?.name || "AMAAN ESTATE",
          account_handle: "amaanestate",
          profile_url: FACEBOOK_DEFAULT_PAGE_URL,
          page_id: preferredPage?.id || null,
          page_name: preferredPage?.name || null,
          granted_scopes: grantedScopes,
          can_publish: canPublish,
          access_token_encrypted: encryptSocialSecret(
            preferredPage?.access_token || tokenJson.access_token
          ),
          token_expires_at: tokenJson.expires_in
            ? new Date(Date.now() + Number(tokenJson.expires_in) * 1000).toISOString()
            : null,
          metadata: {
            availablePages: pages.map((p) => ({ id: p.id, name: p.name })),
          },
          last_verified_at: new Date().toISOString(),
          last_error: preferredPage
            ? null
            : "Connected user has no manageable Facebook Page returned by /me/accounts.",
          connected_by:
            stateMeta.userId && stateMeta.userId !== "demo-admin" ? stateMeta.userId : null,
        },
        stateMeta.bearerToken
      );

      return renderPopup(
        {
          type: "SOCIAL_OAUTH_SUCCESS",
          platform: "facebook",
          pageName: preferredPage?.name || null,
          canPublish,
        },
        "Facebook Page connected successfully. This window will close automatically."
      );
    } catch (err: any) {
      return renderPopup(
        { type: "SOCIAL_OAUTH_ERROR", platform: "facebook", error: err?.message || "Facebook OAuth failed." },
        "Facebook authorization failed."
      );
    }
  };

  app.get(
    ["/api/social/oauth/facebook/callback", "/api/social/oauth/facebook/callback/"],
    handleFacebookCallback
  );

  app.post("/api/social/connections/:platform/check", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const platform = req.params.platform as SocialPlatform;
    const { connections } = await fetchConnectionsStore(auth.admin.bearerToken);
    const conn = connections.find((c) => c.platform === platform);
    if (!conn) return res.status(404).json({ error: "Unknown platform." });

    const token = decryptSocialSecret(conn.access_token_encrypted);
    if (!token) {
      return res.status(200).json({
        connection: sanitizeConnectionForClient(conn),
        verified: false,
        message: "No active OAuth token stored for this platform.",
      });
    }

    if (platform === "linkedin") {
      try {
        const infoRes = await fetch("https://api.linkedin.com/v2/userinfo", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!infoRes.ok) {
          const updated = await upsertConnectionStore(
            {
              platform: "linkedin",
              status: "expired",
              can_publish: false,
              last_error: `LinkedIn token check failed (${infoRes.status}). Reconnect required.`,
            },
            auth.admin.bearerToken
          );
          return res.status(200).json({
            connection: sanitizeConnectionForClient(updated.connection),
            verified: false,
          });
        }
        const info = (await infoRes.json()) as { sub?: string; name?: string };
        const updated = await upsertConnectionStore(
          {
            platform: "linkedin",
            status: "connected",
            account_name: info.name || conn.account_name,
            external_account_id: info.sub || conn.external_account_id,
            last_verified_at: new Date().toISOString(),
            last_error: null,
          },
          auth.admin.bearerToken
        );
        return res.status(200).json({
          connection: sanitizeConnectionForClient(updated.connection),
          verified: true,
        });
      } catch (err: any) {
        return res.status(502).json({ error: err?.message || "Failed to verify LinkedIn token." });
      }
    }

    if (platform === "facebook") {
      try {
        const checkRes = await fetch(
          `https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${encodeURIComponent(token)}`
        );
        if (!checkRes.ok) {
          const updated = await upsertConnectionStore(
            {
              platform: "facebook",
              status: "expired",
              can_publish: false,
              last_error: `Facebook token check failed (${checkRes.status}). Reconnect required.`,
            },
            auth.admin.bearerToken
          );
          return res.status(200).json({
            connection: sanitizeConnectionForClient(updated.connection),
            verified: false,
          });
        }
        const updated = await upsertConnectionStore(
          {
            platform: "facebook",
            status: "connected",
            last_verified_at: new Date().toISOString(),
            last_error: null,
          },
          auth.admin.bearerToken
        );
        return res.status(200).json({
          connection: sanitizeConnectionForClient(updated.connection),
          verified: true,
        });
      } catch (err: any) {
        return res.status(502).json({ error: err?.message || "Failed to verify Facebook token." });
      }
    }

    return res.status(200).json({
      connection: sanitizeConnectionForClient(conn),
      verified: false,
    });
  });

  app.post("/api/social/connections/:platform/disconnect", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const platform = req.params.platform as SocialPlatform;
    if (!["facebook", "linkedin", "instagram", "x"].includes(platform)) {
      return res.status(400).json({ error: "Unsupported platform." });
    }

    const updated = await upsertConnectionStore(
      {
        platform,
        status: platform === "facebook" ? "profile_only" : "disconnected",
        external_account_id: null,
        page_id: null,
        page_name: null,
        granted_scopes: [],
        can_publish: false,
        access_token_encrypted: null,
        refresh_token_encrypted: null,
        token_expires_at: null,
        last_error: null,
        last_verified_at: null,
      },
      auth.admin.bearerToken
    );

    await appendAuditLog(
      {
        post_id: null,
        variant_id: null,
        platform,
        action: "oauth_disconnected",
        status: "info",
        request_summary: {},
        response_summary: {},
        error_message: null,
        actor_id: auth.admin.userId,
      },
      auth.admin.bearerToken
    );

    return res.status(200).json({
      success: true,
      connection: sanitizeConnectionForClient(updated.connection),
    });
  });

  // 4. CMS Content Sources Retrieval (Articles, Market Reports, Two-City Comparisons)
  app.get("/api/social/sources", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const sources = await loadCmsSources(auth.admin.bearerToken);
    return res.status(200).json({ sources });
  });

  // 5. Verified Gemini Social Content Generation (Server-Side Only; Zero Fabricated Claims)
  app.post("/api/social/generate", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return res.status(503).json({
        code: "GEMINI_NOT_CONFIGURED",
        error:
          "Gemini AI drafting is currently unavailable because GEMINI_API_KEY is not set on the server. Manual post authoring, Media Library image selection, UTM links, and manual sharing remain fully available.",
      });
    }

    const body = req.body || {};
    const sourceType = body.sourceType as SocialSourceType;
    const sourceId = String(body.sourceId || "").trim();
    const requestedPlatforms = Array.isArray(body.platforms) && body.platforms.length > 0
      ? (body.platforms.filter((p: any) =>
          ["facebook", "linkedin", "instagram", "x"].includes(p)
        ) as SocialPlatform[])
      : (["facebook", "linkedin"] as SocialPlatform[]);

    if (!["article", "market_report", "comparison"].includes(sourceType) || !sourceId) {
      return res.status(400).json({ error: "Valid sourceType and sourceId are required." });
    }

    const sources = await loadCmsSources(auth.admin.bearerToken);
    let source = sources.find((s) => s.sourceType === sourceType && (s.id === sourceId || s.slug === sourceId));

    // Allow verified CMS snapshot supplied directly by logged-in editor when working on unsaved/recent edits
    if (!source && body.sourceSnapshot?.title && body.sourceSnapshot?.canonicalUrl) {
      const snap = body.sourceSnapshot;
      source = {
        sourceType,
        id: sourceId,
        slug: String(snap.slug || slugifyMarketSegment(snap.title)),
        title: String(snap.title),
        status: String(snap.status || "draft"),
        categoryOrRegion: String(snap.categoryOrRegion || "Global Markets"),
        summary: String(snap.summary || ""),
        plainBody: stripHtml(snap.plainBody || snap.summary || "").slice(0, 9000),
        verifiedMetrics: Array.isArray(snap.verifiedMetrics) ? snap.verifiedMetrics : [],
        canonicalUrl: String(snap.canonicalUrl),
        imageUrl: snap.imageUrl || null,
        imageAlt: String(snap.imageAlt || snap.title),
        updatedAt: snap.updatedAt || new Date().toISOString(),
        publishedAt: snap.publishedAt || null,
        contentHash: computeSourceContentHash([snap.title, snap.summary, snap.plainBody]),
      };
    }

    if (!source) {
      return res.status(404).json({ error: "Selected CMS article, market report, or comparison could not be found." });
    }

    const campaignSlug = slugifyMarketSegment(source.slug || source.title).slice(0, 48) || "editorial";
    const utmContent = `${source.sourceType}_${campaignSlug}`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const systemInstruction = [
        "You are the Managing Social Editor for AMAAN ESTATE (https://www.amaanestate.com), a global real estate media, research, and market intelligence platform.",
        "STRICT FACTUAL GROUNDING RULES:",
        "1. Every single statistic, price, rent, percentage, city name, country, quote, trend, and data source you mention MUST appear explicitly in the provided SOURCE_RECORD JSON.",
        "2. NEVER invent, estimate, extrapolate, or fabricate numbers, yields, growth forecasts, quotes, or dates.",
        "3. Do NOT write clickbait, hype, guarantees, or financial advice.",
        "4. Write genuinely distinct copy tailored for each platform:",
        "   - Facebook: Accessible analytical storytelling, clear takeaway for homebuyers and global property observers, engaging discussion question CTA, 3-5 relevant hashtags.",
        "   - LinkedIn: Authoritative executive brief suitable for Jama Abdulahi's professional real estate & institutional investor network, structured with concise key findings, verified metrics only, analytical CTA, 3-5 industry hashtags.",
        "5. Populate verifiedFacts (Key Findings) as 2-4 concise, factual bullets directly supported by SOURCE_RECORD.",
      ].join("\n");

      const prompt = JSON.stringify({
        requestedPlatforms,
        SOURCE_RECORD: {
          sourceType: source.sourceType,
          title: source.title,
          categoryOrRegion: source.categoryOrRegion,
          status: source.status,
          canonicalUrl: source.canonicalUrl,
          publishedAt: source.publishedAt,
          updatedAt: source.updatedAt,
          summary: source.summary,
          verifiedMetrics: source.verifiedMetrics,
          bodyText: source.plainBody,
          existingImageAlt: source.imageAlt,
        },
      });

      const variantSchema = {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          body: { type: Type.STRING },
          shortDescription: { type: Type.STRING },
          verifiedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
          hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          cta: { type: Type.STRING },
          suggestedImageDescription: { type: Type.STRING },
        },
        required: ["headline", "body", "shortDescription", "verifiedFacts", "hashtags", "cta"],
      };

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              facebook: variantSchema,
              linkedin: variantSchema,
              instagram: variantSchema,
              x: variantSchema,
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim()) as Record<string, any>;

      const buildVariantOutput = (platform: SocialPlatform) => {
        const raw = parsed[platform] || parsed.linkedin || parsed.facebook || {};
        const targetUrl = buildUtmUrl(source!.canonicalUrl, {
          utm_source: platform,
          utm_medium: "social",
          utm_campaign: campaignSlug,
          utm_content: utmContent,
        });
        return {
          platform,
          enabled: requestedPlatforms.includes(platform),
          headline: String(raw.headline || source!.title).trim(),
          body: String(raw.body || source!.summary).trim(),
          shortDescription: String(raw.shortDescription || source!.summary).trim(),
          verifiedFacts: Array.isArray(raw.verifiedFacts) ? raw.verifiedFacts.map(String) : [],
          hashtags: Array.isArray(raw.hashtags)
            ? raw.hashtags.map((h: any) => (String(h).startsWith("#") ? String(h) : `#${String(h).replace(/^#+/, "")}`))
            : ["#RealEstate", "#GlobalMarkets", "#AmaanEstate"],
          cta: String(raw.cta || `Read the full report on AMAAN ESTATE`).trim(),
          suggestedImageDescription: String(raw.suggestedImageDescription || source!.imageAlt || "").trim(),
          canonicalUrl: source!.canonicalUrl,
          targetUrl,
          imageUrl: source!.imageUrl,
          imageAlt: source!.imageAlt,
        };
      };

      return res.status(200).json({
        source,
        campaign: {
          utm_medium: "social",
          utm_campaign: campaignSlug,
          utm_content: utmContent,
          ga4MeasurementId: GA4_MEASUREMENT_ID,
        },
        variants: requestedPlatforms.map(buildVariantOutput),
      });
    } catch (err: any) {
      console.error("[Social Studio Gemini] Error:", err);
      return res.status(502).json({
        error: err?.message || "Failed to generate grounded social copy with Gemini.",
      });
    }
  });

  // 6. Posts Queue CRUD, Schedule, Cancel, Publish & Manual Share
  app.get("/api/social/posts", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const [{ posts, logs, schemaPending }, sources] = await Promise.all([
      fetchPostsStore(auth.admin.bearerToken),
      loadCmsSources(auth.admin.bearerToken),
    ]);

    const sourceMap = new Map(sources.map((s) => [`${s.sourceType}:${s.id}`, s]));
    const annotatedPosts = posts.map((p) => {
      const liveSource =
        sourceMap.get(`${p.source_type}:${p.source_id}`) ||
        sources.find((s) => s.sourceType === p.source_type && s.slug === p.source_slug);
      const sourceUpdatedAfterDraft = Boolean(
        liveSource && p.source_content_hash && liveSource.contentHash !== p.source_content_hash
      );
      return {
        ...p,
        sourceUpdatedAfterDraft,
        latestSourceHash: liveSource?.contentHash || null,
      };
    });

    return res.status(200).json({ posts: annotatedPosts, logs, schemaPending });
  });

  app.post("/api/social/posts", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const body = req.body || {};
    const postId = typeof body.id === "string" && body.id.trim() ? body.id.trim() : crypto.randomUUID();
    const sourceUrl = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";

    const normalizeSiteOrExternalUrl = (raw?: string | null): string | null => {
      const cleaned = typeof raw === "string" ? raw.trim() : "";
      if (!cleaned) return null;
      if (cleaned.startsWith("/") && !cleaned.startsWith("//")) {
        return `${CANONICAL_ORIGIN}${cleaned}`;
      }
      return cleaned;
    };

    const normalizedImageUrl = normalizeSiteOrExternalUrl(body.imageUrl);

    try {
      await assertSafeExternalUrl(sourceUrl);
      if (normalizedImageUrl) {
        await assertSafeExternalUrl(normalizedImageUrl);
      }
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || "Invalid HTTPS URL." });
    }

    const now = new Date().toISOString();
    const rawVariants = Array.isArray(body.variants) ? body.variants : [];
    const { posts: existingPosts } = await fetchPostsStore(auth.admin.bearerToken);
    const existingPost = existingPosts.find((p) => p.id === postId);

    const ALLOWED_STATUSES: SocialPostRecord["status"][] = [
      "draft",
      "ready_for_review",
      "approved",
      "scheduled_manually",
      "shared_manually",
      "published_manually",
      "scheduled",
      "publishing",
      "published",
      "partially_published",
      "failed",
      "cancelled",
    ];
    const requestedStatus: SocialPostRecord["status"] = ALLOWED_STATUSES.includes(body.status)
      ? body.status
      : body.approved
      ? "approved"
      : existingPost?.status || "draft";

    const variants: SocialPostVariantRecord[] = [];
    for (const v of rawVariants) {
      const platform = v.platform as SocialPlatform;
      if (!["facebook", "linkedin", "instagram", "x"].includes(platform)) continue;
      const targetUrl = normalizeSiteOrExternalUrl(String(v.targetUrl || sourceUrl)) || sourceUrl;
      const variantImageUrl = normalizeSiteOrExternalUrl(v.imageUrl) || normalizedImageUrl;
      try {
        await assertSafeExternalUrl(targetUrl);
        if (variantImageUrl) await assertSafeExternalUrl(variantImageUrl);
      } catch (err: any) {
        return res.status(400).json({ error: `Invalid ${platform} URL: ${err?.message}` });
      }

      const prevVariant = existingPost?.variants.find((ev) => ev.platform === platform);
      const isAlreadyShared =
        prevVariant?.platform_status === "published" ||
        prevVariant?.platform_status === "shared_manually" ||
        prevVariant?.platform_status === "published_manually" ||
        prevVariant?.platform_status === "manual_shared";

      const nextVariantStatus: SocialPostVariantRecord["platform_status"] = isAlreadyShared
        ? prevVariant!.platform_status
        : v.platform_status ||
          (requestedStatus === "ready_for_review" || requestedStatus === "approved"
            ? requestedStatus
            : "draft");

      variants.push({
        id: prevVariant?.id || String(v.id || crypto.randomUUID()),
        post_id: postId,
        platform,
        enabled: v.enabled !== false,
        headline: String(v.headline || "").trim(),
        body: String(v.body || "").trim(),
        short_description: String(v.shortDescription || v.short_description || "").trim(),
        verified_facts: Array.isArray(v.verifiedFacts) ? v.verifiedFacts.map(String) : [],
        hashtags: Array.isArray(v.hashtags) ? v.hashtags.map(String) : [],
        cta: String(v.cta || "").trim(),
        target_url: targetUrl,
        image_url: variantImageUrl,
        image_alt: v.imageAlt || body.imageAlt || null,
        platform_status: nextVariantStatus,
        external_post_id: prevVariant?.external_post_id || v.external_post_id || null,
        external_post_url: prevVariant?.external_post_url || v.external_post_url || null,
        idempotency_key: prevVariant?.idempotency_key || `${postId}:${platform}`,
        published_at: prevVariant?.published_at || v.published_at || null,
        manual_shared_at: prevVariant?.manual_shared_at || v.manual_shared_at || null,
        last_error: prevVariant?.last_error || null,
        created_at: prevVariant?.created_at || now,
        updated_at: now,
      });
    }

    const post: SocialPostRecord = {
      id: postId,
      source_type: body.sourceType,
      source_id: String(body.sourceId || ""),
      source_slug: String(body.sourceSlug || ""),
      source_title: String(body.sourceTitle || ""),
      source_url: sourceUrl,
      source_updated_at: body.sourceUpdatedAt || null,
      source_content_hash: body.sourceContentHash || null,
      utm_source: String(body.utmSource || "social"),
      utm_medium: String(body.utmMedium || "social"),
      utm_campaign: String(body.utmCampaign || slugifyMarketSegment(body.sourceSlug || body.sourceTitle)),
      utm_content: String(body.utmContent || ""),
      image_url: normalizedImageUrl,
      image_alt: body.imageAlt || null,
      status:
        existingPost?.status === "published" ||
        existingPost?.status === "shared_manually" ||
        existingPost?.status === "published_manually"
          ? existingPost.status
          : requestedStatus,
      scheduled_for: existingPost?.scheduled_for || null,
      manual_shared_at: existingPost?.manual_shared_at || null,
      timezone: String(body.timezone || "UTC"),
      approved_by:
        body.approved || requestedStatus === "approved"
          ? auth.admin.userId
          : existingPost?.approved_by || null,
      approved_at:
        body.approved || requestedStatus === "approved"
          ? now
          : existingPost?.approved_at || null,
      created_by: existingPost?.created_by || auth.admin.userId,
      created_at: existingPost?.created_at || now,
      updated_at: now,
      variants,
    };

    const saved = await savePostStore(post, auth.admin.bearerToken);
    await appendAuditLog(
      {
        post_id: post.id,
        variant_id: null,
        platform: "system",
        action: existingPost ? "draft_updated" : "draft_created",
        status: "info",
        request_summary: {
          sourceTitle: post.source_title,
          platforms: variants.filter((v) => v.enabled).map((v) => v.platform),
        },
        response_summary: { status: post.status },
        error_message: null,
        actor_id: auth.admin.userId,
      },
      auth.admin.bearerToken
    );

    return res.status(200).json({ post: saved.post, schemaPending: saved.schemaPending });
  });

  app.post("/api/social/posts/:id/status", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const nextStatus = req.body?.status as SocialPostRecord["status"];
    const validManualStatuses: SocialPostRecord["status"][] = [
      "draft",
      "ready_for_review",
      "approved",
      "scheduled_manually",
      "shared_manually",
      "published_manually",
      "cancelled",
    ];
    if (!validManualStatuses.includes(nextStatus)) {
      return res.status(400).json({ error: "Invalid manual workflow status." });
    }

    const { posts } = await fetchPostsStore(auth.admin.bearerToken);
    const post = posts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Social post not found." });

    const now = new Date().toISOString();
    const updatedPost: SocialPostRecord = {
      ...post,
      status: nextStatus,
      scheduled_for: nextStatus === "cancelled" || nextStatus === "draft" ? null : post.scheduled_for,
      approved_by:
        nextStatus === "approved" || nextStatus === "scheduled_manually"
          ? auth.admin.userId
          : post.approved_by,
      approved_at:
        nextStatus === "approved" || nextStatus === "scheduled_manually"
          ? post.approved_at || now
          : post.approved_at,
      manual_shared_at:
        nextStatus === "shared_manually" || nextStatus === "published_manually"
          ? post.manual_shared_at || now
          : post.manual_shared_at || null,
      updated_at: now,
      variants: post.variants.map((v) => {
        const isTerminalShared =
          v.platform_status === "published" ||
          v.platform_status === "shared_manually" ||
          v.platform_status === "published_manually" ||
          v.platform_status === "manual_shared";
        if (isTerminalShared && nextStatus !== "cancelled") {
          return v;
        }
        return {
          ...v,
          platform_status: v.enabled ? (nextStatus as SocialPostVariantRecord["platform_status"]) : v.platform_status,
          updated_at: now,
        };
      }),
    };

    const saved = await savePostStore(updatedPost, auth.admin.bearerToken);
    await appendAuditLog(
      {
        post_id: post.id,
        variant_id: null,
        platform: "system",
        action: `status_${nextStatus}`,
        status: "info",
        request_summary: { status: nextStatus },
        response_summary: { status: updatedPost.status },
        error_message: null,
        actor_id: auth.admin.userId,
      },
      auth.admin.bearerToken
    );

    return res.status(200).json({ post: saved.post, schemaPending: saved.schemaPending });
  });

  app.post("/api/social/posts/:id/schedule", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const { approved, scheduledFor, timezone } = req.body || {};
    if (!approved) {
      return res.status(400).json({ error: "Human review confirmation is required before setting a planned share date." });
    }
    const scheduledMs = Date.parse(String(scheduledFor || ""));
    if (!scheduledFor || Number.isNaN(scheduledMs) || scheduledMs < Date.now() - 60_000) {
      return res.status(400).json({ error: "Select a valid future date and time for the manual share reminder." });
    }

    const { posts } = await fetchPostsStore(auth.admin.bearerToken);
    const post = posts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Social post not found." });

    const now = new Date().toISOString();
    const updatedPost: SocialPostRecord = {
      ...post,
      status: "scheduled_manually",
      scheduled_for: new Date(scheduledMs).toISOString(),
      timezone: String(timezone || post.timezone || "UTC"),
      approved_by: auth.admin.userId,
      approved_at: post.approved_at || now,
      updated_at: now,
      variants: post.variants.map((v) => ({
        ...v,
        platform_status:
          v.platform_status === "published" ||
          v.platform_status === "shared_manually" ||
          v.platform_status === "published_manually" ||
          v.platform_status === "manual_shared"
            ? v.platform_status
            : v.enabled
            ? "scheduled_manually"
            : v.platform_status,
        updated_at: now,
      })),
    };

    const saved = await savePostStore(updatedPost, auth.admin.bearerToken);
    await appendAuditLog(
      {
        post_id: post.id,
        variant_id: null,
        platform: "system",
        action: "post_scheduled_manually",
        status: "info",
        request_summary: { scheduledFor: updatedPost.scheduled_for, timezone: updatedPost.timezone },
        response_summary: { note: "Planned manual share date recorded (no automatic posting)" },
        error_message: null,
        actor_id: auth.admin.userId,
      },
      auth.admin.bearerToken
    );

    return res.status(200).json({ post: saved.post, schemaPending: saved.schemaPending });
  });

  app.post("/api/social/posts/:id/cancel", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const { posts } = await fetchPostsStore(auth.admin.bearerToken);
    const post = posts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Social post not found." });

    const now = new Date().toISOString();
    const updatedPost: SocialPostRecord = {
      ...post,
      status: "cancelled",
      scheduled_for: null,
      updated_at: now,
      variants: post.variants.map((v) => ({
        ...v,
        platform_status:
          v.platform_status === "published" ||
          v.platform_status === "shared_manually" ||
          v.platform_status === "published_manually" ||
          v.platform_status === "manual_shared"
            ? v.platform_status
            : "cancelled",
        updated_at: now,
      })),
    };

    const saved = await savePostStore(updatedPost, auth.admin.bearerToken);
    await appendAuditLog(
      {
        post_id: post.id,
        variant_id: null,
        platform: "system",
        action: "schedule_cancelled",
        status: "info",
        request_summary: {},
        response_summary: {},
        error_message: null,
        actor_id: auth.admin.userId,
      },
      auth.admin.bearerToken
    );

    return res.status(200).json({ post: saved.post, schemaPending: saved.schemaPending });
  });

  app.post("/api/social/posts/:id/publish", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const { approved, platforms } = req.body || {};
    if (!approved) {
      return res.status(400).json({ error: "Explicit human approval is required before publishing." });
    }

    const { posts } = await fetchPostsStore(auth.admin.bearerToken);
    const post = posts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Social post not found." });

    try {
      const outcome = await executePostPublish({
        post,
        bearerToken: auth.admin.bearerToken,
        actorId: auth.admin.userId,
        targetPlatforms: Array.isArray(platforms) ? platforms : undefined,
      });
      return res.status(200).json(outcome);
    } catch (err: any) {
      return res.status(409).json({ error: err?.message || "Unable to publish right now." });
    }
  });

  app.post("/api/social/posts/:id/mark-manual-shared", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const platform = req.body?.platform as SocialPlatform;
    const externalPostUrl =
      typeof req.body?.externalPostUrl === "string" ? req.body.externalPostUrl.trim() : "";
    const rawSharedDate =
      typeof req.body?.sharedDate === "string" ? req.body.sharedDate.trim() : "";
    const requestedVariantStatus: "shared_manually" | "published_manually" =
      req.body?.variantStatus === "published_manually" ? "published_manually" : "shared_manually";

    if (!["facebook", "linkedin", "instagram", "x"].includes(platform)) {
      return res.status(400).json({ error: "Valid platform is required." });
    }
    if (externalPostUrl) {
      try {
        await assertSafeExternalUrl(externalPostUrl);
      } catch (err: any) {
        return res.status(400).json({ error: err?.message || "Invalid live post URL." });
      }
    }

    let sharedTimestamp = new Date().toISOString();
    if (rawSharedDate) {
      const parsedMs = Date.parse(rawSharedDate);
      if (Number.isNaN(parsedMs)) {
        return res.status(400).json({ error: "Invalid shared date format." });
      }
      sharedTimestamp = new Date(parsedMs).toISOString();
    }

    const { posts } = await fetchPostsStore(auth.admin.bearerToken);
    const post = posts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Social post not found." });

    const now = new Date().toISOString();
    const updatedVariants = post.variants.map((v) =>
      v.platform === platform
        ? {
            ...v,
            platform_status: requestedVariantStatus,
            external_post_url: externalPostUrl || v.external_post_url,
            external_post_id: v.external_post_id || `manual-${Date.now()}`,
            published_at: sharedTimestamp,
            manual_shared_at: sharedTimestamp,
            last_error: null,
            updated_at: now,
          }
        : v
    );

    const enabled = updatedVariants.filter((v) => v.enabled);
    const isSharedState = (s: SocialPostVariantRecord["platform_status"]) =>
      s === "published" ||
      s === "shared_manually" ||
      s === "published_manually" ||
      s === "manual_shared";

    const allDone = enabled.length > 0 && enabled.every((v) => isSharedState(v.platform_status));
    const allPublishedManually =
      allDone &&
      enabled.every(
        (v) => v.platform_status === "published_manually" || v.platform_status === "published"
      );

    const nextPostStatus: SocialPostRecord["status"] = allPublishedManually
      ? "published_manually"
      : requestedVariantStatus === "published_manually" && enabled.length === 1
      ? "published_manually"
      : "shared_manually";

    const updatedPost: SocialPostRecord = {
      ...post,
      status: nextPostStatus,
      approved_by: post.approved_by || auth.admin.userId,
      approved_at: post.approved_at || now,
      manual_shared_at: sharedTimestamp,
      updated_at: now,
      variants: updatedVariants,
    };

    const saved = await savePostStore(updatedPost, auth.admin.bearerToken);
    await appendAuditLog(
      {
        post_id: post.id,
        variant_id: null,
        platform,
        action: requestedVariantStatus,
        status: "success",
        request_summary: { sharedTimestamp },
        response_summary: { externalPostUrl: externalPostUrl || null },
        error_message: null,
        actor_id: auth.admin.userId,
      },
      auth.admin.bearerToken
    );

    return res.status(200).json({ post: saved.post, schemaPending: saved.schemaPending });
  });

  app.delete("/api/social/posts/:id", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const result = await deletePostStore(req.params.id, auth.admin.bearerToken);
    return res.status(200).json(result);
  });

  app.post("/api/social/scheduler/run", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
    const result = await runDueScheduledSocialPosts();
    return res.status(200).json(result);
  });

  // 7. Social Analytics & GA4 G-F9LW304JWK UTM Tracking
  app.get("/api/social/analytics", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const { posts, logs } = await fetchPostsStore(auth.admin.bearerToken);

    const sharedVariants = posts.flatMap((p) =>
      p.variants
        .filter(
          (v) =>
            v.platform_status === "shared_manually" ||
            v.platform_status === "published_manually" ||
            v.platform_status === "published" ||
            v.platform_status === "manual_shared"
        )
        .map((v) => ({ post: p, variant: v }))
    );

    return res.status(200).json({
      ga4MeasurementId: GA4_MEASUREMENT_ID,
      ga4UtmAvailable: true,
      ga4StatusMessage: `Google Analytics 4 (${GA4_MEASUREMENT_ID}) is active on amaanestate.com via Google Tag Manager (GTM-TGGX2LR5). Every Facebook and LinkedIn draft generated here includes clean UTM tracking parameters (utm_source, utm_medium=social, utm_campaign, utm_content).`,
      ga4DistinctionNotice:
        "Generated UTM links are attribution links embedded in your posts. Actual referral sessions, page views, and engagement conversions are measured separately inside your Google Analytics 4 (G-F9LW304JWK) dashboard — Social Media Studio never fabricates clicks or impressions.",
      counts: {
        totalCampaigns: posts.length,
        draft: posts.filter((p) => p.status === "draft").length,
        readyForReview: posts.filter((p) => p.status === "ready_for_review").length,
        approved: posts.filter((p) => p.status === "approved").length,
        scheduledManually: posts.filter(
          (p) => p.status === "scheduled_manually" || p.status === "scheduled"
        ).length,
        sharedManually: posts.filter(
          (p) => p.status === "shared_manually" || p.status === "partially_published"
        ).length,
        publishedManually: posts.filter(
          (p) => p.status === "published_manually" || p.status === "published"
        ).length,
        cancelled: posts.filter((p) => p.status === "cancelled").length,
        sharedVariants: sharedVariants.length,
        recentLogCount: logs.length,
      },
      trackedCampaignLinks: posts.map((p) => ({
        postId: p.id,
        sourceType: p.source_type,
        sourceTitle: p.source_title,
        status: p.status,
        utmCampaign: p.utm_campaign,
        utmContent: p.utm_content,
        variants: p.variants
          .filter((v) => v.enabled)
          .map((v) => ({
            platform: v.platform,
            platformStatus: v.platform_status,
            targetUrl: v.target_url,
            externalPostUrl: v.external_post_url,
            publishedAt: v.published_at,
            manualSharedAt: v.manual_shared_at || v.published_at || null,
          })),
      })),
    });
  });
}
