import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import zlib from "zlib";
import dotenv from "dotenv";
import sharp from "sharp";
import type { ViteDevServer } from "vite";
import {
  SEED_ARTICLE_BY_SLUG,
  ALL_SEED_EDITORIAL_ARTICLES,
  countArticleBodyWords,
} from "./src/data/allArticles";
import {
  normalizeArticleSlugInput,
  resolveLegacyArticleRedirectSlug,
} from "./src/lib/legacyRedirects";
import {
  buildBreadcrumbStructuredData,
  buildHomeStructuredData,
  CATEGORY_EDITORIAL_INTROS,
  CATEGORY_FALLBACK_SEO_META,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_SEO_DESCRIPTION,
  DEFAULT_SEO_TITLE,
  detectContentLanguage,
  formatSeoTitle,
  STATIC_ROUTE_SEO_META,
  truncateAtWordBoundary,
} from "./src/lib/seoUtils";
import {
  getActiveRedirectSourceSet,
  lookupActiveRedirect,
  registerSeoRoutes,
} from "./server/seoRoutes";
import {
  fetchEligibleComparisonsForSitemap,
  fetchEligibleGlobalMarketsForSitemap,
  fetchGlobalMarketComparisonForSeo,
  fetchGlobalMarketCountryForSeo,
  fetchGlobalMarketReportForSeo,
  registerGlobalMarketsRoutes,
} from "./server/globalMarketsRoutes";
import {
  aggregateCountrySummaries,
  formatMarketCurrency,
  formatMarketDateLabel,
  formatMarketTrend,
  getComparisonMetricScope,
  hasFixedComparisonOgDimensions,
  resolveCityMarketBasis,
  resolveComparisonCanonicalUrl,
  resolveComparisonSocialImageMetadata,
  resolveComparisonTableMetricLabels,
  resolveMarketSocialImageMetadata,
  resolveReportCanonicalUrl,
  slugifyMarketSegment,
} from "./src/lib/globalMarkets";
import { assertPublicHttpsImageUrl } from "./server/networkSecurity";
import {
  evaluateAdSensePageEligibility,
  normalizeLanguageTag,
  OFFICIAL_ADSENSE_PUBLISHER_ID,
} from "./src/lib/languagePolicy";
import { isRestrictedConsentCountryCode } from "./src/lib/consentMode";
import {
  OFFICIAL_CONTACT_EMAIL,
  renderTrustPageSsrHtml,
} from "./src/lib/trustContent";
import {
  registerSocialStudioRoutes,
  runDueScheduledSocialPosts,
} from "./server/socialStudioRoutes";
import { registerAdvertisingRoutes } from "./server/advertisingRoutes";
import { isEditorialDeskAuthor } from "./src/lib/authorAttribution";
import { enhanceEditorialHtmlAccessibility } from "./src/lib/editorialAccessibility";

dotenv.config();

let devViteServer: ViteDevServer | null = null;

const PORT = 3000;
export const app = express();
app.set("trust proxy", 1);

app.use((req, res, next) => {
  if (req.method === "HEAD") return next();
  const acceptEncoding = String(req.headers["accept-encoding"] || "");
  const supportsBr = /\bbr\b/i.test(acceptEncoding);
  const supportsGzip = /\bgzip\b/i.test(acceptEncoding);
  if (!supportsBr && !supportsGzip) return next();

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);
  let compressStream: zlib.BrotliCompress | zlib.Gzip | null = null;
  let compressionDecided = false;

  const shouldCompress = () => {
    if (res.headersSent) return false;
    if (res.statusCode === 204 || res.statusCode === 206 || res.statusCode === 304) return false;
    if (res.getHeader("Content-Encoding")) return false;
    const contentType = String(res.getHeader("Content-Type") || "");
    return /^(text\/|application\/(javascript|x-javascript|json|xml|rss\+xml)|image\/svg\+xml)/i.test(
      contentType
    );
  };

  const ensureCompressed = (firstChunk?: any) => {
    if (compressionDecided) return;
    compressionDecided = true;
    const byteLen =
      firstChunk === undefined || firstChunk === null
        ? 0
        : Buffer.isBuffer(firstChunk)
        ? firstChunk.length
        : Buffer.byteLength(String(firstChunk));

    if (!shouldCompress()) return;

    const declaredLen = Number(res.getHeader("Content-Length") || 0);
    if (declaredLen > 0 && declaredLen < 1024) return;
    if (declaredLen === 0 && byteLen === 0) return;

    res.removeHeader("Content-Length");
    res.setHeader("Vary", "Accept-Encoding");

    const stream = supportsBr
      ? zlib.createBrotliCompress({
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
          },
        })
      : zlib.createGzip({ level: 6 });

    res.setHeader("Content-Encoding", supportsBr ? "br" : "gzip");
    stream.on("data", (compressedChunk) => {
      if (!res.writableEnded && !res.destroyed) {
        origWrite(compressedChunk);
      }
    });
    stream.on("drain", () => {
      if (!res.destroyed) {
        res.emit("drain");
      }
    });
    stream.on("end", () => {
      if (!res.writableEnded && !res.destroyed) {
        origEnd();
      }
    });
    stream.on("error", (err) => {
      console.warn("[Compression] Stream error:", err instanceof Error ? err.message : err);
      if (!res.writableEnded && !res.destroyed) {
        origEnd();
      }
    });
    res.once("close", () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
    });
    compressStream = stream;
  };

  res.write = ((chunk: any, encoding?: any, cb?: any): boolean => {
    ensureCompressed(chunk);
    if (compressStream) {
      return compressStream.write(chunk, encoding, cb);
    }
    return origWrite(chunk, encoding, cb);
  }) as typeof res.write;

  res.end = ((chunk?: any, encoding?: any, cb?: any): any => {
    ensureCompressed(chunk);
    if (compressStream) {
      if (typeof chunk === "function") {
        compressStream.end(chunk);
      } else if (chunk !== undefined && chunk !== null) {
        compressStream.end(chunk, encoding, cb);
      } else {
        compressStream.end(cb);
      }
      return res;
    }
    return origEnd(chunk, encoding, cb);
  }) as typeof res.end;

  next();
});

app.use(express.json());

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

app.use((req, res, next) => {
  const rawHost = (req.headers["x-forwarded-host"] || req.headers.host || "").toString().split(",")[0].trim();
  const hostname = rawHost.split(":")[0].toLowerCase();
  if (hostname === "amaanestate.com") {
    return res.redirect(308, `https://www.amaanestate.com${req.originalUrl}`);
  }
  return next();
});

// Block direct public access to SQL dumps, config manifests, env files, and source/docs directories
const BLOCKED_SENSITIVE_PREFIXES = [
  "/supabase",
  "/docs",
  "/server",
  "/.env",
  "/.git",
];
const BLOCKED_SENSITIVE_EXACT = new Set([
  "/package.json",
  "/package-lock.json",
  "/tsconfig.json",
  "/vercel.json",
  "/vite.config.ts",
  "/metadata.json",
  "/api/index.ts",
  "/004_editorial_25_articles.sql",
]);

