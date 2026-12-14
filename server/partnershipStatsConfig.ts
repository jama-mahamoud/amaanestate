export interface PartnershipStatsBaseConfig {
  registered_companies_base: number;
  business_partners_base: number;
  active_campaigns_base: number;
}

/**
 * Central configuration for temporary starting counters on the AMAAN ESTATE homepage.
 * Displayed Counter = Temporary Starting Value + Qualifying Real Database Records.
 */
export const CENTRAL_PARTNERSHIP_STATS_BASE: PartnershipStatsBaseConfig = {
  registered_companies_base: 1000,
  business_partners_base: 200,
  active_campaigns_base: 130,
};

function parseSafeNonNegativeInt(raw: unknown, fallback: number): number {
  if (raw === null || raw === undefined || raw === "") return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}

export async function resolvePartnershipStatsBaseConfig(
  fetchSiteSettings?: () => Promise<Record<string, any> | null>
): Promise<PartnershipStatsBaseConfig> {
  let base: PartnershipStatsBaseConfig = { ...CENTRAL_PARTNERSHIP_STATS_BASE };

  // 1. Optional central database override from site_settings (if configured)
  if (fetchSiteSettings) {
    try {
      const settings = await fetchSiteSettings();
      if (settings && typeof settings === "object") {
        const nested =
          settings.partnership_stats_base && typeof settings.partnership_stats_base === "object"
            ? settings.partnership_stats_base
            : null;

        base = {
          registered_companies_base: parseSafeNonNegativeInt(
            nested?.registered_companies_base ?? settings.registered_companies_base,
            base.registered_companies_base
          ),
          business_partners_base: parseSafeNonNegativeInt(
            nested?.business_partners_base ?? settings.business_partners_base,
            base.business_partners_base
          ),
          active_campaigns_base: parseSafeNonNegativeInt(
            nested?.active_campaigns_base ?? settings.active_campaigns_base,
            base.active_campaigns_base
          ),
        };
      }
    } catch {
      // Keep default central config if site_settings has no counter overrides
    }
  }

  // 2. Optional environment variable overrides for deployment-level tuning
  base = {
    registered_companies_base: parseSafeNonNegativeInt(
      process.env.PARTNERSHIP_STATS_REGISTERED_COMPANIES_BASE,
      base.registered_companies_base
    ),
    business_partners_base: parseSafeNonNegativeInt(
      process.env.PARTNERSHIP_STATS_BUSINESS_PARTNERS_BASE,
      base.business_partners_base
    ),
    active_campaigns_base: parseSafeNonNegativeInt(
      process.env.PARTNERSHIP_STATS_ACTIVE_CAMPAIGNS_BASE,
      base.active_campaigns_base
    ),
  };

  return base;
}

export function isTestOrDemoRecord(fields: Array<string | null | undefined>): boolean {
  const combined = fields
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ")
    .toLowerCase();
  if (!combined) return false;
  return (
    combined.includes("@amaanestate-test.invalid") ||
    combined.includes("@example.") ||
    combined.includes("e2e-") ||
    combined.includes("e2e verification") ||
    combined.includes("e2e simplified") ||
    combined.includes("verification tester") ||
    combined.includes("ui test corp") ||
    combined.includes("safe to delete") ||
    combined.includes("showcase_sample") ||
    combined.includes("local_demo")
  );
}

