import crypto from "crypto";
import fs from "fs";
import type express from "express";
import { getSupabaseRuntime, sha256Hex, verifySocialAdminRequest } from "./socialCrypto";
import {
  CENTRAL_PARTNERSHIP_STATS_BASE,
  computePartnershipStats,
  ComputedPartnershipStats,
  resolvePartnershipStatsBaseConfig,
} from "./partnershipStatsConfig";

export type AdvertisingServiceType =
  | "featured_business"
  | "sponsored_article"
  | "featured_property"
  | "market_research"
  | "custom_partnership";

export type AdvertisingInquiryStatus =
  | "new"
  | "reviewing"
  | "quoted"
  | "accepted"
  | "declined"
  | "archived";

export interface AdvertisingInquiryRow {
  id: string;
  full_name: string;
  company_name: string;
  business_email: string;
  website_url: string | null;
  country: string;
  service_interest: AdvertisingServiceType;
  estimated_budget: string;
  campaign_details: string;
  status: AdvertisingInquiryStatus;
  quoted_amount: string;
  admin_notes: string;
  source_path: string;
  submission_fingerprint?: string | null;
  storage_mode?: "advertising_inquiries" | "contact_messages_fallback" | "local_demo";
  created_at: string;
  updated_at?: string;
}

const VALID_SERVICES = new Set<AdvertisingServiceType>([
  "featured_business",
  "sponsored_article",
  "featured_property",
  "market_research",
  "custom_partnership",
]);

const VALID_STATUSES = new Set<AdvertisingInquiryStatus>([
  "new",
  "reviewing",
  "quoted",
  "accepted",
  "declined",
  "archived",
]);

export const ADVERTISING_SERVICE_LABELS: Record<AdvertisingServiceType, string> = {
  featured_business: "Featured Business Promotion (Starting at $50)",
  sponsored_article: "Sponsored Article (Starting at $100)",
  featured_property: "Featured Property & Development Promotion (Starting at $50)",
  market_research: "Market Research Partnership (Starting at $150)",
  custom_partnership: "Multi-Service Commercial Campaign",
};

const LOCAL_DEMO_STORE_FILE = "/tmp/amaanestate_advertising_inquiries.json";
const RECENT_FINGERPRINTS = new Map<string, number>();
const IP_SUBMISSION_LOG = new Map<string, number[]>();
const DUPLICATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 10;
const STATS_CACHE_TTL_MS = 3 * 1000;

export type PublicPartnershipStats = ComputedPartnershipStats;

let cachedPartnershipStats: {
  data: PublicPartnershipStats;
  fetchedAt: number;
} | null = null;

function invalidatePartnershipStatsCache(): void {
  cachedPartnershipStats = null;
}

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function isMissingRelationOrColumn(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  return (
    bodyText.includes("42P01") ||
    bodyText.includes("42703") ||
    bodyText.includes("PGRST205") ||
    bodyText.includes("PGRST204") ||
    /does not exist/i.test(bodyText)
  );
}

function normalizeOptionalWebsiteUrl(raw?: string | null): { valid: boolean; value: string | null; error?: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { valid: true, value: null };
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { valid: false, value: null, error: "Website URL must use http:// or https://." };
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (candidate.length > 300) {
    return { valid: false, value: null, error: "Website URL must be 300 characters or fewer." };
  }
  try {
    const parsed = new URL(candidate);
    if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) {
      return { valid: false, value: null, error: "Please enter a valid website URL (e.g. https://company.com)." };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false, value: null, error: "Please enter a valid website URL (e.g. https://company.com)." };
  }
}

function buildSupabaseRestHeaders(
  sb: { anonKey: string; serviceRoleKey?: string },
  token: string,
  extra?: Record<string, string>
): Record<string, string> {
  if (token.startsWith("sb_secret_")) {
    return { apikey: token, ...(extra || {}) };
  }
  return {
    apikey: sb.anonKey,
    Authorization: `Bearer ${token}`,
    ...(extra || {}),
  };
}

function getClientIp(req: express.Request): string {
  const xff = (req.headers["x-forwarded-for"] || "").toString().split(",")[0].trim();
  return xff || req.ip || "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (IP_SUBMISSION_LOG.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    IP_SUBMISSION_LOG.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  IP_SUBMISSION_LOG.set(ip, timestamps);
  return false;
}