app.use((req, res, next) => {
  const lowerPath = (req.path || "").toLowerCase();
  const isBlockedPrefix = BLOCKED_SENSITIVE_PREFIXES.some(
    (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`) || lowerPath.startsWith(`${prefix}.`)
  );
  const isBlockedExtension = /\.(sql|env|bak|log|map)$/i.test(lowerPath);
  if (isBlockedPrefix || BLOCKED_SENSITIVE_EXACT.has(lowerPath) || isBlockedExtension) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).type("text/plain; charset=utf-8").send("Not Found");
  }
  return next();
});

// Permanent 301 trailing-slash canonical normalization (except "/" and "/api/*")
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (
    req.path.length > 1 &&
    req.path.endsWith("/") &&
    !req.path.startsWith("/api/") &&
    !req.path.startsWith("/src/") &&
    !req.path.startsWith("/@")
  ) {
    const cleanPath = req.path.replace(/\/+$/, "") || "/";
    const queryIndex = req.url.indexOf("?");
    const qs = queryIndex >= 0 ? req.url.slice(queryIndex) : "";
    return res.redirect(301, `${cleanPath}${qs}`);
  }
  return next();
});

function normalizeCanonicalOrigin(rawUrl?: string | null): string {
  const raw = (rawUrl || "").trim().replace(/\/+$/, "");
  if (!raw) return "https://www.amaanestate.com";
  try {
    const parsed = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    if (parsed.hostname === "www.amaanestate.com" || parsed.hostname === "amaanestate.com") {
      return "https://www.amaanestate.com";
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return "https://www.amaanestate.com";
  }
}

const SITE_URL = normalizeCanonicalOrigin(process.env.CANONICAL_SITE_URL || "https://www.amaanestate.com");
const MAX_URLS_PER_SITEMAP = 45000;
const MAX_BYTES_PER_SITEMAP = 45 * 1024 * 1024;

function getSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

function getCanonicalBaseUrl(reqHost?: string): string {
  if (reqHost && (reqHost.includes("localhost") || reqHost.includes("127.0.0.1"))) {
    return `http://${reqHost}`;
  }
  return SITE_URL;
}

// Helper functions for Open Graph metadata injection & XML escaping
function escapeHtml(str?: string | null): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeXml(str?: string | null): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatSsrInlineBold(raw: string): string {
  return escapeHtml(raw).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function renderMarketProseSsrHtml(
  text?: string | null,
  headingTag: "h3" | "h4" = "h4"
): string {
  const cleaned = (text || "").replace(/\r\n?/g, "\n").trim();
  if (!cleaned) return "";
  return cleaned
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length === 1 && lines[0].startsWith("### ")) {
        return `<${headingTag}>${escapeHtml(lines[0].slice(4).trim())}</${headingTag}>`;
      }
      if (lines.length === 1 && lines[0].startsWith("## ")) {
        return `<${headingTag}>${escapeHtml(lines[0].slice(3).trim())}</${headingTag}>`;
      }
      if (lines.length > 1 && (lines[0].startsWith("## ") || lines[0].startsWith("### "))) {
        const title = lines[0].replace(/^#{2,3}\s+/, "").trim();
        const rest = lines.slice(1);
        const allBullets = rest.every((l) => /^[-*]\s+/.test(l));
        const bodyHtml = allBullets
          ? `<ul>${rest.map((l) => `<li>${formatSsrInlineBold(l.replace(/^[-*]\s+/, "").trim())}</li>`).join("")}</ul>`
          : `<p>${formatSsrInlineBold(rest.join(" "))}</p>`;
        return `<${headingTag}>${escapeHtml(title)}</${headingTag}>${bodyHtml}`;
      }
      if (lines.every((l) => /^[-*]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${formatSsrInlineBold(l.replace(/^[-*]\s+/, "").trim())}</li>`).join("")}</ul>`;
      }
      return `<p>${lines.map((l) => formatSsrInlineBold(l)).join("<br />")}</p>`;
    })
    .join("");
}

function stripHtml(html?: string | null): string {
  if (!html) return "";
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function toIsoTimestamp(value?: string | null): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function maxIsoTimestamp(...values: Array<string | null | undefined>): string | null {
  let maxMs = -1;
  for (const val of values) {
    if (!val) continue;
    const ms = Date.parse(val);
    if (!Number.isNaN(ms) && ms > maxMs) {
      maxMs = ms;
    }
  }
  return maxMs >= 0 ? new Date(maxMs).toISOString() : null;
}

function isValidPublicSlug(slug?: string | null): slug is string {
  if (!slug || typeof slug !== "string") return false;
  const trimmed = slug.trim();
  if (!trimmed || trimmed !== slug) return false;
  if (/[\s/?#\\<>]/.test(trimmed)) return false;
  return true;
}

function resolveAbsoluteImageUrl(imagePath?: string | null, baseUrl = SITE_URL): string {
  if (!imagePath) {
    return `${baseUrl}/images/articles/sovereign-capital-logistics-corridors.jpg`;
  }
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const cleanPath = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${cleanPath}`;
}

async function fetchArticleForOg(slug: string): Promise<{
  title: string;
  slug: string;
  excerpt?: string | null;
  content?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  featured_image?: string | null;
  og_image?: string | null;
  featured_image_alt?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  canonical_url?: string | null;
  robots_directive?: string | null;
  schema_type?: string | null;
  keywords?: string[] | null;
  alternate_language?: string | null;
  alternate_article_slug?: string | null;
  category?: { id?: string; name: string; slug: string } | null;
  author?: { id?: string; name: string; slug?: string; title?: string } | null;
  article_tags?: Array<{ tags?: { name: string; slug: string } | null }>;
} | null> {
  const supabaseConfig = getSupabaseConfig();

  if (supabaseConfig) {
    try {
      const nowIso = encodeURIComponent(new Date().toISOString());
      const selectRelational = encodeURIComponent(
        "*,categories(id,name,slug),authors(id,name,slug,title),article_tags(tags(name,slug))"
      );
      let response = await fetch(
        `${supabaseConfig.url}/rest/v1/articles?slug=eq.${encodeURIComponent(slug)}&status=eq.published&or=(published_at.is.null,published_at.lte.${nowIso})&select=${selectRelational}`,
        {
          headers: {
            apikey: supabaseConfig.anonKey,
            Authorization: `Bearer ${supabaseConfig.anonKey}`,
          },
        }
      );
      if (!response.ok) {
        response = await fetch(
          `${supabaseConfig.url}/rest/v1/articles?slug=eq.${encodeURIComponent(slug)}&status=eq.published&or=(published_at.is.null,published_at.lte.${nowIso})&select=*`,
          {
            headers: {
              apikey: supabaseConfig.anonKey,
              Authorization: `Bearer ${supabaseConfig.anonKey}`,
            },
          }
        );
      }
      if (response.ok) {
        const rows = (await response.json()) as Array<any>;
        if (Array.isArray(rows) && rows.length > 0) {
          const row = rows[0];
          const relCategory = Array.isArray(row.categories) ? row.categories[0] : row.categories;
          const relAuthor = Array.isArray(row.authors) ? row.authors[0] : row.authors;
          return {
            ...row,
            category: relCategory || row.category || null,
            author: relAuthor || row.author || null,
          };
        }
        return null;
      }
    } catch (err) {
      console.error("[OG-SSR] Supabase article lookup error:", err);
    }
  }

  // Fallback to local seed dataset only when Supabase is not configured
  const seed = SEED_ARTICLE_BY_SLUG[slug];
  if (seed) {
    const catMeta = CATEGORY_FALLBACK_SEO_META[seed.category_slug];
    return {
      title: seed.title,
      slug: seed.slug,
      excerpt: seed.excerpt,
      content: seed.content,
      seo_title: seed.seo_title,
      seo_description: seed.seo_description,
      featured_image: seed.featured_image,
      og_image: seed.featured_image,
      featured_image_alt: seed.featured_image_alt,
      published_at: seed.published_at,
      keywords: [seed.primary_keyword, ...(seed.secondary_keywords || [])].filter(Boolean),
      category: {
        name: catMeta?.name || seed.category_slug,
        slug: seed.category_slug,
      },
    };
  }

  return null;
}

async function fetchPublishedArticlesForSsr(options?: {
  categorySlug?: string;
  limit?: number;
}): Promise<Array<{ title: string; slug: string; excerpt?: string | null; categorySlug?: string; categoryName?: string }>> {
  const limit = options?.limit ?? 12;
  const supabaseConfig = getSupabaseConfig();

  if (supabaseConfig) {
    try {
      const nowIso = encodeURIComponent(new Date().toISOString());
      let categoryFilter = "";
      if (options?.categorySlug) {
        const catRes = await fetch(
          `${supabaseConfig.url}/rest/v1/categories?slug=eq.${encodeURIComponent(options.categorySlug)}&select=id,name,slug&limit=1`,
          {
            headers: {
              apikey: supabaseConfig.anonKey,
              Authorization: `Bearer ${supabaseConfig.anonKey}`,
            },
          }
        );
        if (catRes.ok) {
          const cats = (await catRes.json()) as any[];
          if (Array.isArray(cats) && cats.length > 0) {
            categoryFilter = `&category_id=eq.${encodeURIComponent(cats[0].id)}`;
          } else {
            return [];
          }
        }
      }

      const selectCols = encodeURIComponent("title,slug,excerpt,categories(name,slug)");
      const endpoint = `${supabaseConfig.url}/rest/v1/articles?status=eq.published&or=(published_at.is.null,published_at.lte.${nowIso})${categoryFilter}&select=${selectCols}&order=published_at.desc.nullslast,created_at.desc&limit=${limit}`;
      const res = await fetch(endpoint, {
        headers: {
          apikey: supabaseConfig.anonKey,
          Authorization: `Bearer ${supabaseConfig.anonKey}`,
        },
      });
      if (res.ok) {
        const rows = (await res.json()) as any[];
        if (Array.isArray(rows)) {
          return rows
            .filter((r) => isValidPublicSlug(r.slug))
            .map((r) => {
              const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;
              return {
                title: r.title,
                slug: r.slug,
                excerpt: r.excerpt,
                categorySlug: cat?.slug,
                categoryName: cat?.name,
              };
            });
        }
      }
    } catch {
      // Fallback safely to empty or local seed if unconfigured
    }
    return [];
  }

  const filtered = options?.categorySlug
    ? ALL_SEED_EDITORIAL_ARTICLES.filter((a) => a.category_slug === options.categorySlug)
    : ALL_SEED_EDITORIAL_ARTICLES;

  return filtered.slice(0, limit).map((a) => ({
    title: a.title,
    slug: a.slug,
    excerpt: a.excerpt,
    categorySlug: a.category_slug,
    categoryName: CATEGORY_FALLBACK_SEO_META[a.category_slug]?.name || a.category_slug,
  }));
}

function getIndexTemplateHtml(): string {
  const isProdOrVercel =
    (process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL)) && !devViteServer;
  const distAppTemplatePath = path.join(process.cwd(), "dist", "app.template.html");
  const distHtmlPath = path.join(process.cwd(), "dist", "index.html");
  const rootHtmlPath = path.join(process.cwd(), "index.html");

  if (isProdOrVercel && fs.existsSync(distAppTemplatePath)) {
    return fs.readFileSync(distAppTemplatePath, "utf-8");
  }
  if (isProdOrVercel && fs.existsSync(distHtmlPath)) {
    return fs.readFileSync(distHtmlPath, "utf-8");
  }
  if (fs.existsSync(rootHtmlPath)) {
    return fs.readFileSync(rootHtmlPath, "utf-8");
  }
  if (fs.existsSync(distAppTemplatePath)) {
    return fs.readFileSync(distAppTemplatePath, "utf-8");
  }
  if (fs.existsSync(distHtmlPath)) {
    return fs.readFileSync(distHtmlPath, "utf-8");
  }
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8" /></head><body><div id="root"></div></body></html>`;
}

let cachedSsrAdSenseSettings: {
  enabled: boolean;
  clientId: string;
  fetchedAt: number;
} | null = null;

async function fetchSiteSettingsForSsr(): Promise<{
  enabled: boolean;
  clientId: string;
}> {
  if (
    cachedSsrAdSenseSettings &&
    Date.now() - cachedSsrAdSenseSettings.fetchedAt < 60_000
  ) {
    return {
      enabled: cachedSsrAdSenseSettings.enabled,
      clientId: cachedSsrAdSenseSettings.clientId,
    };
  }

  let enabled = true;
  let clientId = OFFICIAL_ADSENSE_PUBLISHER_ID;

  const supabaseConfig = getSupabaseConfig();
  if (supabaseConfig) {
    try {
      const response = await fetch(
        `${supabaseConfig.url}/rest/v1/site_settings?select=adsense_enabled,adsense_client_id&limit=1`,
        {
          headers: {
            apikey: supabaseConfig.anonKey,
            Authorization: `Bearer ${supabaseConfig.anonKey}`,
          },
        }
      );
      if (response.ok) {
        const rows = (await response.json()) as Array<{
          adsense_enabled?: boolean | null;
          adsense_client_id?: string | null;
        }>;
        if (Array.isArray(rows) && rows.length > 0) {
          if (typeof rows[0].adsense_enabled === "boolean") {
            enabled = rows[0].adsense_enabled;
          }
          if (typeof rows[0].adsense_client_id === "string" && rows[0].adsense_client_id.trim()) {
            clientId = rows[0].adsense_client_id.trim();
          }
        }
      }
    } catch {
      // Fallback safely to official publisher defaults
    }
  }

  cachedSsrAdSenseSettings = {
    enabled,
    clientId,
    fetchedAt: Date.now(),
  };

  return { enabled, clientId };
}

function ogLocaleForLang(lang: string): string {
  const norm = normalizeLanguageTag(lang);
  if (norm === "so") return "so_SO";
  if (norm === "ar") return "ar_AR";
  if (norm === "fr") return "fr_FR";
  if (norm === "es") return "es_ES";
  return "en_US";
}

function injectAdSenseScriptTag(
  html: string,
  params: {
    pathname: string;
    lang: string;
    noIndex?: boolean;
    isNotFound?: boolean;
    adsenseEnabled?: boolean;
    clientId?: string;
  }
): string {
  let cleanHtml = html.replace(
    /<script\b[^>]*src=["'][^"']*pagead\/js\/adsbygoogle\.js[^"']*["'][^>]*>[\s\S]*?<\/script>/gi,
    ""
  );

  const decision = evaluateAdSensePageEligibility({
    pathname: params.pathname,
    lang: params.lang,
    noIndex: params.noIndex,
    isNotFound: params.isNotFound,
    adsenseEnabled: params.adsenseEnabled,
  });

  if (!decision.eligible) {
    return cleanHtml;
  }

  const clientId =
    (params.clientId || OFFICIAL_ADSENSE_PUBLISHER_ID).trim() ||
    OFFICIAL_ADSENSE_PUBLISHER_ID;
  const tag = `    <script async crossorigin="anonymous" src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(clientId)}"></script>`;
  return cleanHtml.replace("</head>", `${tag}\n  </head>`);
}

function setHtmlDocumentLang(html: string, lang: string): string {
  const normalized = normalizeLanguageTag(lang, "en");
  return html.replace(/<html\b([^>]*)>/i, (_match, attrs: string) => {
    if (/\blang\s*=/i.test(attrs)) {
      return `<html${attrs.replace(/\blang\s*=\s*["'][^"']*["']/i, `lang="${escapeHtml(normalized)}"`)}>`;
    }
    return `<html lang="${escapeHtml(normalized)}"${attrs}>`;
  });
}

function stripJsonLdScripts(html: string): string {
  return html.replace(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
    ""
  );
}

function renderJsonLdScripts(blocks: Array<Record<string, any>>): string {
  return blocks
    .filter(Boolean)
    .map((block) => {
      const safeJson = JSON.stringify(block).replace(/</g, "\\u003c");
      return `    <script type="application/ld+json" data-amaan-ssr-seo="true">${safeJson}</script>`;
    })
    .join("\n");
}

function sanitizeArticleBodyForSsr(rawBody?: string | null): string {
  if (!rawBody) return "";
  const sanitized = rawBody
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  return enhanceEditorialHtmlAccessibility(sanitized);
}

function buildSsrFooterHtml(): string {
  const currentYear = new Date().getUTCFullYear();
  return `<footer class="ae-ft border-t border-[#E5E0D8] mt-10 pt-8 pb-6 text-[13px] text-[#4A4843]">
      <div class="ae-ft-in max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="ae-ft-g" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1.5rem;">
          <div>
            <p style="font-weight:700;color:#141413;margin:0 0 0.5rem;letter-spacing:0.04em;">AMAAN ESTATE</p>
            <p style="margin:0 0 0.5rem;line-height:1.55;">Global Real Estate Media, Research &amp; Market Intelligence.</p>
            <p style="margin:0;"><a href="mailto:${escapeHtml(OFFICIAL_CONTACT_EMAIL)}" style="color:#1E3A5F;">${escapeHtml(OFFICIAL_CONTACT_EMAIL)}</a></p>
          </div>
          <div>
            <p style="font-weight:600;color:#141413;margin:0 0 0.5rem;">Global Markets &amp; Editorial</p>
            <ul style="list-style:none;padding:0;margin:0;line-height:1.85;">
              <li><a href="/global-markets">Global Markets Hub</a></li>
              <li><a href="/investment">Real Estate Investment</a></li>
              <li><a href="/architecture">Architecture</a></li>
              <li><a href="/construction">Construction</a></li>
              <li><a href="/home-living">Home &amp; Living</a></li>
              <li><a href="/news">Global Real Estate News</a></li>
            </ul>
          </div>
          <div>
            <p style="font-weight:600;color:#141413;margin:0 0 0.5rem;">Publication</p>
            <ul style="list-style:none;padding:0;margin:0;line-height:1.85;">
              <li><a href="/about">About AmaanEstate</a></li>
              <li><a href="/contact">Contact Desk</a></li>
              <li><a href="/editorial-policy">Editorial Policy</a></li>
              <li><a href="/corrections-policy">Corrections Policy</a></li>
              <li><a href="/newsletter">Newsletter</a></li>
            </ul>
          </div>
          <div>
            <p style="font-weight:600;color:#141413;margin:0 0 0.5rem;">Policies &amp; Trust</p>
            <ul style="list-style:none;padding:0;margin:0;line-height:1.85;">
              <li><a href="/privacy-policy">Privacy Policy</a></li>
              <li><a href="/cookie-policy">Cookie Policy</a></li>
              <li><a href="/advertising-disclosure">Advertising Disclosure</a></li>
              <li><a href="/terms">Terms of Use</a></li>
              <li><a href="/sitemap.xml">XML Sitemap</a> · <a href="/robots.txt">Robots.txt</a></li>
            </ul>
          </div>
        </div>
        <p style="margin:1.5rem 0 0;padding-top:1rem;border-top:1px solid #E5E0D8;font-size:0.75rem;color:#6E6B64;">&copy; ${currentYear} AMAAN ESTATE. Independent real estate reporting and market research for informational purposes only.</p>
      </div>
    </footer>`;
}

function injectSsrRootShell(
  html: string,
  options: {
    mainHtml: string;
  }
): string {
  const shell = `<div id="root"><div class="ae-ssr min-h-screen flex flex-col bg-[#FAF8F5] text-[#141413]" data-amaan-ssr="true">
    <a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-[#1E3A5F] focus:text-white focus:text-xs focus:font-semibold focus:rounded focus:shadow-lg">Skip to main content</a>
    <header class="ae-hd sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-[#E5E0D8]">
      <div class="ae-hd-in max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[72px] flex items-center justify-between gap-x-4 sm:gap-x-6">
        <a href="/" aria-label="AmaanEstate — Global Real Estate Media, Research &amp; Market Intelligence" style="display:inline-flex;align-items:center;flex-shrink:0;text-decoration:none;">
          <picture style="display:inline-block;flex-shrink:0;">
            <source type="image/avif" srcset="/images/amaanestate-logo-240.avif 240w, /images/amaanestate-logo-360.avif 360w, /images/amaanestate-logo-720.avif 720w" sizes="(max-width: 639px) 120px, 175px" />
            <source type="image/webp" srcset="/images/amaanestate-logo-240.webp 240w, /images/amaanestate-logo-360.webp 360w, /images/amaanestate-logo-720.webp 720w" sizes="(max-width: 639px) 120px, 175px" />
            <img src="/images/amaanestate-logo.png" alt="AmaanEstate — Global Real Estate Media, Research &amp; Market Intelligence" width="1672" height="941" loading="eager" decoding="async" style="display:block;height:44px;width:auto;max-width:120px;object-fit:contain;" class="block select-none aspect-[1672/941] h-11 sm:h-[64px] w-auto max-w-[120px] sm:max-w-[175px] object-contain lg:h-[60px]" />
          </picture>
        </a>
        <nav aria-label="Primary navigation" class="ae-nav hidden lg:flex items-center gap-5 xl:gap-6 text-[13px] font-medium text-[#5C5A55]">
          <a href="/" class="whitespace-nowrap shrink-0 py-1 hover:text-[#141413]">Home</a>
          <a href="/global-markets" class="whitespace-nowrap shrink-0 py-1 hover:text-[#141413]">Global Markets</a>
          <a href="/investment" class="whitespace-nowrap shrink-0 py-1 hover:text-[#141413]">Investment</a>
          <a href="/architecture" class="whitespace-nowrap shrink-0 py-1 hover:text-[#141413]">Architecture</a>
          <a href="/news" class="whitespace-nowrap shrink-0 py-1 hover:text-[#141413]">Global News</a>
          <a href="/about" class="whitespace-nowrap shrink-0 py-1 hover:text-[#141413]">About</a>
          <a href="/contact" class="whitespace-nowrap shrink-0 py-1 hover:text-[#141413]">Contact</a>
        </nav>
        <div style="display:flex;align-items:center;gap:0.5rem;flex-shrink:0;">
          <a href="/search" aria-label="Search articles" class="ae-btn ae-btn-s hidden sm:inline-flex items-center justify-center min-h-[40px] px-3 py-2 text-xs font-semibold text-[#141413] bg-white border border-[#E5E0D8] rounded whitespace-nowrap shrink-0">Search</a>
          <a href="/login" aria-label="Login or create account" class="ae-btn inline-flex items-center justify-center min-h-[40px] px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A5F] rounded whitespace-nowrap shrink-0">Login</a>
        </div>
      </div>
    </header>
    <main id="main-content" tabindex="-1" class="ae-main flex-1 min-w-0 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-10">${options.mainHtml}</main>
    ${buildSsrFooterHtml()}
  </div></div>`;

  return replaceSsrRootBlock(html, shell);
}

function hasHomeStaticShellMarkers(html: string): boolean {
  const dynamicMarker = /<!--AMAAN_HOME_SSR_DYNAMIC_START-->[\s\S]*?<!--AMAAN_HOME_SSR_DYNAMIC_END-->/i;
  const footerMarker = /<!--AMAAN_HOME_SSR_FOOTER_START-->[\s\S]*?<!--AMAAN_HOME_SSR_FOOTER_END-->/i;
  return dynamicMarker.test(html) && footerMarker.test(html);
}

function applyHomeStaticShellContent(html: string, dynamicSectionsHtml: string): string {
  const dynamicMarker = /<!--AMAAN_HOME_SSR_DYNAMIC_START-->[\s\S]*?<!--AMAAN_HOME_SSR_DYNAMIC_END-->/i;
  const footerMarker = /<!--AMAAN_HOME_SSR_FOOTER_START-->[\s\S]*?<!--AMAAN_HOME_SSR_FOOTER_END-->/i;
  return html
    .replace(
      dynamicMarker,
      `<!--AMAAN_HOME_SSR_DYNAMIC_START-->${dynamicSectionsHtml}<!--AMAAN_HOME_SSR_DYNAMIC_END-->`
    )
    .replace(
      footerMarker,
      `<!--AMAAN_HOME_SSR_FOOTER_START-->${buildSsrFooterHtml()}<!--AMAAN_HOME_SSR_FOOTER_END-->`
    );
}

function replaceSsrRootBlock(html: string, rootElementHtml: string): string {
  const rootMarkerRegex = /<!--AMAAN_SSR_ROOT_START-->[\s\S]*?<!--AMAAN_SSR_ROOT_END-->/i;
  if (rootMarkerRegex.test(html)) {
    return html.replace(rootMarkerRegex, `<!--AMAAN_SSR_ROOT_START-->${rootElementHtml}<!--AMAAN_SSR_ROOT_END-->`);
  }
  return html.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, rootElementHtml);
}

function buildAdminWorkspaceLoadingHtml(): string {
  const navBarWidths = ["6rem", "7rem", "5rem", "8rem", "6rem", "4rem", "5rem", "7rem", "8rem", "7rem", "7rem", "8rem"];
  const navRows = navBarWidths
    .map((width, index) => {
      const isFirst = index === 0;
      return `<div style="display:flex;align-items:center;gap:0.625rem;padding:0.625rem 0.75rem;min-height:42px;border-radius:0.25rem;${
        isFirst ? "background:#1E3A5F;" : ""
      }">
        <span style="width:1rem;height:1rem;border-radius:2px;flex-shrink:0;background:${
          isFirst ? "rgba(255,255,255,0.35)" : "#EAE5DC"
        };"></span>
        <span style="height:0.75rem;width:${width};border-radius:0.25rem;background:${
          isFirst ? "rgba(255,255,255,0.85)" : "#EFECE6"
        };"></span>
      </div>`;
    })
    .join("");

  const statCards = Array.from({ length: 8 })
    .map(
      () => `<div style="background:#FFFFFF;border:1px solid #E5E0D8;border-radius:0.25rem;padding:0.875rem 1rem;min-height:92px;box-sizing:border-box;">
        <div style="height:0.75rem;width:5.5rem;border-radius:0.25rem;background:#EFECE6;margin-bottom:0.75rem;"></div>
        <div style="height:1.75rem;width:3.5rem;border-radius:0.25rem;background:#E7E2D8;"></div>
      </div>`
    )
    .join("");

  return `<div id="root"><div data-amaan-admin-shell="true" style="min-height:100vh;background:#FAF8F5;color:#141413;display:flex;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-sizing:border-box;">
    <style>
      body { margin: 0; background-color: #FAF8F5; color: #141413; }
      [data-amaan-admin-shell="true"] * { box-sizing: border-box; }
      .amaan-ssr-admin-aside { display: none; width: 16rem; flex-shrink: 0; background: #FFFFFF; border-right: 1px solid #E5E0D8; flex-direction: column; }
      .amaan-ssr-admin-menu { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; border-radius: 0.25rem; background: #FAF8F5; border: 1px solid #E5E0D8; flex-shrink: 0; }
      .amaan-ssr-admin-crumb { display: none; }
      .amaan-ssr-admin-header { padding: 0.625rem 0.75rem; }
      .amaan-ssr-admin-pad { padding: 0.875rem; }
      .amaan-ssr-admin-banner { display: flex; flex-direction: column; gap: 1rem; }
      .amaan-ssr-admin-cta { width: 100%; height: 44px; }
      .amaan-ssr-admin-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
      .amaan-ssr-admin-panels { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
      @media (min-width: 640px) {
        .amaan-ssr-admin-crumb { display: inline; }
        .amaan-ssr-admin-header { padding: 0.875rem 1.5rem; }
        .amaan-ssr-admin-pad { padding: 1.5rem; }
        .amaan-ssr-admin-banner { flex-direction: row; align-items: center; justify-content: space-between; }
        .amaan-ssr-admin-cta { width: 11rem; }
        .amaan-ssr-admin-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; }
        .amaan-ssr-admin-panels { gap: 1.5rem; }
      }
      @media (min-width: 1024px) {
        .amaan-ssr-admin-aside { display: flex; }
        .amaan-ssr-admin-menu { display: none; }
        .amaan-ssr-admin-pad { padding: 2rem; }
        .amaan-ssr-admin-panels { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
    </style>
    <aside class="amaan-ssr-admin-aside">
      <div style="padding:1.25rem 1rem;border-bottom:1px solid #E5E0D8;display:flex;align-items:center;justify-content:space-between;">
        <div style="min-width:0;">
          <img src="/images/amaanestate-logo.png" alt="AmaanEstate" width="150" height="48" style="display:block;height:2.75rem;width:auto;max-width:150px;object-fit:contain;" />
          <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#8C4A27;font-weight:600;margin:0.25rem 0 0;">Editorial CMS</p>
        </div>
      </div>
      <div style="padding:0.625rem;display:flex;flex-direction:column;gap:0.25rem;flex:1;">${navRows}</div>
      <div style="padding:0.75rem;border-top:1px solid #E5E0D8;">
        <div style="height:2.25rem;border-radius:0.25rem;background:#EFECE6;"></div>
      </div>
    </aside>
    <div style="flex:1;display:flex;flex-direction:column;min-width:0;">
      <header class="amaan-ssr-admin-header" style="background:#FFFFFF;border-bottom:1px solid #E5E0D8;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;position:sticky;top:0;z-index:30;">
        <div style="display:flex;align-items:center;gap:0.625rem;min-width:0;">
          <span class="amaan-ssr-admin-menu" aria-hidden="true">
            <span style="width:1rem;height:0.625rem;border-top:2px solid rgba(92,90,85,0.45);border-bottom:2px solid rgba(92,90,85,0.45);display:block;"></span>
          </span>
          <div style="font-size:0.8125rem;color:#5C5A55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            <span class="amaan-ssr-admin-crumb">AMAAN ESTATE CMS / </span>
            <strong style="color:#141413;font-weight:600;">Overview</strong>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.625rem;flex-shrink:0;">
          <span style="font-size:0.75rem;font-weight:500;color:#5C5A55;white-space:nowrap;">Loading Editorial CMS…</span>
          <span style="width:1.75rem;height:1.75rem;border-radius:9999px;background:#EBE6DF;display:inline-block;"></span>
        </div>
      </header>
      <main class="amaan-ssr-admin-pad" style="max-width:1400px;width:100%;margin:0 auto;display:flex;flex-direction:column;gap:1.5rem;">
        <div class="amaan-ssr-admin-banner" style="background:#FFFFFF;border:1px solid #E5E0D8;border-radius:0.25rem;padding:1.25rem 1.5rem;">
          <div>
            <p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;font-weight:600;color:#8C4A27;margin:0 0 0.35rem;">Editorial Operations</p>
            <h1 style="font-family:'Playfair Display',Georgia,serif;font-size:1.375rem;font-weight:600;color:#141413;margin:0 0 0.25rem;">AMAAN ESTATE Publishing Overview</h1>
            <p style="font-size:0.875rem;color:#5C5A55;margin:0;">Preparing editorial workspace and verifying permissions…</p>
          </div>
          <div class="amaan-ssr-admin-cta" style="border-radius:0.25rem;background:rgba(30,58,95,0.14);flex-shrink:0;"></div>
        </div>
        <div class="amaan-ssr-admin-stats">${statCards}</div>
        <div class="amaan-ssr-admin-panels">
          <div style="background:#FFFFFF;border:1px solid #E5E0D8;border-radius:0.25rem;height:16rem;"></div>
          <div style="background:#FFFFFF;border:1px solid #E5E0D8;border-radius:0.25rem;height:16rem;"></div>
        </div>
      </main>
    </div>
  </div></div>`;
}

function buildAuthUtilityLoadingHtml(heading: string, subtitle: string): string {
  return `<div id="root"><div data-amaan-auth-shell="true" style="min-height:100vh;display:flex;flex-direction:column;background:#FAF8F5;color:#141413;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <style>
      body { margin: 0; background-color: #FAF8F5; color: #141413; }
      [data-amaan-auth-shell="true"] * { box-sizing: border-box; }
    </style>
    <header style="background:#FAF8F5;border-bottom:1px solid #E5E0D8;height:4.25rem;display:flex;align-items:center;padding:0 1.5rem;">
      <div style="max-width:80rem;width:100%;margin:0 auto;display:flex;align-items:center;justify-content:space-between;">
        <img src="/images/amaanestate-logo.png" alt="AmaanEstate" width="150" height="48" style="display:block;height:2.75rem;width:auto;max-width:150px;object-fit:contain;" />
      </div>
    </header>
    <main style="flex:1;display:flex;align-items:center;justify-content:center;padding:2rem 1rem;">
      <div style="width:100%;max-width:28rem;background:#FFFFFF;border:1px solid #E5E0D8;border-radius:0.25rem;padding:2rem;">
        <div style="border-bottom:1px solid #E5E0D8;padding-bottom:1.25rem;margin-bottom:1.25rem;">
          <img src="/images/amaanestate-logo.png" alt="AmaanEstate" width="160" height="52" style="display:block;height:3.25rem;width:auto;max-width:160px;object-fit:contain;margin-bottom:0.75rem;" />
          <h1 style="font-family:'Playfair Display',Georgia,serif;font-size:1.375rem;font-weight:600;color:#141413;margin:0 0 0.35rem;">${escapeHtml(heading)}</h1>
          <p style="font-size:0.875rem;color:#5C5A55;margin:0;line-height:1.5;">${escapeHtml(subtitle)}</p>
        </div>
        <div style="display:flex;flex-direction:column;gap:0.75rem;">
          <div style="height:2.5rem;border-radius:0.25rem;background:#F5F2EC;"></div>
          <div style="height:2.5rem;border-radius:0.25rem;background:#F5F2EC;"></div>
          <div style="height:2.5rem;border-radius:0.25rem;background:rgba(30,58,95,0.14);margin-top:0.25rem;"></div>
        </div>
      </div>
    </main>
  </div></div>`;
}

function stripSeoHeadTags(templateHtml: string): string {
  return stripJsonLdScripts(templateHtml)
    .replace(/<title>[\s\S]*?<\/title>/gi, "")
    .replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, "")
    .replace(/<meta\s+[^>]*name=["']robots["'][^>]*>/gi, "")
    .replace(/<meta\s+[^>]*name=["']keywords["'][^>]*>/gi, "")
    .replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>/gi, "")
    .replace(/<link\s+[^>]*data-amaan-hero-preload=["']true["'][^>]*>/gi, "")
    .replace(/<link\s+[^>]*data-amaan-hreflang=["']true["'][^>]*>/gi, "")
    .replace(/<meta\s+[^>]*property=["']og:[^"']*["'][^>]*>/gi, "")
    .replace(/<meta\s+[^>]*property=["']article:[^"']*["'][^>]*>/gi, "")
    .replace(/<meta\s+[^>]*name=["']twitter:[^"']*["'][^>]*>/gi, "");
}

async function injectArticleOgMetadata(
  templateHtml: string,
  article: any,
  reqHost?: string
): Promise<string> {
  const baseUrl = getCanonicalBaseUrl(reqHost);

  const selfCanonicalUrl = `${baseUrl}/articles/${encodeURIComponent(article.slug)}`;
  const customCanonical =
    typeof article.canonical_url === "string" && /^https?:\/\//i.test(article.canonical_url.trim())
      ? article.canonical_url.trim()
      : null;
  const canonicalUrl = customCanonical || selfCanonicalUrl;
  const robotsContent =
    typeof article.robots_directive === "string" && article.robots_directive.trim()
      ? article.robots_directive.trim()
      : "index, follow";
  const isNoIndex = robotsContent.toLowerCase().includes("noindex");

  const articleLang = normalizeLanguageTag(
    detectContentLanguage({
      title: article.title,
      excerpt: article.excerpt,
      content: article.content,
      alternateLanguage: article.alternate_language,
    }),
    "und"
  );

  const rawTitle = article.seo_title || article.title;
  const pageTitle = formatSeoTitle(rawTitle);
  const cleanDescription = truncateAtWordBoundary(
    article.seo_description || article.excerpt,
    158,
    DEFAULT_SEO_DESCRIPTION
  );

  const rawImage = article.og_image || article.featured_image;
  const absoluteImageUrl = resolveAbsoluteImageUrl(rawImage, baseUrl);
  const imageAlt = article.featured_image_alt || article.title;
  const publishedTime = article.published_at || article.created_at || new Date().toISOString();
  const modifiedTime = article.updated_at || publishedTime;

  let hreflangTags = "";
  if (
    typeof article.alternate_language === "string" &&
    article.alternate_language.trim() &&
    typeof article.alternate_article_slug === "string" &&
    article.alternate_article_slug.trim()
  ) {
    const altArticle = await fetchArticleForOg(article.alternate_article_slug.trim());
    if (altArticle) {
      const altLang = normalizeLanguageTag(article.alternate_language);
      const selfLang = articleLang;
      const altHref = `${baseUrl}/articles/${encodeURIComponent(altArticle.slug)}`;
      const xDefaultHref = selfLang === "en" ? selfCanonicalUrl : altHref;
      hreflangTags = `
    <link rel="alternate" hreflang="${escapeHtml(selfLang)}" href="${escapeHtml(selfCanonicalUrl)}" data-amaan-hreflang="true" />
    <link rel="alternate" hreflang="${escapeHtml(altLang)}" href="${escapeHtml(altHref)}" data-amaan-hreflang="true" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(xDefaultHref)}" data-amaan-hreflang="true" />`;
    }
  }

  const tagNames: string[] = Array.isArray(article.keywords) && article.keywords.length > 0
    ? article.keywords
    : Array.isArray(article.article_tags)
    ? article.article_tags
        .map((row: any) => row?.tags?.name)
        .filter((name: unknown): name is string => typeof name === "string" && Boolean(name))
    : [];

  const schemaType =
    article.schema_type || (article.category?.slug === "news" ? "NewsArticle" : "Article");
  const wordCount = countArticleBodyWords(article.content || "");
  const jsonLdScripts = isNoIndex
    ? ""
    : renderJsonLdScripts([
        {
          "@context": "https://schema.org",
          "@type": schemaType,
          headline: article.seo_title || article.title,
          description: cleanDescription,
          inLanguage: articleLang,
          datePublished: publishedTime,
          dateModified: modifiedTime,
          articleSection: article.category?.name || "Editorial",
          wordCount,
          image: [absoluteImageUrl],
          ...(tagNames.length > 0 ? { keywords: tagNames.join(", ") } : {}),
          author:
            article.author?.name && !isEditorialDeskAuthor(article.author)
              ? { "@type": "Person", name: article.author.name }
              : {
                  "@type": "Organization",
                  "@id": `${baseUrl}/#organization`,
                  name: article.author?.name || "AmaanEstate",
                  url: `${baseUrl}/`,
                },
          publisher: {
            "@type": "Organization",
            "@id": `${baseUrl}/#organization`,
            name: "AmaanEstate",
            alternateName: "Amaan Estate",
            url: `${baseUrl}/`,
            logo: {
              "@type": "ImageObject",
              url: `${baseUrl}/images/amaanestate-logo.png`,
              width: 1672,
              height: 941,
            },
          },
          mainEntityOfPage: selfCanonicalUrl,
        },
        buildBreadcrumbStructuredData([
          { name: "Home", item: `${baseUrl}/` },
          ...(article.category?.slug
            ? [
                {
                  name: article.category.name || article.category.slug,
                  item: `${baseUrl}/${encodeURIComponent(article.category.slug)}`,
                },
              ]
            : []),
          { name: article.title, item: selfCanonicalUrl },
        ]),
      ]);

  const metadataHtml = `
    <title>${escapeHtml(pageTitle)}</title>
    <meta name="description" content="${escapeHtml(cleanDescription)}" />
    <meta name="robots" content="${escapeHtml(robotsContent)}" />
    ${!isNoIndex ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : ""}${hreflangTags}

    <!-- Open Graph / Facebook / WhatsApp / LinkedIn -->
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="AmaanEstate" />
    <meta property="og:locale" content="${escapeHtml(ogLocaleForLang(articleLang))}" />
    ${!isNoIndex ? `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />` : ""}
    <meta property="og:title" content="${escapeHtml(pageTitle)}" />
    <meta property="og:description" content="${escapeHtml(cleanDescription)}" />
    <meta property="og:image" content="${escapeHtml(absoluteImageUrl)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(imageAlt)}" />
    <meta property="article:published_time" content="${escapeHtml(publishedTime)}" />
    <meta property="article:modified_time" content="${escapeHtml(modifiedTime)}" />

    <!-- Twitter / X -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@amaanestate" />
    <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(cleanDescription)}" />
    <meta name="twitter:image" content="${escapeHtml(absoluteImageUrl)}" />
    <meta name="twitter:image:alt" content="${escapeHtml(imageAlt)}" />
${jsonLdScripts}
  `;

  const ssrArticleBody = sanitizeArticleBodyForSsr(article.content);
  const ssrMainHtml = `<article>
    ${article.category?.slug ? `<p><a href="/${escapeHtml(article.category.slug)}">${escapeHtml(article.category.name || article.category.slug)}</a></p>` : ""}
    <h1>${escapeHtml(article.title)}</h1>
    ${article.excerpt ? `<p>${escapeHtml(article.excerpt)}</p>` : ""}
    <p>By ${escapeHtml(article.author?.name || "AMAAN ESTATE Editorial Desk")}</p>
    <div>${ssrArticleBody}</div>
  </article>`;

  const adSenseSettings = await fetchSiteSettingsForSsr();
  let html = setHtmlDocumentLang(stripSeoHeadTags(templateHtml), articleLang);
  html = html.replace("</head>", `${metadataHtml}\n  </head>`);
  html = injectAdSenseScriptTag(html, {
    pathname: `/articles/${encodeURIComponent(article.slug)}`,
    lang: articleLang,
    noIndex: isNoIndex,
    isNotFound: false,
    adsenseEnabled: adSenseSettings.enabled,
    clientId: adSenseSettings.clientId,
  });
  return injectSsrRootShell(html, { mainHtml: ssrMainHtml });
}

function injectNotFoundMetadata(
  templateHtml: string,
  options?: { title?: string; description?: string; heading?: string }
): string {
  const title = options?.title || "Page Not Found (404) | AmaanEstate";
  const description = truncateAtWordBoundary(
    options?.description || "The requested page or article could not be found on AmaanEstate.",
    158
  );
  const heading = options?.heading || "Page Not Found";
  const metadataHtml = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="noindex, nofollow" />
  `;
  let cleanHtml = setHtmlDocumentLang(stripSeoHeadTags(templateHtml), "en").replace(
    "</head>",
    `${metadataHtml}\n  </head>`
  );
  cleanHtml = injectAdSenseScriptTag(cleanHtml, {
    pathname: "/404",
    lang: "en",
    noIndex: true,
    isNotFound: true,
    adsenseEnabled: false,
  });
  return injectSsrRootShell(cleanHtml, {
    mainHtml: `<section><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(description)}</p><p><a href="/">Return to Homepage</a> · <a href="/global-markets">Explore Global Markets</a></p></section>`,
  });
}

async function injectSpaRouteMetadata(
  templateHtml: string,
  options: {
    pathname?: string;
    canonicalUrl?: string;
    noIndex?: boolean;
    robotsDirective?: string;
    title?: string;
    description?: string;
    ogType?: string;
    image?: string;
    imageAlt?: string;
    imageWidth?: number;
    imageHeight?: number;
    includeSocialMeta?: boolean;
    lang?: string;
    structuredData?: Array<Record<string, any>>;
    ssrMainHtml?: string;
    ssrRootHtml?: string;
    ssrHomeDynamicHtml?: string;
    baseUrl?: string;
    preloadHeroImage?: boolean;
  }
): Promise<string> {
  const docLang = normalizeLanguageTag(options.lang || "en", "en");
  let html = setHtmlDocumentLang(stripJsonLdScripts(templateHtml), docLang);

  const formattedTitle = formatSeoTitle(options.title, DEFAULT_SEO_TITLE);
  const cleanDescription = truncateAtWordBoundary(
    options.description,
    158,
    DEFAULT_SEO_DESCRIPTION
  );

  html = html.replace(/<title>[\s\S]*?<\/title>/gi, `<title>${escapeHtml(formattedTitle)}</title>`);
  html = html.replace(
    /<meta\s+[^>]*name=["']description["'][^>]*>/gi,
    `<meta name="description" content="${escapeHtml(cleanDescription)}" />`
  );

  html = html
    .replace(/<meta\s+[^>]*name=["']robots["'][^>]*>/gi, "")
    .replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>/gi, "")
    .replace(/<link\s+[^>]*data-amaan-hero-preload=["']true["'][^>]*>/gi, "")
    .replace(/<meta\s+[^>]*property=["']og:url["'][^>]*>/gi, "");

  if (options.includeSocialMeta) {
    html = html
      .replace(/<meta\s+[^>]*property=["']og:(?:type|locale|title|description|image(?::width|:height|:alt)?)["'][^>]*>/gi, "")
      .replace(/<meta\s+[^>]*name=["']twitter:(?:card|site|title|description|image(?::alt)?)["'][^>]*>/gi, "");
  }

  const robotsContent =
    options.robotsDirective || (options.noIndex ? "noindex, nofollow" : "index, follow");
  const isNoIndex = options.noIndex || robotsContent.toLowerCase().includes("noindex");

  const tags: string[] = [
    `<meta name="robots" content="${escapeHtml(robotsContent)}" />`,
  ];
  if (options.preloadHeroImage) {
    tags.push(
      `<link rel="preload" as="image" type="image/avif" media="(max-width: 639px)" data-amaan-hero-preload="true" imagesrcset="/images/hero/hero-pavilion-400.avif 400w, /images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-768.avif 768w" imagesizes="calc(100vw - 2rem)" fetchpriority="high" />`,
      `<link rel="preload" as="image" type="image/avif" media="(min-width: 640px) and (max-width: 1023px)" data-amaan-hero-preload="true" imagesrcset="/images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-960.avif 960w" imagesizes="calc(100vw - 3rem)" fetchpriority="high" />`,
      `<link rel="preload" as="image" type="image/avif" media="(min-width: 1024px)" data-amaan-hero-preload="true" imagesrcset="/images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-960.avif 960w, /images/hero/hero-pavilion-1200.avif 1200w" imagesizes="600px" fetchpriority="high" />`
    );
  }
  if (options.canonicalUrl && !isNoIndex) {
    tags.push(`<link rel="canonical" href="${escapeHtml(options.canonicalUrl)}" />`);
    tags.push(`<meta property="og:url" content="${escapeHtml(options.canonicalUrl)}" />`);
  }

  if (options.includeSocialMeta) {
    const socialOrigin = options.baseUrl || SITE_URL;
    const socialImage = resolveAbsoluteImageUrl(options.image || DEFAULT_OG_IMAGE_PATH, socialOrigin);
    const socialImageAlt =
      options.imageAlt || "AmaanEstate — Global Real Estate Media, Research & Market Intelligence";

    tags.push(`<meta property="og:type" content="${escapeHtml(options.ogType || "website")}" />`);
    tags.push(`<meta property="og:locale" content="${escapeHtml(ogLocaleForLang(docLang))}" />`);
    tags.push(`<meta property="og:title" content="${escapeHtml(formattedTitle)}" />`);
    tags.push(`<meta property="og:description" content="${escapeHtml(cleanDescription)}" />`);
    tags.push(`<meta property="og:image" content="${escapeHtml(socialImage)}" />`);
    if (options.imageWidth && options.imageHeight) {
      tags.push(`<meta property="og:image:width" content="${options.imageWidth}" />`);
      tags.push(`<meta property="og:image:height" content="${options.imageHeight}" />`);
    }
    tags.push(`<meta property="og:image:alt" content="${escapeHtml(socialImageAlt)}" />`);
    tags.push(`<meta name="twitter:card" content="summary_large_image" />`);
    tags.push(`<meta name="twitter:site" content="@amaanestate" />`);
    tags.push(`<meta name="twitter:title" content="${escapeHtml(formattedTitle)}" />`);
    tags.push(`<meta name="twitter:description" content="${escapeHtml(cleanDescription)}" />`);
    tags.push(`<meta name="twitter:image" content="${escapeHtml(socialImage)}" />`);
    tags.push(`<meta name="twitter:image:alt" content="${escapeHtml(socialImageAlt)}" />`);
  }

  if (!isNoIndex && options.structuredData && options.structuredData.length > 0) {
    tags.push(renderJsonLdScripts(options.structuredData));
  }

  html = html.replace("</head>", `    ${tags.join("\n    ")}\n  </head>`);
  const adSenseSettings = await fetchSiteSettingsForSsr();
  html = injectAdSenseScriptTag(html, {
    pathname: options.pathname || "/",
    lang: docLang,
    noIndex: isNoIndex,
    isNotFound: false,
    adsenseEnabled: adSenseSettings.enabled,
    clientId: adSenseSettings.clientId,
  });

  if (options.ssrRootHtml) {
    html = replaceSsrRootBlock(html, options.ssrRootHtml);
  } else if (
    options.ssrHomeDynamicHtml !== undefined &&
    hasHomeStaticShellMarkers(html)
  ) {
    html = applyHomeStaticShellContent(html, options.ssrHomeDynamicHtml);
  } else if (options.ssrMainHtml) {
    html = injectSsrRootShell(html, { mainHtml: options.ssrMainHtml });
  }
  return html;
}

async function sendHtmlPage(
  req: express.Request,
  res: express.Response,
  statusCode: number,
  html: string
) {
  const rawCountry =
    (req.headers["x-vercel-ip-country"] as string | undefined) ||
    (req.headers["cf-ipcountry"] as string | undefined) ||
    "";
  const cleanCountry = rawCountry.trim().toUpperCase();
  let finalHtml = html.replace(
    /<meta\s+[^>]*name=["']amaan-consent-region["'][^>]*>\s*/gi,
    ""
  );
  if (/^[A-Z]{2}$/.test(cleanCountry) && cleanCountry !== "XX") {
    const regionValue = isRestrictedConsentCountryCode(cleanCountry)
      ? "eea-restricted"
      : "standard";
    finalHtml = finalHtml.replace(
      /<head([^>]*)>/i,
      `<head$1>\n    <meta name="amaan-consent-region" content="${regionValue}" />`
    );
  }
  if (devViteServer) {
    try {
      finalHtml = await devViteServer.transformIndexHtml(req.originalUrl, finalHtml);
    } catch (err) {
      console.error("[Vite] transformIndexHtml error:", err);
    }
  }
  if (!res.getHeader("Cache-Control")) {
    setNoCacheSeoHeaders(res);
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(statusCode).send(finalHtml);
}

// Health Check (plus safe local-only boolean readiness verification when ?verify_seo=1)
app.get("/api/health", async (req, res) => {
  const supabaseConfig = getSupabaseConfig();
  const basePayload = {
    status: "healthy",
    app: "AmaanEstate — Global Real Estate Media, Research & Market Intelligence",
    supabaseConfigured: Boolean(supabaseConfig),
    timestamp: new Date().toISOString(),
  };

  const isLoopback =
    req.hostname === "127.0.0.1" ||
    req.hostname === "localhost" ||
    req.ip === "127.0.0.1" ||
    req.ip === "::1" ||
    req.ip === "::ffff:127.0.0.1";

  if (req.query.verify_seo === "1" && isLoopback) {
    const envFlags = {
      GOOGLE_OAUTH_CLIENT_ID: Boolean((process.env.GOOGLE_OAUTH_CLIENT_ID || "").trim()),
      GOOGLE_OAUTH_CLIENT_SECRET: Boolean((process.env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim()),
      SUPABASE_SERVICE_ROLE_KEY: Boolean((process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim()),
      GEMINI_API_KEY: Boolean((process.env.GEMINI_API_KEY || "").trim()),
      APP_URL: Boolean((process.env.APP_URL || "").trim()),
      CANONICAL_SITE_URL: Boolean((process.env.CANONICAL_SITE_URL || "").trim()),
      VITE_SUPABASE_URL: Boolean((process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").trim()),
      VITE_SUPABASE_ANON_KEY: Boolean((process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "").trim()),
      configuredCallbackUrl: `${(
        process.env.APP_URL ||
        process.env.CANONICAL_SITE_URL ||
        "https://www.amaanestate.com"
      )
        .trim()
        .replace(/\/+$/, "")}/api/seo/gsc/callback`,
    };

    const schemaCheck: Record<string, boolean | string> = {};
    if (supabaseConfig) {
      const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() || supabaseConfig.anonKey;
      const headers = { apikey: supabaseConfig.anonKey, Authorization: `Bearer ${key}` };
      const checkEndpoint = async (label: string, pathQuery: string) => {
        try {
          const r = await fetch(`${supabaseConfig.url}/rest/v1/${pathQuery}`, { headers });
          if (r.ok) {
            schemaCheck[label] = true;
          } else {
            const txt = await r.text().catch(() => "");
            schemaCheck[label] = txt.includes("42P01") || txt.includes("42703") || txt.includes("PGRST205") || txt.includes("PGRST204")
              ? false
              : `http_${r.status}`;
          }
        } catch {
          schemaCheck[label] = "network_error";
        }
      };

      await Promise.all([
        checkEndpoint(
          "articles_seo_columns",
          "articles?select=id,featured_image_alt,focus_keyword,supporting_keywords,search_intent,target_country,target_audience,canonical_url,robots_directive,schema_type,alternate_language,alternate_article_slug,seo_score,seo_analysis_json,last_seo_analyzed_at&limit=0"
        ),
        checkEndpoint("seo_redirects", "seo_redirects?select=id&limit=0"),
        checkEndpoint("seo_audit_runs", "seo_audit_runs?select=id&limit=0"),
        checkEndpoint("gsc_connections", "gsc_connections?select=id&limit=0"),
        checkEndpoint("gsc_analytics_cache", "gsc_analytics_cache?select=id&limit=0"),
        checkEndpoint("contact_messages", "contact_messages?select=id,name,email,subject,message,status,admin_notes&limit=0"),
        checkEndpoint("advertising_inquiries", "advertising_inquiries?select=id&limit=0"),
      ]);
    }

    return res.json({
      ...basePayload,
      envFlags,
      schemaCheck,
    });
  }

  return res.json(basePayload);
});

// Register Rank Math-level SEO, AI Optimization, Redirect Manager, Audit & Google Search Console Routes
registerSeoRoutes(app);

// Register Global Real Estate Market Intelligence API Routes
registerGlobalMarketsRoutes(app);

// Register Social Media Studio Routes (OAuth, Gemini Copy Generation, Publishing, Calendar & Analytics)
registerSocialStudioRoutes(app);

// Register Commercial Advertising Inquiry Routes
registerAdvertisingRoutes(app);

function setNoCacheSeoHeaders(res: express.Response) {
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=0, must-revalidate");
  res.setHeader("Vercel-CDN-Cache-Control", "max-age=0, must-revalidate");
}

// Robots.txt (both root and /api)
function buildRobotsTxt(baseUrl = SITE_URL): string {
  return [
    "User-agent: Mediapartners-Google",
    "Allow: /",
    "",
    "User-agent: Google-Display-Ads-Bot",
    "Allow: /",
    "",
    "User-agent: Googlebot",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /admin/",
    "Disallow: /account",
    "Disallow: /auth",
    "Disallow: /login",
    "Disallow: /register",
    "Disallow: /search",
    "",
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /admin/",
    "Disallow: /account",
    "Disallow: /auth",
    "Disallow: /login",
    "Disallow: /register",
    "Disallow: /search",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ].join("\n");
}

app.get(["/robots.txt", "/api/robots.txt"], (req, res) => {
  setNoCacheSeoHeaders(res);
  const baseUrl = getCanonicalBaseUrl(req.headers.host);
  res.type("text/plain; charset=utf-8").status(200).send(buildRobotsTxt(baseUrl));
});

app.get("/ads.txt", (req, res) => {
  res
    .type("text/plain; charset=utf-8")
    .status(200)
    .send("google.com, pub-7965451372324178, DIRECT, f08c47fec0942fa0\n");
});

const IMG_ALLOWED_WIDTHS = new Set([320, 480, 640, 800, 960, 1200]);
const IMG_CACHE_MAX_ENTRIES = 128;
const IMG_OPTIMIZER_CACHE = new Map<string, { buffer: Buffer; contentType: string; expiresAt: number }>();

app.get("/api/img", async (req, res) => {
  const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  const requestedWidth = Number(req.query.w || 640);
  const requestedQuality = Number(req.query.q || 76);
  const requestedFmt = typeof req.query.fmt === "string" ? req.query.fmt.toLowerCase() : "";

  if (!rawUrl || rawUrl.length > 2048 || !IMG_ALLOWED_WIDTHS.has(requestedWidth)) {
    return res.status(400).type("text/plain").send("Invalid image parameters");
  }

  const quality = Number.isFinite(requestedQuality)
    ? Math.max(60, Math.min(85, Math.round(requestedQuality)))
    : 76;

  const acceptHeader = String(req.headers.accept || "");
  const format: "avif" | "webp" | "jpeg" =
    requestedFmt === "avif" || requestedFmt === "webp" || requestedFmt === "jpeg"
      ? requestedFmt
      : /image\/avif/i.test(acceptHeader)
      ? "avif"
      : /image\/webp/i.test(acceptHeader)
      ? "webp"
      : "jpeg";

  const cacheKey = `${rawUrl}|${requestedWidth}|${quality}|${format}`;
  const now = Date.now();
  const cached = IMG_OPTIMIZER_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    res.setHeader("Content-Type", cached.contentType);
    res.setHeader("Cache-Control", "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400");
    res.setHeader("Vary", "Accept");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(cached.buffer);
  }

  try {
    let currentUrl = await assertPublicHttpsImageUrl(rawUrl);
    let upstreamResponse: Response | null = null;

    for (let redirectCount = 0; redirectCount <= 2; redirectCount++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        upstreamResponse = await fetch(currentUrl.toString(), {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            Accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
            "User-Agent": "AmaanEstate-ImageOptimizer/1.0",
          },
        });
      } finally {
        clearTimeout(timeout);
      }

      if (upstreamResponse.status >= 300 && upstreamResponse.status < 400) {
        const loc = upstreamResponse.headers.get("location");
        if (!loc || redirectCount === 2) {
          return res.status(502).type("text/plain").send("Upstream redirect limit");
        }
        currentUrl = await assertPublicHttpsImageUrl(new URL(loc, currentUrl).toString());
        continue;
      }
      break;
    }

    if (!upstreamResponse || !upstreamResponse.ok) {
      return res.status(502).type("text/plain").send("Unable to fetch upstream image");
    }

    const upstreamType = (upstreamResponse.headers.get("content-type") || "").toLowerCase();
    if (!upstreamType.startsWith("image/") || upstreamType.includes("svg")) {
      return res.status(415).type("text/plain").send("Unsupported upstream image format");
    }

    const contentLengthHeader = Number(upstreamResponse.headers.get("content-length") || 0);
    if (contentLengthHeader > 12 * 1024 * 1024) {
      return res.status(413).type("text/plain").send("Image exceeds limit");
    }

    const arrayBuf = await upstreamResponse.arrayBuffer();
    if (arrayBuf.byteLength > 12 * 1024 * 1024) {
      return res.status(413).type("text/plain").send("Image exceeds limit");
    }

    let pipeline = sharp(Buffer.from(arrayBuf), { failOn: "none" })
      .rotate()
      .resize({ width: requestedWidth, withoutEnlargement: true });

    let outBuffer: Buffer;
    let outContentType: string;
    if (format === "avif") {
      const avifQuality = Math.max(50, Math.min(72, quality - 14));
      outBuffer = await pipeline.avif({ quality: avifQuality, effort: 3 }).toBuffer();
      outContentType = "image/avif";
    } else if (format === "webp") {
      outBuffer = await pipeline.webp({ quality }).toBuffer();
      outContentType = "image/webp";
    } else {
      outBuffer = await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
      outContentType = "image/jpeg";
    }

    if (IMG_OPTIMIZER_CACHE.size >= IMG_CACHE_MAX_ENTRIES) {
      const oldestKey = IMG_OPTIMIZER_CACHE.keys().next().value;
      if (oldestKey) IMG_OPTIMIZER_CACHE.delete(oldestKey);
    }
    IMG_OPTIMIZER_CACHE.set(cacheKey, {
      buffer: outBuffer,
      contentType: outContentType,
      expiresAt: now + 30 * 60 * 1000,
    });

    res.setHeader("Content-Type", outContentType);
    res.setHeader("Cache-Control", "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400");
    res.setHeader("Vary", "Accept");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(outBuffer);
  } catch (err) {
    console.warn("[ImageOptimizer] Failed optimizing image:", err instanceof Error ? err.message : err);
    return res.status(400).type("text/plain").send("Image optimization error");
  }
});

interface SitemapCategoryRow {
  id: string;
  slug: string;
  updated_at?: string | null;
  created_at?: string | null;
}

interface SitemapArticleRow {
  slug: string;
  status?: string | null;
  category_id?: string | null;
  robots_directive?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface SitemapUrlEntry {
  loc: string;
  lastmod: string | null;
}

async function fetchCategoriesFromSupabase(config: { url: string; anonKey: string }): Promise<SitemapCategoryRow[]> {
  const pageSize = 1000;
  let offset = 0;
  const allRows: SitemapCategoryRow[] = [];

  while (true) {
    const endpoint = `${config.url}/rest/v1/categories?select=id,slug,updated_at,created_at&order=display_order.asc,id.asc&limit=${pageSize}&offset=${offset}`;
    const response = await fetch(endpoint, {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Supabase categories query failed (${response.status})`);
    }

    const rows = (await response.json()) as SitemapCategoryRow[];
    if (!Array.isArray(rows) || rows.length === 0) break;

    for (const row of rows) {
      if (isValidPublicSlug(row.slug)) {
        allRows.push(row);
      }
    }

    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return allRows;
}

async function fetchEligibleArticlesFromSupabase(config: { url: string; anonKey: string }): Promise<SitemapArticleRow[]> {
  const pageSize = 1000;
  let offset = 0;
  const nowMs = Date.now();
  const nowIso = encodeURIComponent(new Date(nowMs).toISOString());
  const allRows: SitemapArticleRow[] = [];
  let includeRobotsDirective = true;

  while (true) {
    const selectCols = includeRobotsDirective
      ? "slug,status,category_id,robots_directive,published_at,updated_at,created_at"
      : "slug,status,category_id,published_at,updated_at,created_at";
    const endpoint = `${config.url}/rest/v1/articles?select=${selectCols}&status=eq.published&or=(published_at.is.null,published_at.lte.${nowIso})&order=published_at.desc.nullslast,id.asc&limit=${pageSize}&offset=${offset}`;
    const response = await fetch(endpoint, {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
      },
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      if (includeRobotsDirective && (bodyText.includes("42703") || bodyText.includes("robots_directive"))) {
        includeRobotsDirective = false;
        continue;
      }
      throw new Error(`Supabase articles query failed (${response.status})`);
    }

    const rows = (await response.json()) as SitemapArticleRow[];
    if (!Array.isArray(rows) || rows.length === 0) break;

    for (const row of rows) {
      if (row.status !== "published") continue;
      if (!isValidPublicSlug(row.slug)) continue;
      if ((row.robots_directive || "").toLowerCase().startsWith("noindex")) continue;
      if (row.published_at) {
        const pubMs = Date.parse(row.published_at);
        if (!Number.isNaN(pubMs) && pubMs > nowMs) continue;
      }
      allRows.push(row);
    }

    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return allRows;
}

export async function collectSitemapEntries(baseUrl = SITE_URL): Promise<SitemapUrlEntry[]> {
  const supabaseConfig = getSupabaseConfig();
  let categories: SitemapCategoryRow[] = [];
  let articles: SitemapArticleRow[] = [];
  let globalMarkets: Awaited<ReturnType<typeof fetchEligibleGlobalMarketsForSitemap>> = [];
  let marketComparisons: Awaited<ReturnType<typeof fetchEligibleComparisonsForSitemap>> = [];

  if (supabaseConfig) {
    [categories, articles, globalMarkets, marketComparisons] = await Promise.all([
      fetchCategoriesFromSupabase(supabaseConfig),
      fetchEligibleArticlesFromSupabase(supabaseConfig),
      fetchEligibleGlobalMarketsForSitemap(),
      fetchEligibleComparisonsForSitemap(),
    ]);
  } else {
    // Local fallback ONLY when Supabase credentials are not configured
    categories = [
      { id: "cat-investment", slug: "investment" },
      { id: "cat-architecture", slug: "architecture" },
      { id: "cat-construction", slug: "construction" },
      { id: "cat-home-living", slug: "home-living" },
      { id: "cat-news", slug: "news" },
    ];
    articles = ALL_SEED_EDITORIAL_ARTICLES.filter((art) => isValidPublicSlug(art.slug)).map((art) => ({
      slug: art.slug,
      status: "published",
      category_id: `cat-${art.category_slug}`,
      published_at: art.published_at,
      updated_at: art.published_at,
      created_at: art.published_at,
    }));
  }

  // Track latest content timestamp overall & per category from actual database dates
  const categoryLatestArticleMap = new Map<string, string>();
  let latestSiteArticleTimestamp: string | null = null;

  for (const art of articles) {
    const artLastMod = toIsoTimestamp(art.updated_at || art.published_at || art.created_at);
    if (!artLastMod) continue;

    latestSiteArticleTimestamp = maxIsoTimestamp(latestSiteArticleTimestamp, artLastMod);
    if (art.category_id) {
      const prevCatTs = categoryLatestArticleMap.get(art.category_id);
      const nextCatTs = maxIsoTimestamp(prevCatTs, artLastMod);
      if (nextCatTs) categoryLatestArticleMap.set(art.category_id, nextCatTs);
    }
  }

  const activeRedirectSources = await getActiveRedirectSourceSet().catch(() => new Set<string>());
  const dedupedUrls = new Map<string, string | null>();
  const addUrl = (urlPath: string, lastmod: string | null = null) => {
    const cleanPath = urlPath.startsWith("/") ? urlPath : `/${urlPath}`;
    if (cleanPath !== "/" && activeRedirectSources.has(cleanPath.toLowerCase())) {
      return;
    }
    const fullLoc = cleanPath === "/" ? `${baseUrl}/` : `${baseUrl}${cleanPath}`;
    const existing = dedupedUrls.get(fullLoc);
    if (existing === undefined) {
      dedupedUrls.set(fullLoc, lastmod);
    } else if (lastmod) {
      const merged = maxIsoTimestamp(existing, lastmod);
      dedupedUrls.set(fullLoc, merged);
    }
  };

  // 1. Homepage (lastmod reflects newest published/updated article in CMS)
  addUrl("/", latestSiteArticleTimestamp);

  // 2. Dynamic Public Category Pages from Database
  const reservedStaticSlugs = new Set([
    "global-markets",
    "about",
    "advertise",
    "contact",
    "editorial-policy",
    "corrections-policy",
    "privacy-policy",
    "cookie-policy",
    "advertising-disclosure",
    "terms",
    "newsletter",
    "search",
    "admin",
    "account",
    "login",
    "register",
    "auth",
    "articles",
    "category",
    "api",
  ]);

  for (const cat of categories) {
    if (reservedStaticSlugs.has(cat.slug)) continue;
    const catLastMod = maxIsoTimestamp(
      toIsoTimestamp(cat.updated_at || cat.created_at),
      categoryLatestArticleMap.get(cat.id)
    );
    addUrl(`/${encodeURIComponent(cat.slug)}`, catLastMod);
  }

  // 3. Indexable Static Editorial & Policy Pages
  const publicEditorialPaths = [
    "/about",
    "/advertise",
    "/contact",
    "/editorial-policy",
    "/corrections-policy",
    "/privacy-policy",
    "/cookie-policy",
    "/advertising-disclosure",
    "/terms",
    "/newsletter",
  ];
  for (const staticPath of publicEditorialPaths) {
    addUrl(staticPath, null);
  }

  // 4. All Eligible Published Articles from Database
  for (const art of articles) {
    const artLastMod = toIsoTimestamp(art.updated_at || art.published_at || art.created_at);
    addUrl(`/articles/${encodeURIComponent(art.slug)}`, artLastMod);
  }

  // 5. All Eligible Published Global Market Intelligence Countries, Reports & Comparisons
  if (globalMarkets.length > 0 || marketComparisons.length > 0) {
    const countrySummaries = aggregateCountrySummaries(globalMarkets);
    const latestMarketTs = maxIsoTimestamp(
      ...globalMarkets.map((m) => toIsoTimestamp(m.updated_at || m.published_at || m.created_at)),
      ...marketComparisons.map((c) => toIsoTimestamp(c.updated_at || c.published_at || c.created_at))
    );
    if (countrySummaries.length > 0 || marketComparisons.length > 0) {
      addUrl("/global-markets", latestMarketTs);
    }
    for (const country of countrySummaries) {
      const countryLastMod = toIsoTimestamp(country.latestUpdatedAt);
      addUrl(`/global-markets/${encodeURIComponent(country.countrySlug)}`, countryLastMod);
    }
    for (const market of globalMarkets) {
      const cleanCountrySlug = slugifyMarketSegment(market.country_slug);
      const cleanReportSlug = slugifyMarketSegment(market.slug);
      if (!cleanCountrySlug || !cleanReportSlug) continue;
      const marketLastMod = toIsoTimestamp(
        market.updated_at || market.published_at || market.created_at
      );
      addUrl(
        `/global-markets/${encodeURIComponent(cleanCountrySlug)}/${encodeURIComponent(cleanReportSlug)}`,
        marketLastMod
      );
    }
    for (const comparison of marketComparisons) {
      const cleanCompSlug = slugifyMarketSegment(comparison.slug);
      if (!cleanCompSlug || cleanCompSlug === "comparisons") continue;
      const compLastMod = toIsoTimestamp(
        comparison.updated_at || comparison.published_at || comparison.created_at
      );
      addUrl(
        `/global-markets/comparisons/${encodeURIComponent(cleanCompSlug)}`,
        compLastMod
      );
    }
  }

  return Array.from(dedupedUrls.entries()).map(([loc, lastmod]) => ({ loc, lastmod }));
}

function renderUrlXml(entry: SitemapUrlEntry): string {
  if (entry.lastmod) {
    return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>\n  </url>`;
  }
  return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n  </url>`;
}

function renderUrlSetXml(entries: SitemapUrlEntry[]): string {
  const body = entries.map(renderUrlXml).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`;
}

function chunkSitemapEntries(entries: SitemapUrlEntry[]): SitemapUrlEntry[][] {
  if (entries.length === 0) return [[]];

  const chunks: SitemapUrlEntry[][] = [];
  let currentChunk: SitemapUrlEntry[] = [];
  let currentBytes = 128; // header + closing tag overhead

  for (const entry of entries) {
    const entryXml = renderUrlXml(entry);
    const entryBytes = Buffer.byteLength(entryXml, "utf8") + 1;

    if (
      currentChunk.length >= MAX_URLS_PER_SITEMAP ||
      (currentChunk.length > 0 && currentBytes + entryBytes > MAX_BYTES_PER_SITEMAP)
    ) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 128;
    }

    currentChunk.push(entry);
    currentBytes += entryBytes;
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
}

export async function buildSitemapXml(baseUrl = SITE_URL): Promise<string> {
  const entries = await collectSitemapEntries(baseUrl);
  const chunks = chunkSitemapEntries(entries);

  if (chunks.length <= 1) {
    return renderUrlSetXml(chunks[0]);
  }

  // Automatic <sitemapindex> when exceeding per-sitemap URL/byte limits
  const sitemapsXml = chunks
    .map((chunk, index) => {
      const pageNum = index + 1;
      const chunkLastMod = maxIsoTimestamp(...chunk.map((item) => item.lastmod));
      const locTag = `    <loc>${escapeXml(`${baseUrl}/sitemap-${pageNum}.xml`)}</loc>`;
      const lastModTag = chunkLastMod ? `\n    <lastmod>${escapeXml(chunkLastMod)}</lastmod>` : "";
      return `  <sitemap>\n${locTag}${lastModTag}\n  </sitemap>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapsXml}\n</sitemapindex>`;
}

export async function buildPaginatedSitemapXml(page: number, baseUrl = SITE_URL): Promise<string | null> {
  if (!Number.isInteger(page) || page < 1) return null;
  const entries = await collectSitemapEntries(baseUrl);
  const chunks = chunkSitemapEntries(entries);
  if (page > chunks.length) return null;
  return renderUrlSetXml(chunks[page - 1]);
}

app.get(["/sitemap.xml", "/api/sitemap.xml"], async (req, res) => {
  try {
    setNoCacheSeoHeaders(res);
    const baseUrl = getCanonicalBaseUrl(req.headers.host);
    const xml = await buildSitemapXml(baseUrl);
    res.header("Content-Type", "application/xml; charset=utf-8");
    return res.status(200).send(xml);
  } catch (err) {
    console.error("[Sitemap] Generation failed:", err);
    res.setHeader("Retry-After", "300");
    return res.status(503).type("text/plain").send("Sitemap temporarily unavailable");
  }
});

app.get(["/sitemap-:page.xml", "/api/sitemap-:page.xml"], async (req, res) => {
  try {
    setNoCacheSeoHeaders(res);
    const pageNum = Number(req.params.page);
    const baseUrl = getCanonicalBaseUrl(req.headers.host);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      return res.status(404).type("text/plain").send("Sitemap page not found");
    }
    const entries = await collectSitemapEntries(baseUrl);
    const chunks = chunkSitemapEntries(entries);
    if (pageNum === 1 && chunks.length <= 1) {
      return res.redirect(301, "/sitemap.xml");
    }
    if (pageNum > chunks.length) {
      return res.status(404).type("text/plain").send("Sitemap page not found");
    }
    const xml = renderUrlSetXml(chunks[pageNum - 1]);
    res.header("Content-Type", "application/xml; charset=utf-8");
    return res.status(200).send(xml);
  } catch (err) {
    console.error("[Sitemap] Paginated generation failed:", err);
    res.setHeader("Retry-After", "300");
    return res.status(503).type("text/plain").send("Sitemap temporarily unavailable");
  }
});

const FALLBACK_CATEGORY_SLUGS = new Set([
  "investment",
  "architecture",
  "construction",
  "home-living",
  "news",
]);

async function fetchCategoryForSeo(slug: string): Promise<{ name: string; slug: string; seo_title?: string | null; seo_description?: string | null; description?: string | null } | null> {
  const supabaseConfig = getSupabaseConfig();
  if (supabaseConfig) {
    try {
      const endpoint = `${supabaseConfig.url}/rest/v1/categories?slug=eq.${encodeURIComponent(slug)}&select=name,slug,seo_title,seo_description,description&limit=1`;
      const response = await fetch(endpoint, {
        headers: {
          apikey: supabaseConfig.anonKey,
          Authorization: `Bearer ${supabaseConfig.anonKey}`,
        },
      });
      if (response.ok) {
        const rows = (await response.json()) as any[];
        if (Array.isArray(rows) && rows.length > 0) {
          return rows[0];
        }
        return null;
      }
    } catch (err) {
      console.error("[SEO-SSR] Supabase category lookup error:", err);
    }
  }

  if (FALLBACK_CATEGORY_SLUGS.has(slug)) {
    return { name: slug, slug };
  }
  return null;
}

// Legacy /news/:slug article handler (301 to genuine replacement or existing article, otherwise real HTTP 404)
app.get("/news/:slug", async (req, res) => {
  const customRedirect = await lookupActiveRedirect(req.path);
  if (customRedirect) {
    return res.redirect(customRedirect.status_code, customRedirect.target_path);
  }

  const slug = normalizeArticleSlugInput(req.params.slug);
  const templateHtml = getIndexTemplateHtml();

  if (!slug) {
    setNoCacheSeoHeaders(res);
    return sendHtmlPage(
      req,
      res,
      404,
      injectNotFoundMetadata(templateHtml, {
        title: "Article Not Found (404) | AmaanEstate",
        description: "The requested legacy news article could not be found on AmaanEstate.",
      })
    );
  }

  // 1. Check verified legacy replacement mapping (permanent 301 only if replacement exists)
  const mappedTarget = resolveLegacyArticleRedirectSlug(slug);
  if (mappedTarget) {
    const targetArticle = await fetchArticleForOg(mappedTarget);
    if (targetArticle) {
      return res.redirect(301, `/articles/${encodeURIComponent(targetArticle.slug)}`);
    }
  }

  // 2. Check if an article with this exact slug exists under /articles/:slug
  const existingArticle = await fetchArticleForOg(slug);
  if (existingArticle) {
    return res.redirect(301, `/articles/${encodeURIComponent(existingArticle.slug)}`);
  }

  // 3. No replacement & no article -> HTTP 404 (never redirect missing articles to homepage)
  setNoCacheSeoHeaders(res);
  return sendHtmlPage(
    req,
    res,
    404,
    injectNotFoundMetadata(templateHtml, {
      title: "Article Not Found (404) | AmaanEstate",
      description: "The requested legacy news article could not be found or is no longer published on AmaanEstate.",
    })
  );
});

// Dynamic Article Open Graph SSR Metadata Route
app.get(["/articles/:slug", "/api/articles-og/:slug"], async (req, res) => {
  if (!req.path.startsWith("/api/")) {
    const customRedirect = await lookupActiveRedirect(req.path);
    if (customRedirect) {
      return res.redirect(customRedirect.status_code, customRedirect.target_path);
    }
  }

  const slug = normalizeArticleSlugInput(req.params.slug);
  const templateHtml = getIndexTemplateHtml();

  if (!slug) {
    setNoCacheSeoHeaders(res);
    return sendHtmlPage(
      req,
      res,
      404,
      injectNotFoundMetadata(templateHtml, { title: "Article Not Found (404) | AmaanEstate" })
    );
  }

  const article = await fetchArticleForOg(slug);
  if (article) {
    const injectedHtml = await injectArticleOgMetadata(templateHtml, article, req.headers.host);
    return sendHtmlPage(req, res, 200, injectedHtml);
  }

  const mappedTarget = resolveLegacyArticleRedirectSlug(slug);
  if (mappedTarget && mappedTarget !== slug) {
    const targetArticle = await fetchArticleForOg(mappedTarget);
    if (targetArticle) {
      return res.redirect(301, `/articles/${encodeURIComponent(targetArticle.slug)}`);
    }
  }

  setNoCacheSeoHeaders(res);
  return sendHtmlPage(
    req,
    res,
    404,
    injectNotFoundMetadata(templateHtml, {
      title: "Article Not Found (404) | AmaanEstate",
      description: "The requested article could not be found or is no longer published on AmaanEstate.",
    })
  );
});

// Legacy /category/:slug -> permanent 301 canonical redirect to /:slug
app.get("/category/:slug", async (req, res) => {
  const slug = normalizeArticleSlugInput(req.params.slug);
  const templateHtml = getIndexTemplateHtml();
  const cat = slug ? await fetchCategoryForSeo(slug) : null;
  if (!cat) {
    setNoCacheSeoHeaders(res);
    return sendHtmlPage(
      req,
      res,
      404,
      injectNotFoundMetadata(templateHtml, { title: "Section Not Found (404) | AmaanEstate" })
    );
  }
  return res.redirect(301, `/${encodeURIComponent(cat.slug)}`);
});

// Global Markets Directory, Country & City Market Intelligence SSR SEO routes
app.get("/global-markets", async (req, res) => {
  const customRedirect = await lookupActiveRedirect(req.path);
  if (customRedirect) {
    return res.redirect(customRedirect.status_code, customRedirect.target_path);
  }

  const baseUrl = getCanonicalBaseUrl(req.headers.host);
  const templateHtml = getIndexTemplateHtml();
  const [markets, comparisons] = await Promise.all([
    fetchEligibleGlobalMarketsForSitemap(),
    fetchEligibleComparisonsForSitemap(),
  ]);
  const countrySummaries = aggregateCountrySummaries(markets);
  const hasPublished = countrySummaries.length > 0 || comparisons.length > 0;

  const title = "Global Real Estate Markets & Intelligence | AmaanEstate";
  const description =
    "Explore verified international residential property price trends, rental market indicators, and city-level real estate investment intelligence.";
  const ssrMainHtml = `<section>
    <h1>Explore International Real Estate Markets</h1>
    <p>${escapeHtml(description)}</p>
    ${
      countrySummaries.length > 0
        ? `<h2>Country Market Reports</h2><ul>${countrySummaries
            .map(
              (c) =>
                `<li><a href="/global-markets/${encodeURIComponent(c.countrySlug)}">${escapeHtml(c.countryName)} Real Estate Market</a></li>`
            )
            .join("")}</ul>`
        : ""
    }
    ${
      comparisons.length > 0
        ? `<h2>City Market Comparisons</h2><ul>${comparisons
            .map(
              (comp) =>
                `<li><a href="/global-markets/comparisons/${encodeURIComponent(comp.slug)}">${escapeHtml(comp.title)}</a></li>`
            )
            .join("")}</ul>`
        : ""
    }
  </section>`;

  const html = await injectSpaRouteMetadata(templateHtml, {
    pathname: "/global-markets",
    canonicalUrl: `${baseUrl}/global-markets`,
    noIndex: !hasPublished,
    title,
    description,
    includeSocialMeta: true,
    baseUrl,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "Global Real Estate Markets & Intelligence",
        description,
        url: `${baseUrl}/global-markets`,
      },
      buildBreadcrumbStructuredData([
        { name: "Home", item: `${baseUrl}/` },
        { name: "Global Markets", item: `${baseUrl}/global-markets` },
      ]),
    ],
    ssrMainHtml,
  });
  return sendHtmlPage(req, res, 200, html);
});

app.get("/global-markets/comparisons", (_req, res) => {
  return res.redirect(301, "/global-markets");
});

app.get("/global-markets/comparisons/:comparisonSlug", async (req, res) => {
  const customRedirect = await lookupActiveRedirect(req.path);
  if (customRedirect) {
    return res.redirect(customRedirect.status_code, customRedirect.target_path);
  }

  const comparisonSlug = slugifyMarketSegment(req.params.comparisonSlug);
  const templateHtml = getIndexTemplateHtml();
  const comparison =
    comparisonSlug && comparisonSlug !== "comparisons"
      ? await fetchGlobalMarketComparisonForSeo(comparisonSlug)
      : null;

  if (!comparison) {
    setNoCacheSeoHeaders(res);
    return sendHtmlPage(
      req,
      res,
      404,
      injectNotFoundMetadata(templateHtml, {
        title: "City Market Comparison Not Found (404) | AmaanEstate",
        description:
          "The requested two-city residential market comparison is unavailable or not yet published on AmaanEstate.",
      })
    );
  }

  const baseUrl = getCanonicalBaseUrl(req.headers.host);
  const canonicalUrl = resolveComparisonCanonicalUrl(comparison, baseUrl);
  const pageTitle = formatSeoTitle(comparison.seo_title || comparison.title);
  const description = truncateAtWordBoundary(
    comparison.seo_description ||
      comparison.short_intro ||
      `Side-by-side residential property market comparison between ${comparison.city_a.city_name} and ${comparison.city_b.city_name} (${comparison.reporting_period}).`,
    158
  );
  const socialMeta = resolveComparisonSocialImageMetadata({ comparison });
  const metricScope = getComparisonMetricScope(comparison);
  const verifiedLabel = formatMarketDateLabel(comparison.last_verified_at);

  const basisA = resolveCityMarketBasis(comparison.city_a);
  const basisB = resolveCityMarketBasis(comparison.city_b);
  const tableLabels = resolveComparisonTableMetricLabels(
    comparison.city_a,
    comparison.city_b,
    metricScope
  );

  const metricRows: Array<{ label: string; a: string; b: string }> = [];
  if (metricScope.hasAnyMedianSalePrice) {
    metricRows.push({
      label: tableLabels.saleMedianLabel,
      a: formatMarketCurrency(comparison.city_a.median_sale_price, comparison.city_a.currency) || "—",
      b: formatMarketCurrency(comparison.city_b.median_sale_price, comparison.city_b.currency) || "—",
    });
  }
  if (metricScope.hasAnyBenchmarkSalePrice) {
    metricRows.push({
      label: tableLabels.saleBenchmarkLabel,
      a: formatMarketCurrency(comparison.city_a.benchmark_sale_price, comparison.city_a.currency) || "—",
      b: formatMarketCurrency(comparison.city_b.benchmark_sale_price, comparison.city_b.currency) || "—",
    });
  }
  if (metricScope.hasAnyAvgSalePrice) {
    metricRows.push({
      label: tableLabels.saleAvgLabel,
      a: formatMarketCurrency(comparison.city_a.avg_sale_price, comparison.city_a.currency) || "—",
      b: formatMarketCurrency(comparison.city_b.avg_sale_price, comparison.city_b.currency) || "—",
    });
  }
  if (metricScope.hasAnySaleTrend) {
    metricRows.push({
      label: "Property Price Trend",
      a: formatMarketTrend(comparison.city_a.property_price_trend_pct, comparison.city_a.property_price_trend_dir) || "—",
      b: formatMarketTrend(comparison.city_b.property_price_trend_pct, comparison.city_b.property_price_trend_dir) || "—",
    });
  }
  if (metricScope.hasAnyMedianMonthlyRent) {
    metricRows.push({
      label: tableLabels.rentMedianLabel,
      a: formatMarketCurrency(comparison.city_a.median_monthly_rent, comparison.city_a.currency, "/mo") || "—",
      b: formatMarketCurrency(comparison.city_b.median_monthly_rent, comparison.city_b.currency, "/mo") || "—",
    });
  }
  if (metricScope.hasAnyAvgMonthlyRent) {
    metricRows.push({
      label: tableLabels.rentAvgLabel,
      a: formatMarketCurrency(comparison.city_a.avg_monthly_rent, comparison.city_a.currency, "/mo") || "—",
      b: formatMarketCurrency(comparison.city_b.avg_monthly_rent, comparison.city_b.currency, "/mo") || "—",
    });
  }
  if (metricScope.hasAnyRentalTrend) {
    metricRows.push({
      label: "Rental Price Trend",
      a: formatMarketTrend(comparison.city_a.rental_price_trend_pct, comparison.city_a.rental_price_trend_dir) || "—",
      b: formatMarketTrend(comparison.city_b.rental_price_trend_pct, comparison.city_b.rental_price_trend_dir) || "—",
    });
  }

  const renderCityBriefSsr = (
    city: typeof comparison.city_a,
    basis: ReturnType<typeof resolveCityMarketBasis>
  ) => `
    <section>
      <h2>${escapeHtml(city.city_name)}, ${escapeHtml(city.country_name)}</h2>
      ${basis.geographicScopeLabel ? `<p><strong>Scope:</strong> ${escapeHtml(basis.geographicScopeLabel)}</p>` : ""}
      <p><strong>Methodology:</strong> ${escapeHtml(basis.methodologyLabel)}</p>
      ${city.data_source_name ? `<p><strong>Source:</strong> ${escapeHtml(city.data_source_name)} (${escapeHtml(city.currency)})</p>` : ""}
      ${city.market_overview ? `<h3>Market Overview</h3>${renderMarketProseSsrHtml(city.market_overview, "h4")}` : ""}
      ${city.market_analysis ? `<h3>Market Analysis</h3>${renderMarketProseSsrHtml(city.market_analysis, "h4")}` : ""}
      ${city.investment_insights ? `<h3>Investment Insights</h3>${renderMarketProseSsrHtml(city.investment_insights, "h4")}` : ""}
    </section>`;

  const ssrMainHtml = `<article>
    <p><a href="/global-markets">Global Markets</a></p>
    <h1>${escapeHtml(comparison.title)}</h1>
    <p>Reporting Period: ${escapeHtml(comparison.reporting_period)}${verifiedLabel ? ` · Verified ${escapeHtml(verifiedLabel)}` : ""}</p>
    ${comparison.short_intro ? `<p>${escapeHtml(comparison.short_intro)}</p>` : `<p>${escapeHtml(description)}</p>`}
    ${
      metricRows.length > 0
        ? `<h2>Side-by-Side Market Metrics</h2><table><thead><tr><th scope="col">Metric</th><th scope="col">${escapeHtml(comparison.city_a.city_name)}</th><th scope="col">${escapeHtml(comparison.city_b.city_name)}</th></tr></thead><tbody>${metricRows
            .map(
              (row) =>
                `<tr><td>${escapeHtml(row.label)}</td><td>${escapeHtml(row.a)}</td><td>${escapeHtml(row.b)}</td></tr>`
            )
            .join("")}</tbody></table>`
        : ""
    }
    ${renderCityBriefSsr(comparison.city_a, basisA)}
    ${renderCityBriefSsr(comparison.city_b, basisB)}
  </article>`;

  const html = await injectSpaRouteMetadata(templateHtml, {
    pathname: `/global-markets/comparisons/${encodeURIComponent(comparison.slug)}`,
    canonicalUrl,
    title: pageTitle,
    description,
    ogType: "article",
    image: socialMeta.image,
    imageAlt: socialMeta.imageAlt,
    imageWidth: hasFixedComparisonOgDimensions(socialMeta.image) ? 1200 : undefined,
    imageHeight: hasFixedComparisonOgDimensions(socialMeta.image) ? 630 : undefined,
    includeSocialMeta: true,
    baseUrl,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: pageTitle,
        description,
        url: canonicalUrl,
        dateModified:
          comparison.last_verified_at ||
          comparison.updated_at ||
          comparison.published_at ||
          comparison.created_at,
      },
      buildBreadcrumbStructuredData([
        { name: "Home", item: `${baseUrl}/` },
        { name: "Global Markets", item: `${baseUrl}/global-markets` },
        { name: comparison.title, item: canonicalUrl },
      ]),
    ],
    ssrMainHtml,
  });
  return sendHtmlPage(req, res, 200, html);
});

app.get("/global-markets/:countrySlug", async (req, res) => {
  const customRedirect = await lookupActiveRedirect(req.path);
  if (customRedirect) {
    return res.redirect(customRedirect.status_code, customRedirect.target_path);
  }

  const countrySlug = slugifyMarketSegment(req.params.countrySlug);
  const templateHtml = getIndexTemplateHtml();
  const countryData = countrySlug ? await fetchGlobalMarketCountryForSeo(countrySlug) : null;

  if (!countryData) {
    setNoCacheSeoHeaders(res);
    return sendHtmlPage(
      req,
      res,
      404,
      injectNotFoundMetadata(templateHtml, {
        title: "Market Report Not Found (404) | AmaanEstate",
        description:
          "No published real estate market intelligence is currently available for this country.",
      })
    );
  }

  const { countrySummary, primaryReport, allReports } = countryData;
  const baseUrl = getCanonicalBaseUrl(req.headers.host);
  const canonicalUrl = `${baseUrl}/global-markets/${encodeURIComponent(countrySummary.countrySlug)}`;
  const coverageLabel =
    countrySummary.cityCount > 0
      ? `${countrySummary.reportCount} ${countrySummary.reportCount === 1 ? "report" : "reports"} across ${countrySummary.cityCount} ${countrySummary.cityCount === 1 ? "city" : "cities"}`
      : `${countrySummary.reportCount} verified ${countrySummary.reportCount === 1 ? "report" : "reports"}`;
  const pageTitle = formatSeoTitle(`${countrySummary.countryName} Real Estate Market Overview`);
  const description = truncateAtWordBoundary(
    `Explore ${countrySummary.countryName} real estate market overview (${coverageLabel}), residential price trends, rental indicators, and published market research.`,
    158
  );
  const socialMeta = resolveMarketSocialImageMetadata({
    report: primaryReport,
    fallbackTitle: `${countrySummary.countryName} Real Estate Market Overview`,
  });

  const avgSaleFormatted = formatMarketCurrency(countrySummary.avgSalePrice, countrySummary.currency);
  const saleTrendFormatted = formatMarketTrend(countrySummary.propertyPriceTrendPct, countrySummary.propertyPriceTrendDir);
  const avgRentFormatted = formatMarketCurrency(countrySummary.avgMonthlyRent, countrySummary.currency, "/mo");
  const rentTrendFormatted = formatMarketTrend(countrySummary.rentalPriceTrendPct, countrySummary.rentalPriceTrendDir);

  const ssrMainHtml = `<section>
    <p><a href="/global-markets">Global Markets</a></p>
    <h1>${escapeHtml(countrySummary.countryName)} Real Estate Market Overview</h1>
    <p>${escapeHtml(description)}</p>
    ${
      avgSaleFormatted || saleTrendFormatted || avgRentFormatted || rentTrendFormatted
        ? `<h2>Key Market Indicators</h2><ul>${
            avgSaleFormatted ? `<li>Average Sale Price: ${escapeHtml(avgSaleFormatted)}</li>` : ""
          }${
            saleTrendFormatted ? `<li>Property Price Trend: ${escapeHtml(saleTrendFormatted)}</li>` : ""
          }${
            avgRentFormatted ? `<li>Average Monthly Rent: ${escapeHtml(avgRentFormatted)}</li>` : ""
          }${
            rentTrendFormatted ? `<li>Rental Price Trend: ${escapeHtml(rentTrendFormatted)}</li>` : ""
          }</ul>`
        : ""
    }
    ${countrySummary.primaryOverview ? `<h2>Executive Overview</h2>${renderMarketProseSsrHtml(countrySummary.primaryOverview, "h3")}` : ""}
    ${
      allReports.length > 0
        ? `<h2>Published Market Intelligence Reports</h2><ul>${allReports
            .map(
              (rep) =>
                `<li><a href="/global-markets/${encodeURIComponent(rep.country_slug)}/${encodeURIComponent(rep.slug)}">${escapeHtml(rep.title)}</a>${rep.data_period ? ` (${escapeHtml(rep.data_period)})` : ""}</li>`
            )
            .join("")}</ul>`
        : ""
    }
  </section>`;

  const html = await injectSpaRouteMetadata(templateHtml, {
    pathname: `/global-markets/${encodeURIComponent(countrySummary.countrySlug)}`,
    canonicalUrl,
    title: pageTitle,
    description,
    ogType: "website",
    image: socialMeta.image,
    imageAlt: socialMeta.imageAlt,
    includeSocialMeta: true,
    baseUrl,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: pageTitle,
        description,
        url: canonicalUrl,
        dateModified: countrySummary.latestUpdatedAt || undefined,
      },
      buildBreadcrumbStructuredData([
        { name: "Home", item: `${baseUrl}/` },
        { name: "Global Markets", item: `${baseUrl}/global-markets` },
        { name: countrySummary.countryName, item: canonicalUrl },
      ]),
    ],
    ssrMainHtml,
  });
  return sendHtmlPage(req, res, 200, html);
});

app.get("/global-markets/:countrySlug/:reportSlug", async (req, res) => {
  const customRedirect = await lookupActiveRedirect(req.path);
  if (customRedirect) {
    return res.redirect(customRedirect.status_code, customRedirect.target_path);
  }

  const countrySlug = slugifyMarketSegment(req.params.countrySlug);
  const reportSlug = slugifyMarketSegment(req.params.reportSlug);

  if (
    countrySlug === "japan" &&
    reportSlug === "tokyo-tokyo-housing-market-rising-prices-and-bubble-risk-in-2026"
  ) {
    const canonicalTokyoSlug =
      "tokyo-housing-market-rising-prices-and-bubble-risk-in-2026";
    const canonicalTokyoReport = await fetchGlobalMarketReportForSeo(
      "japan",
      canonicalTokyoSlug
    );
    if (canonicalTokyoReport) {
      return res.redirect(
        301,
        `/global-markets/japan/${canonicalTokyoSlug}`
      );
    }
  }

  const templateHtml = getIndexTemplateHtml();
  const reportData =
    countrySlug && reportSlug
      ? await fetchGlobalMarketReportForSeo(countrySlug, reportSlug)
      : null;

  if (!reportData) {
    setNoCacheSeoHeaders(res);
    return sendHtmlPage(
      req,
      res,
      404,
      injectNotFoundMetadata(templateHtml, {
        title: "Market Report Not Found (404) | AmaanEstate",
        description:
          "The requested city or country market intelligence report is unavailable on AmaanEstate.",
      })
    );
  }

  const { report, allCountryReports } = reportData;
  const baseUrl = getCanonicalBaseUrl(req.headers.host);
  const canonicalUrl = resolveReportCanonicalUrl(report, allCountryReports, baseUrl);
  const pageTitle = formatSeoTitle(report.seo_title || report.title);
  const description = truncateAtWordBoundary(
    report.seo_description ||
      report.market_overview ||
      `Market intelligence, property price trends, and rental insights for ${report.city_name || report.country_name}.`,
    158
  );
  const socialMeta = resolveMarketSocialImageMetadata({
    report,
    fallbackTitle: report.title,
  });

  const avgSale = formatMarketCurrency(report.avg_sale_price, report.currency);
  const saleTrend = formatMarketTrend(report.property_price_trend_pct, report.property_price_trend_dir);
  const avgRent = formatMarketCurrency(report.avg_monthly_rent, report.currency, "/mo");
  const rentTrend = formatMarketTrend(report.rental_price_trend_pct, report.rental_price_trend_dir);
  const verifiedDate = formatMarketDateLabel(report.last_verified_at);

  const ssrMainHtml = `<article>
    <p><a href="/global-markets">Global Markets</a> / <a href="/global-markets/${encodeURIComponent(report.country_slug)}">${escapeHtml(report.country_name)}</a></p>
    <h1>${escapeHtml(report.title)}</h1>
    <p>${report.data_period ? `Reporting Period: ${escapeHtml(report.data_period)}` : ""}${verifiedDate ? ` · Verified ${escapeHtml(verifiedDate)}` : ""}${report.data_source_name ? ` · Source: ${escapeHtml(report.data_source_name)}` : ""}</p>
    ${
      avgSale || saleTrend || avgRent || rentTrend
        ? `<h2>Market Indicators</h2><ul>${
            avgSale ? `<li>Average Sale Price: ${escapeHtml(avgSale)}</li>` : ""
          }${
            saleTrend ? `<li>Property Price Trend: ${escapeHtml(saleTrend)}</li>` : ""
          }${
            avgRent ? `<li>Average Monthly Rent: ${escapeHtml(avgRent)}</li>` : ""
          }${
            rentTrend ? `<li>Rental Price Trend: ${escapeHtml(rentTrend)}</li>` : ""
          }</ul>`
        : ""
    }
    ${report.market_overview ? `<h2>Market Overview</h2>${renderMarketProseSsrHtml(report.market_overview, "h3")}` : ""}
    ${report.market_analysis ? `<h2>Market Analysis</h2>${renderMarketProseSsrHtml(report.market_analysis, "h3")}` : ""}
    ${report.investment_insights ? `<h2>Investment Insights</h2>${renderMarketProseSsrHtml(report.investment_insights, "h3")}` : ""}
  </article>`;

  const html = await injectSpaRouteMetadata(templateHtml, {
    pathname: `/global-markets/${encodeURIComponent(report.country_slug)}/${encodeURIComponent(report.slug)}`,
    canonicalUrl,
    title: pageTitle,
    description,
    ogType: "article",
    image: socialMeta.image,
    imageAlt: socialMeta.imageAlt,
    includeSocialMeta: true,
    baseUrl,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: pageTitle,
        description,
        url: canonicalUrl,
        dateModified:
          report.last_verified_at ||
          report.updated_at ||
          report.published_at ||
          report.created_at,
      },
      buildBreadcrumbStructuredData([
        { name: "Home", item: `${baseUrl}/` },
        { name: "Global Markets", item: `${baseUrl}/global-markets` },
        {
          name: report.country_name,
          item: `${baseUrl}/global-markets/${encodeURIComponent(report.country_slug)}`,
        },
        { name: report.city_name || report.title, item: canonicalUrl },
      ]),
    ],
    ssrMainHtml,
  });
  return sendHtmlPage(req, res, 200, html);
});

const CATEGORY_SPA_SLUGS = new Set([
  "investment",
  "architecture",
  "construction",
  "home-living",
  "news",
]);

const NOINDEX_SPA_ROUTES = new Set<string>([
  "/search",
  "/login",
  "/register",
  "/account",
  "/admin",
  "/admin/login",
]);

app.all("/api/*", (_req, res) => {
  return res.status(404).json({ error: "API endpoint not found." });
});

app.use(async (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (
    req.path.startsWith("/api/") ||
    req.path.startsWith("/src/") ||
    req.path.startsWith("/@") ||
    req.path.startsWith("/__") ||
    req.path.startsWith("/node_modules/") ||
    /\.[a-z0-9]{1,16}$/i.test(req.path)
  ) {
    return next();
  }

  const cleanPath = req.path.length > 1 ? req.path.replace(/\/+$/, "") : req.path;
  const baseUrl = getCanonicalBaseUrl(req.headers.host);
  const templateHtml = getIndexTemplateHtml();

  try {
    // Check SEO Redirect Manager rules before route matching or 404
    const customRedirect = await lookupActiveRedirect(cleanPath);
    if (customRedirect) {
      return res.redirect(customRedirect.status_code, customRedirect.target_path);
    }

    // 1. Homepage (/) with SSR links to live global markets & latest articles
    if (cleanPath === "/") {
      const [latestArticles, globalMarkets, comparisons] = await Promise.all([
        fetchPublishedArticlesForSsr({ limit: 6 }),
        fetchEligibleGlobalMarketsForSitemap().catch(() => []),
        fetchEligibleComparisonsForSitemap().catch(() => []),
      ]);
      const countrySummaries = aggregateCountrySummaries(globalMarkets);

      const dynamicSectionsInner = [
        comparisons.length > 0
          ? `<section aria-label="City Market Comparisons" class="space-y-3"><h2 class="text-xl sm:text-2xl font-serif font-semibold text-[#141413]">City Market Comparisons</h2><ul class="grid grid-cols-1 sm:grid-cols-2 gap-3" style="list-style:none;padding:0;margin:0;">${comparisons
              .slice(0, 4)
              .map(
                (comp) =>
                  `<li class="bg-white border border-[#E5E0D8] rounded-md px-4 py-3"><a href="/global-markets/comparisons/${encodeURIComponent(comp.slug)}" class="text-sm font-medium text-[#1E3A5F] hover:underline" style="text-decoration:none;">${escapeHtml(comp.title)}</a></li>`
              )
              .join("")}</ul></section>`
          : "",
        countrySummaries.length > 0
          ? `<section aria-label="Explore Global Markets" class="space-y-3"><h2 class="text-xl sm:text-2xl font-serif font-semibold text-[#141413]">Explore Global Markets</h2><ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" style="list-style:none;padding:0;margin:0;">${countrySummaries
              .slice(0, 6)
              .map(
                (c) =>
                  `<li class="bg-white border border-[#E5E0D8] rounded-md px-4 py-3"><a href="/global-markets/${encodeURIComponent(c.countrySlug)}" class="text-sm font-medium text-[#1E3A5F] hover:underline" style="text-decoration:none;">${escapeHtml(c.countryName)} Real Estate Market Overview</a></li>`
              )
              .join("")}</ul></section>`
          : "",
        latestArticles.length > 0
          ? `<section aria-label="Latest Real Estate Insights" class="space-y-3"><h2 class="text-xl sm:text-2xl font-serif font-semibold text-[#141413]">Latest Real Estate Insights</h2><ul class="grid grid-cols-1 md:grid-cols-2 gap-4" style="list-style:none;padding:0;margin:0;">${latestArticles
              .slice(0, 6)
              .map(
                (a) =>
                  `<li class="bg-white border border-[#E5E0D8] rounded-md p-4"><a href="/articles/${encodeURIComponent(a.slug)}" class="font-serif text-base font-semibold text-[#141413] hover:text-[#1E3A5F]" style="text-decoration:none;">${escapeHtml(a.title)}</a>${a.categoryName ? `<span class="block text-xs font-semibold uppercase tracking-wider text-[#8C4A27] mt-1">${escapeHtml(a.categoryName)}</span>` : ""}${a.excerpt ? `<p class="text-sm text-[#4A4843] mt-1.5 leading-relaxed">${escapeHtml(truncateAtWordBoundary(a.excerpt, 120))}</p>` : ""}</li>`
              )
              .join("")}</ul></section>`
          : "",
      ]
        .filter(Boolean)
        .join("");

      const ssrHomeDynamicHtml = dynamicSectionsInner
        ? `<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">${dynamicSectionsInner}</div>`
        : "";

      const fallbackMainHtml = `<section>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:2rem;align-items:center;padding-bottom:2rem;border-bottom:1px solid #E5E0D8;">
          <div>
            <p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.18em;font-weight:600;color:#8C4A27;margin:0 0 0.75rem;">AMAAN ESTATE · Global Real Estate Media &amp; Research</p>
            <h1 style="font-size:clamp(1.875rem,4vw,3.25rem);line-height:1.08;margin:0 0 1rem;color:#141413;">Global Real Estate. Informed Decisions.</h1>
            <p style="font-size:1rem;line-height:1.65;color:#4A4843;margin:0 0 1.25rem;">Explore international housing markets, macro investment analysis, architectural critique, and urban real estate research from around the world.</p>
            <p style="font-size:0.75rem;font-weight:600;"><a href="/global-markets">Explore Global Markets</a> · <a href="/investment">Investment Research</a> · <a href="/news">Global News</a></p>
          </div>
          <div style="aspect-ratio:16/11;width:100%;overflow:hidden;border-radius:0.375rem;background:#EBE6DF;border:1px solid #E5E0D8;">
            <picture style="display:block;width:100%;height:100%;">
              <source media="(max-width: 639px)" type="image/avif" srcset="/images/hero/hero-pavilion-400.avif 400w, /images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-768.avif 768w" sizes="calc(100vw - 2rem)" />
              <source media="(min-width: 640px) and (max-width: 1023px)" type="image/avif" srcset="/images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-960.avif 960w" sizes="calc(100vw - 3rem)" />
              <source media="(min-width: 1024px)" type="image/avif" srcset="/images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-960.avif 960w, /images/hero/hero-pavilion-1200.avif 1200w" sizes="600px" />
              <source media="(max-width: 639px)" type="image/webp" srcset="/images/hero/hero-pavilion-400.webp 400w, /images/hero/hero-pavilion-640.webp 640w, /images/hero/hero-pavilion-768.webp 768w" sizes="calc(100vw - 2rem)" />
              <source media="(min-width: 640px) and (max-width: 1023px)" type="image/webp" srcset="/images/hero/hero-pavilion-640.webp 640w, /images/hero/hero-pavilion-960.webp 960w" sizes="calc(100vw - 3rem)" />
              <source media="(min-width: 1024px)" type="image/webp" srcset="/images/hero/hero-pavilion-640.webp 640w, /images/hero/hero-pavilion-960.webp 960w, /images/hero/hero-pavilion-1200.webp 1200w" sizes="600px" />
              <img src="/images/hero/hero-pavilion-768.jpg" alt="Contemporary limestone and glass architectural residence overlooking landscaped grounds" width="1200" height="670" loading="eager" decoding="sync" fetchpriority="high" style="width:100%;height:100%;object-fit:cover;display:block;" />
            </picture>
          </div>
        </div>
        ${dynamicSectionsInner}
      </section>`;

      const html = await injectSpaRouteMetadata(templateHtml, {
        pathname: "/",
        canonicalUrl: `${baseUrl}/`,
        title: DEFAULT_SEO_TITLE,
        description: DEFAULT_SEO_DESCRIPTION,
        includeSocialMeta: true,
        baseUrl,
        preloadHeroImage: true,
        structuredData: [buildHomeStructuredData(baseUrl)],
        ssrHomeDynamicHtml,
        ssrMainHtml: fallbackMainHtml,
      });
      return sendHtmlPage(req, res, 200, html);
    }

    // 2. Editorial Section / Category Routes (/:slug)
    const slugSegment = cleanPath.slice(1);
    const isKnownOrDynamicCategory =
      !slugSegment.includes("/") &&
      (CATEGORY_SPA_SLUGS.has(slugSegment) ||
        (!STATIC_ROUTE_SEO_META[cleanPath] &&
          !NOINDEX_SPA_ROUTES.has(cleanPath)));

    if (isKnownOrDynamicCategory) {
      const cat = await fetchCategoryForSeo(slugSegment);
      if (cat) {
        const fallback = CATEGORY_FALLBACK_SEO_META[cat.slug];
        const catTitle = formatSeoTitle(
          cat.seo_title || fallback?.title || cat.name || slugSegment
        );
        const catDesc = truncateAtWordBoundary(
          cat.seo_description || cat.description || fallback?.description,
          158
        );
        const catUrl = `${baseUrl}/${encodeURIComponent(cat.slug)}`;
        const catArticles = await fetchPublishedArticlesForSsr({
          categorySlug: cat.slug,
          limit: 12,
        });

        const editorialIntro = CATEGORY_EDITORIAL_INTROS[cat.slug] || "";
        const ssrMainHtml = `<section>
          <h1>${escapeHtml(fallback?.name || cat.name)}</h1>
          <p>${escapeHtml(cat.description || catDesc)}</p>
          ${editorialIntro ? `<p>${escapeHtml(editorialIntro)}</p>` : ""}
          ${
            catArticles.length > 0
              ? `<ul>${catArticles
                  .map(
                    (a) =>
                      `<li><a href="/articles/${encodeURIComponent(a.slug)}">${escapeHtml(a.title)}</a>${a.excerpt ? ` — ${escapeHtml(truncateAtWordBoundary(a.excerpt, 120))}` : ""}</li>`
                  )
                  .join("")}</ul>`
              : ""
          }
        </section>`;

        const html = await injectSpaRouteMetadata(templateHtml, {
          pathname: cleanPath,
          canonicalUrl: catUrl,
          title: catTitle,
          description: catDesc,
          includeSocialMeta: true,
          baseUrl,
          structuredData: [
            {
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: cat.name,
              description: catDesc,
              url: catUrl,
            },
            buildBreadcrumbStructuredData([
              { name: "Home", item: `${baseUrl}/` },
              { name: cat.name, item: catUrl },
            ]),
          ],
          ssrMainHtml,
        });
        return sendHtmlPage(req, res, 200, html);
      }
    }

    // 3. Static Editorial, Trust & Legal Governance Pages
    const staticMeta = STATIC_ROUTE_SEO_META[cleanPath];
    if (staticMeta) {
      const canonicalUrl = `${baseUrl}${cleanPath}`;
      const trustHtml = renderTrustPageSsrHtml(cleanPath);
      const advertiseSsrHtml =
        cleanPath === "/advertise"
          ? `<section><h1>Reach a Global Real Estate Audience.</h1><p>Promote your brand, showcase your projects, and connect with readers interested in international property markets, investment, architecture, and construction.</p><h2>Commercial Services</h2><ul><li>Featured Business Promotion — Introductory starting price: $50</li><li>Sponsored Articles (clearly labeled and disclosed) — Introductory starting price: $100</li><li>Featured Property &amp; Development Promotion — Introductory starting price: $50</li><li>Market Research Partnerships — Introductory starting price: $150</li></ul><p>Direct contact: <a href="mailto:${escapeHtml(OFFICIAL_CONTACT_EMAIL)}">${escapeHtml(OFFICIAL_CONTACT_EMAIL)}</a></p></section>`
          : null;
      const ssrMainHtml =
        trustHtml ||
        advertiseSsrHtml ||
        `<section><h1>${escapeHtml(staticMeta.pageName)}</h1><p>${escapeHtml(staticMeta.description)}</p></section>`;
      const html = await injectSpaRouteMetadata(templateHtml, {
        pathname: cleanPath,
        canonicalUrl,
        title: staticMeta.title,
        description: staticMeta.description,
        includeSocialMeta: true,
        baseUrl,
        structuredData: [
          {
            "@context": "https://schema.org",
            "@type": staticMeta.schemaType || "WebPage",
            name: staticMeta.pageName,
            description: staticMeta.description,
            url: canonicalUrl,
          },
          buildBreadcrumbStructuredData([
            { name: "Home", item: `${baseUrl}/` },
            { name: staticMeta.pageName, item: canonicalUrl },
          ]),
        ],
        ssrMainHtml,
      });
      return sendHtmlPage(req, res, 200, html);
    }

    // 4. Private / Search Utility Pages (noindex, nofollow — never run AdSense)
    if (NOINDEX_SPA_ROUTES.has(cleanPath)) {
      if (cleanPath === "/admin") {
        const html = await injectSpaRouteMetadata(templateHtml, {
          pathname: cleanPath,
          noIndex: true,
          robotsDirective: "noindex, nofollow",
          title: "Editorial CMS Dashboard | AmaanEstate",
          description: "AMAAN ESTATE editorial content and research workspace.",
          baseUrl,
          ssrRootHtml: buildAdminWorkspaceLoadingHtml(),
        });
        return sendHtmlPage(req, res, 200, html);
      }

      if (
        cleanPath === "/admin/login" ||
        cleanPath === "/login" ||
        cleanPath === "/register" ||
        cleanPath === "/account"
      ) {
        const routeTitle =
          cleanPath === "/admin/login"
            ? "Editorial Sign In | AmaanEstate"
            : cleanPath === "/register"
            ? "Create Account | AmaanEstate"
            : cleanPath === "/login"
            ? "Sign In | AmaanEstate"
            : "My Account | AmaanEstate";
        const heading =
          cleanPath === "/admin/login"
            ? "Editorial Sign In"
            : cleanPath === "/register"
            ? "Create Your Account"
            : cleanPath === "/account"
            ? "AMAAN ESTATE Account"
            : "Sign In to AMAAN ESTATE";
        const subtitle =
          cleanPath === "/account"
            ? "Loading your reader and account settings…"
            : "Loading AMAAN ESTATE authentication…";
        const html = await injectSpaRouteMetadata(templateHtml, {
          pathname: cleanPath,
          noIndex: true,
          robotsDirective: "noindex, nofollow",
          title: routeTitle,
          baseUrl,
          ssrRootHtml: buildAuthUtilityLoadingHtml(heading, subtitle),
        });
        return sendHtmlPage(req, res, 200, html);
      }

      const html = await injectSpaRouteMetadata(templateHtml, {
        pathname: cleanPath,
        noIndex: true,
        robotsDirective: "noindex, nofollow",
        title: "Search Archive | AmaanEstate",
        baseUrl,
        ssrMainHtml: `<section><h1>Search AMAAN ESTATE Archive</h1><p>Search international real estate research, market intelligence, and editorial reporting.</p></section>`,
      });
      return sendHtmlPage(req, res, 200, html);
    }

    // 6. Any other unknown route returns a real HTTP 404 without homepage canonical or JSON-LD
    setNoCacheSeoHeaders(res);
    return sendHtmlPage(
      req,
      res,
      404,
      injectNotFoundMetadata(templateHtml, {
        title: "Page Not Found (404) | AmaanEstate",
      })
    );
  } catch (err) {
    console.error("[SPA Route] Unexpected error serving", cleanPath, err);
    return sendHtmlPage(req, res, 200, templateHtml);
  }
});

async function listenWithRetry(
  httpServer: http.Server,
  port: number,
  host: string,
  maxAttempts = 10,
  retryDelayMs = 250
): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (err: NodeJS.ErrnoException) => {
          httpServer.off("listening", onListening);
          reject(err);
        };
        const onListening = () => {
          httpServer.off("error", onError);
          resolve();
        };
        httpServer.once("error", onError);
        httpServer.once("listening", onListening);
        httpServer.listen(port, host);
      });
      return;
    } catch (err: any) {
      if (err?.code === "EADDRINUSE" && attempt < maxAttempts) {
        console.warn(
          `[AMAAN ESTATE] Port ${port} busy (attempt ${attempt}/${maxAttempts}), retrying in ${retryDelayMs}ms...`
        );
        await new Promise((r) => setTimeout(r, retryDelayMs));
        continue;
      }
      throw err;
    }
  }
}