export function normalizeCompanyIdentity(
  companyName?: string | null,
  email?: string | null,
  fallbackId?: string | null
): string | null {
  const cleanName = String(companyName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (cleanName && cleanName !== "organization" && cleanName !== "—") {
    return `name:${cleanName}`;
  }
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (cleanEmail) {
    return `email:${cleanEmail}`;
  }
  const cleanId = String(fallbackId || "").trim();
  return cleanId ? `id:${cleanId}` : null;
}

function isCampaignWithinActiveWindow(
  row: Record<string, any>,
  nowMs: number
): boolean {
  const startsRaw = row.starts_at || row.start_date || null;
  if (startsRaw) {
    const startMs = Date.parse(String(startsRaw));
    if (!Number.isNaN(startMs) && startMs > nowMs) return false;
  }
  const endsRaw = row.ends_at || row.end_date || row.expires_at || null;
  if (endsRaw) {
    const endMs = Date.parse(String(endsRaw));
    if (!Number.isNaN(endMs) && endMs <= nowMs) return false;
  }
  return true;
}

export interface PartnershipStatsSourcesInput {
  businessProfiles: Array<Record<string, any>>;
  dedicatedPartners: Array<Record<string, any>>;
  inquiries: Array<{
    id: string;
    full_name?: string | null;
    company_name?: string | null;
    business_email?: string | null;
    service_interest?: string | null;
    campaign_details?: string | null;
    status?: string | null;
    submission_fingerprint?: string | null;
    starts_at?: string | null;
    ends_at?: string | null;
  }>;
  dedicatedCampaigns: Array<Record<string, any>>;
  publishedArticles: Array<Record<string, any>>;
  promotedProperties: Array<Record<string, any>>;
  now?: Date;
}

export interface ComputedPartnershipStats {
  registeredCompanies: number;
  businessPartners: number;
  activeCampaigns: number;
  showPlusSuffix: boolean;
  updatedAt: string;
}

const APPROVED_COMPANY_STATUSES = new Set(["approved", "active", "verified"]);
const APPROVED_PARTNER_STATUSES = new Set(["approved", "active", "verified"]);
const ACTIVE_CAMPAIGN_STATUSES = new Set(["active", "approved", "published", "accepted"]);
const SPONSOR_SLUGS = new Set([
  "sponsored",
  "sponsored-content",
  "sponsored-article",
  "paid-partnership",
]);
const ACTIVE_PROPERTY_LISTING_STATUSES = new Set(["available", "pending", "under_contract"]);

export function computePartnershipStats(
  input: PartnershipStatsSourcesInput,
  baseConfig: PartnershipStatsBaseConfig
): ComputedPartnershipStats {
  const now = input.now || new Date();
  const nowMs = now.getTime();

  // 1. Registered Companies (deduplicated across business_profiles/companies, accepted featured_business inquiries, and promoted brokerages)
  const registeredCompanyKeys = new Set<string>();

  for (const row of input.businessProfiles) {
    const status = String(row?.status || "").trim().toLowerCase();
    if (!APPROVED_COMPANY_STATUSES.has(status)) continue;
    if (isTestOrDemoRecord([row?.company_name, row?.name, row?.business_email, row?.email])) {
      continue;
    }
    const key = normalizeCompanyIdentity(
      row?.company_name || row?.name,
      row?.business_email || row?.email,
      row?.id
    );
    if (key) registeredCompanyKeys.add(key);
  }

  for (const inq of input.inquiries) {
    const status = String(inq?.status || "").trim().toLowerCase();
    if (status !== "accepted") continue;
    if (isTestOrDemoRecord([inq?.full_name, inq?.company_name, inq?.business_email, inq?.campaign_details])) {
      continue;
    }
    if (String(inq?.service_interest || "").trim().toLowerCase() === "featured_business") {
      const key = normalizeCompanyIdentity(inq.company_name, inq.business_email, inq.id);
      if (key) registeredCompanyKeys.add(key);
    }
  }

  for (const prop of input.promotedProperties) {
    const pubStatus = String(prop?.publication_status || "published").trim().toLowerCase();
    const listStatus = String(prop?.listing_status || "available").trim().toLowerCase();
    const src = String(prop?.source_name || "").trim().toLowerCase();
    if (pubStatus !== "published") continue;
    if (!ACTIVE_PROPERTY_LISTING_STATUSES.has(listStatus)) continue;
    if (!["commercial_promotion", "sponsored_project"].includes(src)) continue;
    if (isTestOrDemoRecord([prop?.title, prop?.brokerage_name, prop?.agent_email, src])) continue;
    const key = normalizeCompanyIdentity(prop?.brokerage_name, prop?.agent_email, null);
    if (key) registeredCompanyKeys.add(key);
  }

  // 2. Business Partners (deduplicated across dedicated partners/business_partners and accepted commercial inquiries)
  const businessPartnerKeys = new Set<string>();

  for (const row of input.dedicatedPartners) {
    const status = String(row?.status || "").trim().toLowerCase();
    if (!APPROVED_PARTNER_STATUSES.has(status)) continue;
    if (isTestOrDemoRecord([row?.company_name, row?.name, row?.email])) continue;
    const key = normalizeCompanyIdentity(row?.company_name || row?.name, row?.email, row?.id);
    if (key) businessPartnerKeys.add(key);
  }

  for (const inq of input.inquiries) {
    const status = String(inq?.status || "").trim().toLowerCase();
    if (status !== "accepted") continue;
    if (isTestOrDemoRecord([inq?.full_name, inq?.company_name, inq?.business_email, inq?.campaign_details])) {
      continue;
    }
    const key = normalizeCompanyIdentity(inq.company_name, inq.business_email, inq.id);
    if (key) businessPartnerKeys.add(key);
  }

  // 3. Active Campaigns (deduplicated across accepted commercial campaigns, dedicated commercial_campaigns, published sponsored articles, and active promoted properties)
  const activeCampaignKeys = new Set<string>();

  for (const inq of input.inquiries) {
    const status = String(inq?.status || "").trim().toLowerCase();
    if (status !== "accepted") continue;
    if (!isCampaignWithinActiveWindow(inq, nowMs)) continue;
    if (isTestOrDemoRecord([inq?.full_name, inq?.company_name, inq?.business_email, inq?.campaign_details])) {
      continue;
    }
    const fp = String(inq.submission_fingerprint || "").trim();
    const key = fp ? `inq-fp:${fp}` : `inq-id:${inq.id}`;
    activeCampaignKeys.add(key);
  }

  for (const camp of input.dedicatedCampaigns) {
    const status = String(camp?.status || "").trim().toLowerCase();
    if (!ACTIVE_CAMPAIGN_STATUSES.has(status)) continue;
    if (!isCampaignWithinActiveWindow(camp, nowMs)) continue;
    if (isTestOrDemoRecord([camp?.title, camp?.company_name])) continue;
    const key = camp?.id ? `camp-id:${camp.id}` : `camp-title:${String(camp?.title || "").trim().toLowerCase()}`;
    if (key) activeCampaignKeys.add(key);
  }

  for (const art of input.publishedArticles) {
    const status = String(art?.status || "published").trim().toLowerCase();
    if (status !== "published") continue;
    if (art?.published_at) {
      const pubMs = Date.parse(String(art.published_at));
      if (!Number.isNaN(pubMs) && pubMs > nowMs) continue;
    }
    if (isTestOrDemoRecord([art?.title, art?.slug])) continue;
    const cat = Array.isArray(art.categories) ? art.categories[0] : art.categories;
    const catSlug = String(cat?.slug || "").trim().toLowerCase();
    const tagRows = Array.isArray(art.article_tags) ? art.article_tags : [];
    const hasSponsorTag = tagRows.some((t: any) =>
      SPONSOR_SLUGS.has(String(t?.tags?.slug || "").trim().toLowerCase())
    );
    if (SPONSOR_SLUGS.has(catSlug) || hasSponsorTag) {
      activeCampaignKeys.add(`art:${art.id || art.slug}`);
    }
  }

  for (const prop of input.promotedProperties) {
    const pubStatus = String(prop?.publication_status || "published").trim().toLowerCase();
    const listStatus = String(prop?.listing_status || "available").trim().toLowerCase();
    const src = String(prop?.source_name || "").trim().toLowerCase();
    if (pubStatus !== "published") continue;
    if (!ACTIVE_PROPERTY_LISTING_STATUSES.has(listStatus)) continue;
    if (!prop?.is_featured) continue;
    if (!["commercial_promotion", "sponsored_project"].includes(src)) continue;
    if (isTestOrDemoRecord([prop?.title, src])) continue;
    activeCampaignKeys.add(`prop:${prop.id || prop.slug}`);
  }

  return {
    registeredCompanies: baseConfig.registered_companies_base + registeredCompanyKeys.size,
    businessPartners: baseConfig.business_partners_base + businessPartnerKeys.size,
    activeCampaigns: baseConfig.active_campaigns_base + activeCampaignKeys.size,
    showPlusSuffix: true,
    updatedAt: now.toISOString(),
  };
}