function cleanupRecentFingerprints(): void {
  const now = Date.now();
  for (const [key, ts] of RECENT_FINGERPRINTS.entries()) {
    if (now - ts > DUPLICATE_WINDOW_MS) {
      RECENT_FINGERPRINTS.delete(key);
    }
  }
}

function readLocalDemoInquiries(): AdvertisingInquiryRow[] {
  try {
    if (!fs.existsSync(LOCAL_DEMO_STORE_FILE)) return [];
    const raw = fs.readFileSync(LOCAL_DEMO_STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDemoInquiries(rows: AdvertisingInquiryRow[]): void {
  try {
    fs.writeFileSync(LOCAL_DEMO_STORE_FILE, JSON.stringify(rows, null, 2), "utf8");
  } catch {
    // Ignore read-only filesystem errors outside local dev
  }
}

function encodeFallbackContactMessage(row: Omit<AdvertisingInquiryRow, "id" | "created_at">): {
  name: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  admin_notes: string;
} {
  const serviceLabel = ADVERTISING_SERVICE_LABELS[row.service_interest] || row.service_interest;
  const metaJson = JSON.stringify({
    company_name: row.company_name,
    website_url: row.website_url,
    country: row.country,
    service_interest: row.service_interest,
    estimated_budget: row.estimated_budget,
    submission_fingerprint: row.submission_fingerprint || null,
  });
  const formattedBody = [
    `[AMAAN_AD_INQUIRY_V1]${metaJson}[/AMAAN_AD_INQUIRY_V1]`,
    `Company: ${row.company_name}`,
    `Country: ${row.country}`,
    row.website_url ? `Website: ${row.website_url}` : null,
    `Service: ${serviceLabel}`,
    `Estimated Budget: ${row.estimated_budget}`,
    "",
    "Campaign Details:",
    row.campaign_details,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return {
    name: row.full_name,
    email: row.business_email,
    subject: `Advertising Inquiry — ${serviceLabel}`,
    message: formattedBody,
    status: "unread",
    admin_notes: JSON.stringify({
      ad_status: "new",
      quoted_amount: "",
      notes: "",
    }),
  };
}

function mapContactStatusToAdStatus(contactStatus?: string): AdvertisingInquiryStatus {
  switch (contactStatus) {
    case "read":
      return "reviewing";
    case "replied":
      return "quoted";
    case "archived":
      return "archived";
    default:
      return "new";
  }
}

function mapAdStatusToContactStatus(adStatus: AdvertisingInquiryStatus): string {
  switch (adStatus) {
    case "reviewing":
      return "read";
    case "quoted":
    case "accepted":
      return "replied";
    case "declined":
    case "archived":
      return "archived";
    default:
      return "unread";
  }
}

function decodeFallbackContactRow(row: any): AdvertisingInquiryRow | null {
  const subject = String(row?.subject || "");
  const message = String(row?.message || "");
  const match = message.match(/\[AMAAN_AD_INQUIRY_V1\]([\s\S]*?)\[\/AMAAN_AD_INQUIRY_V1\]/);
  if (!match && !subject.startsWith("Advertising Inquiry —")) {
    return null;
  }

  let meta: Record<string, any> = {};
  if (match) {
    try {
      meta = JSON.parse(match[1]);
    } catch {
      meta = {};
    }
  }

  let adStatus: AdvertisingInquiryStatus = mapContactStatusToAdStatus(row?.status);
  let quotedAmount = "";
  let adminNotes = String(row?.admin_notes || "");
  if (adminNotes.trim().startsWith("{")) {
    try {
      const parsedNotes = JSON.parse(adminNotes);
      if (parsedNotes && typeof parsedNotes === "object") {
        if (VALID_STATUSES.has(parsedNotes.ad_status)) {
          adStatus = parsedNotes.ad_status;
        }
        quotedAmount = typeof parsedNotes.quoted_amount === "string" ? parsedNotes.quoted_amount : "";
        adminNotes = typeof parsedNotes.notes === "string" ? parsedNotes.notes : "";
      }
    } catch {
      // keep raw admin_notes
    }
  }
  if (String(row?.status || "").toLowerCase() === "archived") {
    adStatus = "archived";
  }

  const detailsMarker = "Campaign Details:\n";
  const detailsIdx = message.indexOf(detailsMarker);
  const campaignDetails =
    detailsIdx >= 0
      ? message.slice(detailsIdx + detailsMarker.length).trim()
      : message.replace(/\[AMAAN_AD_INQUIRY_V1\][\s\S]*?\[\/AMAAN_AD_INQUIRY_V1\]\s*/g, "").trim();

  const rawService = String(meta.service_interest || "custom_partnership") as AdvertisingServiceType;
  const serviceInterest: AdvertisingServiceType = VALID_SERVICES.has(rawService)
    ? rawService
    : "custom_partnership";

  return {
    id: String(row.id),
    full_name: String(row.name || ""),
    company_name: String(meta.company_name || "Organization"),
    business_email: String(row.email || ""),
    website_url: typeof meta.website_url === "string" ? meta.website_url : null,
    country: String(meta.country || ""),
    service_interest: serviceInterest,
    estimated_budget: String(meta.estimated_budget || "Custom / Flexible Scope"),
    campaign_details: campaignDetails,
    status: adStatus,
    quoted_amount: quotedAmount,
    admin_notes: adminNotes,
    source_path: "/advertise",
    submission_fingerprint:
      typeof meta.submission_fingerprint === "string" ? meta.submission_fingerprint : null,
    storage_mode: "contact_messages_fallback",
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export function registerAdvertisingRoutes(app: express.Express): void {
  // Public endpoint: central temporary starting counters + verified deduplicated commercial growth
  app.get("/api/public/partnership-stats", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (
      cachedPartnershipStats &&
      Date.now() - cachedPartnershipStats.fetchedAt < STATS_CACHE_TTL_MS
    ) {
      return res.json(cachedPartnershipStats.data);
    }

    const sb = getSupabaseRuntime();
    if (!sb) {
      const baseConfig = await resolvePartnershipStatsBaseConfig();
      const localInquiries = readLocalDemoInquiries();
      const stats = computePartnershipStats(
        {
          businessProfiles: [],
          dedicatedPartners: [],
          inquiries: localInquiries,
          dedicatedCampaigns: [],
          publishedArticles: [],
          promotedProperties: [],
        },
        baseConfig
      );
      return res.json(stats);
    }

    const token = sb.serviceRoleKey || sb.anonKey;
    const headers = buildSupabaseRestHeaders(sb, token);

    const safeFetchJson = async (pathQuery: string): Promise<any[] | null> => {
      try {
        const r = await fetch(`${sb.url}/rest/v1/${pathQuery}`, { headers });
        if (!r.ok) return null;
        const rows = await r.json().catch(() => null);
        return Array.isArray(rows) ? rows : null;
      } catch {
        return null;
      }
    };

    try {
      const baseConfig = await resolvePartnershipStatsBaseConfig(async () => {
        const rows = await safeFetchJson("site_settings?id=eq.1&select=*&limit=1");
        return rows?.[0] || null;
      });

      const nowIso = encodeURIComponent(new Date().toISOString());

      const [
        bpPrimary,
        bpFallback,
        partnerPrimary,
        partnerFallback,
        primaryInq,
        fbContactInq,
        dedicatedCampaigns,
        pubArticles,
        pubPromotedProperties,
      ] = await Promise.all([
        safeFetchJson("business_profiles?select=id,company_name,business_email,status&limit=500"),
        safeFetchJson("companies?select=id,name,company_name,email,status&limit=500"),
        safeFetchJson("business_partners?select=id,company_name,name,email,status&limit=500"),
        safeFetchJson("partners?select=id,company_name,name,email,status&limit=500"),
        safeFetchJson(
          "advertising_inquiries?select=id,full_name,company_name,business_email,service_interest,campaign_details,status,submission_fingerprint&limit=500"
        ),
        safeFetchJson(
          `contact_messages?subject=like.${encodeURIComponent(
            "Advertising Inquiry —*"
          )}&select=id,name,email,subject,message,status,admin_notes,created_at&limit=500`
        ),
        safeFetchJson("commercial_campaigns?select=*&limit=500"),
        safeFetchJson(
          `articles?status=eq.published&or=(published_at.is.null,published_at.lte.${nowIso})&select=id,title,slug,status,published_at,categories(slug),article_tags(tags(slug))&limit=500`
        ),
        safeFetchJson(
          "properties?publication_status=eq.published&select=id,title,slug,publication_status,listing_status,is_featured,source_name,brokerage_name,agent_email&limit=500"
        ),
      ]);

      const inquiries =
        primaryInq !== null
          ? primaryInq
          : (fbContactInq || [])
              .map(decodeFallbackContactRow)
              .filter((r): r is AdvertisingInquiryRow => r !== null);

      const stats = computePartnershipStats(
        {
          businessProfiles: bpPrimary || bpFallback || [],
          dedicatedPartners: partnerPrimary || partnerFallback || [],
          inquiries,
          dedicatedCampaigns: dedicatedCampaigns || [],
          publishedArticles: pubArticles || [],
          promotedProperties: pubPromotedProperties || [],
        },
        baseConfig
      );

      cachedPartnershipStats = { data: stats, fetchedAt: Date.now() };
      return res.json(stats);
    } catch (err) {
      console.error("[Partnership Stats] Query failure:", err);
      const fallbackBase = CENTRAL_PARTNERSHIP_STATS_BASE;
      return res.json({
        registeredCompanies: fallbackBase.registered_companies_base,
        businessPartners: fallbackBase.business_partners_base,
        activeCampaigns: fallbackBase.active_campaigns_base,
        showPlusSuffix: true,
        updatedAt: new Date().toISOString(),
      });
    }
  });

  // Public endpoint: submit a commercial advertising inquiry
  app.post("/api/advertising-inquiries", async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(ip)) {
        return res.status(429).json({
          success: false,
          error: "Too many inquiry submissions from this connection. Please try again in a few minutes.",
        });
      }

      const body = (req.body || {}) as Record<string, any>;
      const fullName = String(body.fullName || body.full_name || "").trim();
      const companyName = String(body.companyName || body.company_name || "").trim();
      const businessEmail = String(body.businessEmail || body.business_email || "")
        .trim()
        .toLowerCase();
      const country = String(body.country || "").trim();
      const serviceInterest = String(
        body.serviceInterest || body.service_interest || ""
      ).trim() as AdvertisingServiceType;
      const estimatedBudget = String(body.estimatedBudget || body.estimated_budget || "").trim();
      const campaignDetails = String(body.campaignDetails || body.campaign_details || "").trim();
      const sourcePath = String(body.sourcePath || "/advertise").trim().slice(0, 120) || "/advertise";
      const urlCheck = normalizeOptionalWebsiteUrl(body.websiteUrl ?? body.website_url);

      if (fullName.length < 2 || fullName.length > 120) {
        return res.status(400).json({
          success: false,
          error: "Please enter your full name (2 to 120 characters).",
        });
      }
      if (companyName.length < 2 || companyName.length > 160) {
        return res.status(400).json({
          success: false,
          error: "Please enter your company or organization name.",
        });
      }
      if (!EMAIL_REGEX.test(businessEmail) || businessEmail.length > 254) {
        return res.status(400).json({
          success: false,
          error: "Please enter a valid business email address.",
        });
      }
      if (!urlCheck.valid) {
        return res.status(400).json({
          success: false,
          error: urlCheck.error || "Please enter a valid website URL.",
        });
      }
      if (country.length < 2 || country.length > 100) {
        return res.status(400).json({
          success: false,
          error: "Please specify your country or target market region.",
        });
      }
      if (!VALID_SERVICES.has(serviceInterest)) {
        return res.status(400).json({
          success: false,
          error: "Please select a valid advertising service.",
        });
      }
      if (estimatedBudget.length < 2 || estimatedBudget.length > 80) {
        return res.status(400).json({
          success: false,
          error: "Please select an estimated budget range.",
        });
      }
      if (campaignDetails.length < 10 || campaignDetails.length > 4000) {
        return res.status(400).json({
          success: false,
          error: "Please provide campaign details (at least 10 characters).",
        });
      }

      const normalizedDetails = campaignDetails.replace(/\s+/g, " ").toLowerCase();
      const fingerprint = sha256Hex(`${businessEmail}|${serviceInterest}|${normalizedDetails}`);
      cleanupRecentFingerprints();

      const lastSubmittedAt = RECENT_FINGERPRINTS.get(fingerprint);
      if (lastSubmittedAt && Date.now() - lastSubmittedAt < DUPLICATE_WINDOW_MS) {
        return res.status(409).json({
          success: false,
          code: "DUPLICATE_INQUIRY",
          error:
            "This inquiry was already received moments ago. Our team reviews every submission and you do not need to resubmit.",
        });
      }

      const sb = getSupabaseRuntime();
      if (sb) {
        const dbToken = sb.serviceRoleKey || sb.anonKey;
        const headers = buildSupabaseRestHeaders(sb, dbToken, {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        });

        // Check database for recent identical inquiry when service role key is present
        if (sb.serviceRoleKey) {
          const cutoffIso = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
          const dupCheckRes = await fetch(
            `${sb.url}/rest/v1/advertising_inquiries?submission_fingerprint=eq.${encodeURIComponent(
              fingerprint
            )}&created_at=gte.${encodeURIComponent(cutoffIso)}&select=id&limit=1`,
            { headers: buildSupabaseRestHeaders(sb, sb.serviceRoleKey) }
          );
          if (dupCheckRes.ok) {
            const existing = (await dupCheckRes.json()) as Array<{ id: string }>;
            if (Array.isArray(existing) && existing.length > 0) {
              RECENT_FINGERPRINTS.set(fingerprint, Date.now());
              return res.status(409).json({
                success: false,
                code: "DUPLICATE_INQUIRY",
                error:
                  "This inquiry was already received moments ago. Our team reviews every submission and you do not need to resubmit.",
              });
            }
          }
        }

        const generatedId = crypto.randomUUID();
        const insertPayload = {
          id: generatedId,
          full_name: fullName,
          company_name: companyName,
          business_email: businessEmail,
          website_url: urlCheck.value,
          country,
          service_interest: serviceInterest,
          estimated_budget: estimatedBudget,
          campaign_details: campaignDetails,
          status: "new" as AdvertisingInquiryStatus,
          quoted_amount: "",
          admin_notes: "",
          source_path: sourcePath,
          submission_fingerprint: fingerprint,
        };

        let insertRes = await fetch(`${sb.url}/rest/v1/advertising_inquiries`, {
          method: "POST",
          headers,
          body: JSON.stringify(insertPayload),
        });
        let errText = insertRes.ok ? "" : await insertRes.text().catch(() => "");

        // If serviceRoleKey/return=representation hit RLS SELECT or JWT mismatch, retry with anonKey + return=minimal
        if (
          !insertRes.ok &&
          !isMissingRelationOrColumn(insertRes.status, errText) &&
          (insertRes.status === 401 || insertRes.status === 403 || errText.includes("42501"))
        ) {
          insertRes = await fetch(`${sb.url}/rest/v1/advertising_inquiries`, {
            method: "POST",
            headers: buildSupabaseRestHeaders(sb, sb.anonKey, {
              "Content-Type": "application/json",
              Prefer: "return=minimal",
            }),
            body: JSON.stringify(insertPayload),
          });
          errText = insertRes.ok ? "" : await insertRes.text().catch(() => "");
        }

        if (insertRes.ok) {
          const inserted = (await insertRes.json().catch(() => [])) as AdvertisingInquiryRow[];
          const saved = inserted?.[0] || {
            ...insertPayload,
            storage_mode: "advertising_inquiries" as const,
            created_at: new Date().toISOString(),
          };
          RECENT_FINGERPRINTS.set(fingerprint, Date.now());
          return res.status(201).json({
            success: true,
            schemaPending: false,
            storageMode: "advertising_inquiries",
            inquiry: saved,
          });
        }

        if (!isMissingRelationOrColumn(insertRes.status, errText)) {
          console.error("[Advertising Inquiries] Supabase insert error:", insertRes.status, errText);
          return res.status(500).json({
            success: false,
            error: "Unable to save your advertising inquiry right now. Please try again or email info@amaanestate.com.",
          });
        }

        // Graceful fallback into existing contact_messages table if new migration is not yet applied
        const fallbackPayload = {
          id: generatedId,
          ...encodeFallbackContactMessage(insertPayload),
        };
        let fallbackRes = await fetch(`${sb.url}/rest/v1/contact_messages`, {
          method: "POST",
          headers,
          body: JSON.stringify(fallbackPayload),
        });
        let fbErr = fallbackRes.ok ? "" : await fallbackRes.text().catch(() => "");

        // Retry with anonKey + Prefer: return=minimal (matches public INSERT RLS on contact_messages)
        if (!fallbackRes.ok) {
          fallbackRes = await fetch(`${sb.url}/rest/v1/contact_messages`, {
            method: "POST",
            headers: buildSupabaseRestHeaders(sb, sb.anonKey, {
              "Content-Type": "application/json",
              Prefer: "return=minimal",
            }),
            body: JSON.stringify(fallbackPayload),
          });
          fbErr = fallbackRes.ok ? "" : await fallbackRes.text().catch(() => "");
        }

        // Retry with minimal columns if status/admin_notes differ in older deployments
        if (!fallbackRes.ok && isMissingRelationOrColumn(fallbackRes.status, fbErr)) {
          fallbackRes = await fetch(`${sb.url}/rest/v1/contact_messages`, {
            method: "POST",
            headers: buildSupabaseRestHeaders(sb, sb.anonKey, {
              "Content-Type": "application/json",
              Prefer: "return=minimal",
            }),
            body: JSON.stringify({
              id: generatedId,
              name: fallbackPayload.name,
              email: fallbackPayload.email,
              subject: fallbackPayload.subject,
              message: fallbackPayload.message,
            }),
          });
          fbErr = fallbackRes.ok ? "" : await fallbackRes.text().catch(() => "");
        }

        if (!fallbackRes.ok) {
          console.error("[Advertising Inquiries] Fallback contact_messages insert failed:", fallbackRes.status, fbErr);
          return res.status(500).json({
            success: false,
            error: "Unable to save your advertising inquiry right now. Please email info@amaanestate.com directly.",
          });
        }

        const fallbackInserted = (await fallbackRes.json().catch(() => [])) as any[];
        const fallbackSaved = (fallbackInserted?.[0] && decodeFallbackContactRow(fallbackInserted[0])) || {
          ...insertPayload,
          storage_mode: "contact_messages_fallback" as const,
          created_at: new Date().toISOString(),
        };

        RECENT_FINGERPRINTS.set(fingerprint, Date.now());
        return res.status(201).json({
          success: true,
          schemaPending: true,
          storageMode: "contact_messages_fallback",
          inquiry: fallbackSaved,
        });
      }

      // Local-demo fallback only when Supabase environment variables are absent
      const existingRows = readLocalDemoInquiries();
      const recentLocal = existingRows.find(
        (r) =>
          r.submission_fingerprint === fingerprint &&
          Date.now() - new Date(r.created_at).getTime() < DUPLICATE_WINDOW_MS
      );
      if (recentLocal) {
        return res.status(409).json({
          success: false,
          code: "DUPLICATE_INQUIRY",
          error:
            "This inquiry was already received moments ago. Our team reviews every submission and you do not need to resubmit.",
        });
      }

      const now = new Date().toISOString();
      const localRow: AdvertisingInquiryRow = {
        id: `adv-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        full_name: fullName,
        company_name: companyName,
        business_email: businessEmail,
        website_url: urlCheck.value,
        country,
        service_interest: serviceInterest,
        estimated_budget: estimatedBudget,
        campaign_details: campaignDetails,
        status: "new",
        quoted_amount: "",
        admin_notes: "",
        source_path: sourcePath,
        submission_fingerprint: fingerprint,
        storage_mode: "local_demo",
        created_at: now,
        updated_at: now,
      };
      existingRows.unshift(localRow);
      writeLocalDemoInquiries(existingRows);
      RECENT_FINGERPRINTS.set(fingerprint, Date.now());

      return res.status(201).json({
        success: true,
        schemaPending: false,
        storageMode: "local_demo",
        inquiry: localRow,
      });
    } catch (err) {
      console.error("[Advertising Inquiries] Submission failure:", err);
      return res.status(500).json({
        success: false,
        error: "An unexpected error occurred while submitting your inquiry.",
      });
    }
  });

  // Admin/Editor endpoint: list advertising inquiries
  app.get("/api/advertising-inquiries", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const sb = getSupabaseRuntime();
    if (!sb) {
      return res.json({ inquiries: readLocalDemoInquiries(), schemaPending: false });
    }

    const dbToken = auth.admin.bearerToken || sb.serviceRoleKey;
    if (!dbToken) {
      return res.status(401).json({ error: "Authorization token is required." });
    }

    try {
      const primaryToken = sb.serviceRoleKey || dbToken;
      let headers = buildSupabaseRestHeaders(sb, primaryToken);

      let primaryRes = await fetch(
        `${sb.url}/rest/v1/advertising_inquiries?select=*&order=created_at.desc`,
        { headers }
      );
      if (
        !primaryRes.ok &&
        (primaryRes.status === 401 || primaryRes.status === 403) &&
        auth.admin.bearerToken &&
        primaryToken !== auth.admin.bearerToken
      ) {
        headers = buildSupabaseRestHeaders(sb, auth.admin.bearerToken);
        primaryRes = await fetch(
          `${sb.url}/rest/v1/advertising_inquiries?select=*&order=created_at.desc`,
          { headers }
        );
      }

      if (primaryRes.ok) {
        const rows = (await primaryRes.json()) as AdvertisingInquiryRow[];
        return res.json({
          inquiries: (rows || []).map((r) => ({ ...r, storage_mode: "advertising_inquiries" })),
          schemaPending: false,
        });
      }

      const errText = await primaryRes.text().catch(() => "");
      if (!isMissingRelationOrColumn(primaryRes.status, errText)) {
        return res.status(500).json({ error: "Unable to load advertising inquiries from Supabase." });
      }

      // Read fallback advertising inquiries from contact_messages when migration is pending
      const fbRes = await fetch(
        `${sb.url}/rest/v1/contact_messages?subject=like.${encodeURIComponent(
          "Advertising Inquiry —*"
        )}&select=*&order=created_at.desc`,
        { headers }
      );

      if (!fbRes.ok) {
        return res.json({ inquiries: [], schemaPending: true });
      }

      const contactRows = (await fbRes.json()) as any[];
      const decoded = (contactRows || [])
        .map(decodeFallbackContactRow)
        .filter((item): item is AdvertisingInquiryRow => item !== null);

      return res.json({ inquiries: decoded, schemaPending: true });
    } catch (err) {
      console.error("[Advertising Inquiries] Admin fetch error:", err);
      return res.status(500).json({ error: "Failed to load advertising inquiries." });
    }
  });

  // Admin/Editor endpoint: update status, quoted amount, or internal notes
  app.patch("/api/advertising-inquiries/:id", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const id = String(req.params.id || "").trim();
    if (!id) {
      return res.status(400).json({ error: "Inquiry ID is required." });
    }

    const body = (req.body || {}) as Record<string, any>;
    const updates: Record<string, any> = {};

    if (body.status !== undefined) {
      const nextStatus = String(body.status).trim() as AdvertisingInquiryStatus;
      if (!VALID_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: "Invalid inquiry status." });
      }
      updates.status = nextStatus;
    }
    if (body.admin_notes !== undefined || body.adminNotes !== undefined) {
      updates.admin_notes = String(body.admin_notes ?? body.adminNotes ?? "").slice(0, 4000);
    }
    if (body.quoted_amount !== undefined || body.quotedAmount !== undefined) {
      updates.quoted_amount = String(body.quoted_amount ?? body.quotedAmount ?? "").slice(0, 120);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid update fields supplied." });
    }

    const sb = getSupabaseRuntime();
    if (!sb) {
      const rows = readLocalDemoInquiries();
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return res.status(404).json({ error: "Inquiry not found." });
      rows[idx] = { ...rows[idx], ...updates, updated_at: new Date().toISOString() };
      writeLocalDemoInquiries(rows);
      return res.json({ success: true, inquiry: rows[idx], schemaPending: false });
    }

    const dbToken = auth.admin.bearerToken || sb.serviceRoleKey;
    if (!dbToken) {
      return res.status(401).json({ error: "Authorization token is required." });
    }

    let headers = buildSupabaseRestHeaders(sb, sb.serviceRoleKey || dbToken, {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    });

    const primaryPatchPayload = {
      ...updates,
      ...(auth.admin.userId && /^[0-9a-f-]{36}$/i.test(auth.admin.userId)
        ? { reviewed_by: auth.admin.userId, reviewed_at: new Date().toISOString() }
        : {}),
    };

    let primaryRes = await fetch(
      `${sb.url}/rest/v1/advertising_inquiries?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify(primaryPatchPayload),
      }
    );
    if (
      !primaryRes.ok &&
      (primaryRes.status === 401 || primaryRes.status === 403) &&
      auth.admin.bearerToken &&
      sb.serviceRoleKey
    ) {
      headers = buildSupabaseRestHeaders(sb, auth.admin.bearerToken, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      });
      primaryRes = await fetch(
        `${sb.url}/rest/v1/advertising_inquiries?id=eq.${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify(primaryPatchPayload),
        }
      );
    }

    if (primaryRes.ok) {
      const rows = (await primaryRes.json()) as AdvertisingInquiryRow[];
      if (!rows || rows.length === 0) {
        return res.status(404).json({ error: "Advertising inquiry not found." });
      }
      invalidatePartnershipStatsCache();
      return res.json({ success: true, inquiry: rows[0], schemaPending: false });
    }

    const errText = await primaryRes.text().catch(() => "");
    if (!isMissingRelationOrColumn(primaryRes.status, errText)) {
      return res.status(500).json({ error: "Unable to update advertising inquiry." });
    }

    // Update fallback record in contact_messages if table migration is pending
    const existingRes = await fetch(
      `${sb.url}/rest/v1/contact_messages?id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
      { headers }
    );
    if (!existingRes.ok) {
      return res.status(404).json({ error: "Advertising inquiry not found." });
    }
    const existingRows = (await existingRes.json()) as any[];
    const current = existingRows?.[0] ? decodeFallbackContactRow(existingRows[0]) : null;
    if (!current) {
      return res.status(404).json({ error: "Advertising inquiry not found." });
    }

    const mergedStatus: AdvertisingInquiryStatus = updates.status || current.status;
    const mergedQuoted = updates.quoted_amount ?? current.quoted_amount ?? "";
    const mergedNotes = updates.admin_notes ?? current.admin_notes ?? "";

    const fbUpdateRes = await fetch(
      `${sb.url}/rest/v1/contact_messages?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: mapAdStatusToContactStatus(mergedStatus),
          admin_notes: JSON.stringify({
            ad_status: mergedStatus,
            quoted_amount: mergedQuoted,
            notes: mergedNotes,
          }),
        }),
      }
    );

    if (!fbUpdateRes.ok) {
      return res.status(500).json({ error: "Unable to update advertising inquiry." });
    }

    const fbUpdated = (await fbUpdateRes.json()) as any[];
    invalidatePartnershipStatsCache();
    return res.json({
      success: true,
      inquiry: decodeFallbackContactRow(fbUpdated?.[0]) || {
        ...current,
        status: mergedStatus,
        quoted_amount: mergedQuoted,
        admin_notes: mergedNotes,
      },
      schemaPending: true,
    });
  });

  // Admin-only endpoint: delete an inquiry
  app.delete("/api/advertising-inquiries/:id", async (req, res) => {
    const auth = await verifySocialAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }
    if (auth.admin.role !== "admin" && auth.admin.role !== "local-demo") {
      return res.status(403).json({ error: "Only administrators can delete advertising inquiries." });
    }

    const id = String(req.params.id || "").trim();
    if (!id) {
      return res.status(400).json({ error: "Inquiry ID is required." });
    }

    const sb = getSupabaseRuntime();
    if (!sb) {
      const rows = readLocalDemoInquiries().filter((r) => r.id !== id);
      writeLocalDemoInquiries(rows);
      return res.json({ success: true, schemaPending: false });
    }

    const dbToken = auth.admin.bearerToken || sb.serviceRoleKey;
    if (!dbToken) {
      return res.status(401).json({ error: "Authorization token is required." });
    }

    let headers = buildSupabaseRestHeaders(sb, sb.serviceRoleKey || dbToken);

    let primaryDel = await fetch(
      `${sb.url}/rest/v1/advertising_inquiries?id=eq.${encodeURIComponent(id)}`,
      { method: "DELETE", headers }
    );
    if (
      !primaryDel.ok &&
      (primaryDel.status === 401 || primaryDel.status === 403) &&
      auth.admin.bearerToken &&
      sb.serviceRoleKey
    ) {
      headers = buildSupabaseRestHeaders(sb, auth.admin.bearerToken);
      primaryDel = await fetch(
        `${sb.url}/rest/v1/advertising_inquiries?id=eq.${encodeURIComponent(id)}`,
        { method: "DELETE", headers }
      );
    }

    if (primaryDel.ok) {
      invalidatePartnershipStatsCache();
      return res.json({ success: true, schemaPending: false });
    }

    const errText = await primaryDel.text().catch(() => "");
    if (!isMissingRelationOrColumn(primaryDel.status, errText)) {
      return res.status(500).json({ error: "Unable to delete advertising inquiry." });
    }

    const fbDel = await fetch(
      `${sb.url}/rest/v1/contact_messages?id=eq.${encodeURIComponent(id)}&subject=like.${encodeURIComponent(
        "Advertising Inquiry —*"
      )}`,
      { method: "DELETE", headers }
    );
    if (!fbDel.ok) {
      return res.status(500).json({ error: "Unable to delete advertising inquiry." });
    }
    invalidatePartnershipStatsCache();
    return res.json({ success: true, schemaPending: true });
  });
}