async function startServer() {
  const httpServer = http.createServer(app);
  httpServer.on("clientError", (err, socket) => {
    if ((err as any)?.code === "ECONNRESET" || !socket.writable) return;
    socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
  });

  app.use(
    express.static(path.join(process.cwd(), "public"), {
      setHeaders: (res, filePath) => {
        if (/\.avif$/i.test(filePath)) {
          res.setHeader("Content-Type", "image/avif");
        } else if (/\.webp$/i.test(filePath)) {
          res.setHeader("Content-Type", "image/webp");
        }
        if (/[/\\]images[/\\]hero[/\\]/i.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
        } else if (/[/\\](images|flags)[/\\]/i.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
        } else if (/favicon|apple-touch-icon|android-chrome/i.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
        }
      },
    })
  );

  if (process.env.NODE_ENV !== "production") {
    const vitePkg = "vite";
    const { createServer: createViteServer } = (await import(vitePkg)) as typeof import("vite");
    const disableHmr =
      process.env.DISABLE_HMR === "true" || Boolean(process.env.K_SERVICE);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ...(disableHmr ? { ws: false } : {}),
      },
      appType: "spa",
    });
    devViteServer = vite;
    if (disableHmr) {
      app.get("/@vite/client", async (req, res, next) => {
        try {
          const transformed = await vite.transformRequest("/@vite/client");
          if (!transformed?.code) return next();
          const code = transformed.code.replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
            "/* HMR WebSocket disabled in this environment */"
          );
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          return res.status(200).send(code);
        } catch {
          return next();
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (/\.avif$/i.test(filePath)) {
            res.setHeader("Content-Type", "image/avif");
          } else if (/\.webp$/i.test(filePath)) {
            res.setHeader("Content-Type", "image/webp");
          }
          if (/[/\\]assets[/\\]/i.test(filePath)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
          } else {
            res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
          }
        },
      })
    );
    app.get("*", (req, res) => {
      return res.status(404).type("text/plain").send("Not Found");
    });
  }

  const schedulerInterval = setInterval(() => {
    void runDueScheduledSocialPosts();
  }, 60_000);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(schedulerInterval);
    try {
      await Promise.allSettled([
        devViteServer ? devViteServer.close() : Promise.resolve(),
        new Promise<void>((resolve) => httpServer.close(() => resolve())),
      ]);
    } catch (err) {
      console.error(`[AMAAN ESTATE] Error during ${signal} shutdown:`, err);
    } finally {
      process.exit(0);
    }
  };

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));

  await listenWithRetry(httpServer, PORT, "0.0.0.0");
  httpServer.on("error", (err) => {
    console.error("[AMAAN ESTATE] HTTP server error:", err);
  });
  console.log(`[AMAAN ESTATE] Server running on http://0.0.0.0:${PORT}`);
}

if (!process.env.VERCEL && !process.env.DISABLE_SERVER_LISTEN) {
  process.on("unhandledRejection", (reason) => {
    console.error("[AMAAN ESTATE] Unhandled promise rejection:", reason);
  });
  startServer().catch((err) => {
    console.error("[AMAAN ESTATE] Fatal startup error:", err);
    process.exit(1);
  });
}

export default app;
