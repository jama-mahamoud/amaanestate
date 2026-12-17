import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  Article,
  GlobalMarketComparisonReport,
  GlobalMarketReport,
  SocialAnalyticsOverview,
  SocialConnectionInfo,
  SocialConnectionsOverview,
  SocialPlatform,
  SocialPostRecord,
  SocialPublishLog,
  SocialSourceItem,
  SocialSourceType,
} from '../types';
import {
  formatMarketCurrency,
  formatMarketTrend,
  resolveCityMarketBasis,
  resolveComparisonCanonicalUrl,
  resolveComparisonSocialImageMetadata,
  resolveMarketSocialImageMetadata,
  resolveReportCanonicalUrl,
  slugifyMarketSegment,
} from '../lib/globalMarkets';

const CANONICAL_ORIGIN = 'https://www.amaanestate.com';
export const GA4_MEASUREMENT_ID = 'G-F9LW304JWK';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
  }
  return headers;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const response = await fetch(url, {
    ...init,
    headers: {
      ...authHeaders,
      ...(init?.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.error || `Request failed (${response.status})`) as Error & {
      code?: string;
      status?: number;
      callbackUrls?: any;
    };
    err.code = data?.code;
    err.status = response.status;
    err.callbackUrls = data?.callbackUrls;
    throw err;
  }
  return data as T;
}

export function buildSocialUtmUrl(
  canonicalUrl: string,
  params: {
    platform: SocialPlatform;
    utmCampaign: string;
    utmContent?: string;
    utmMedium?: string;
  }
): string {
  try {
    const u = new URL(canonicalUrl.startsWith('http') ? canonicalUrl : `${CANONICAL_ORIGIN}${canonicalUrl}`);
    u.searchParams.set('utm_source', params.platform);
    u.searchParams.set('utm_medium', params.utmMedium || 'social');
    if (params.utmCampaign) u.searchParams.set('utm_campaign', params.utmCampaign);
    if (params.utmContent) u.searchParams.set('utm_content', params.utmContent);
    return u.toString();
  } catch {
    return canonicalUrl;
  }
}

export function buildLocalSourceCatalog(params: {
  articles: Article[];
  globalMarkets: GlobalMarketReport[];
  comparisons: GlobalMarketComparisonReport[];
}): SocialSourceItem[] {
  const items: SocialSourceItem[] = [];

  for (const art of params.articles) {
    const plainBody = (art.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const rawImg = art.og_image || art.featured_image || null;
    const imageUrl =
      rawImg && rawImg.startsWith('/') && !rawImg.startsWith('//')
        ? `${CANONICAL_ORIGIN}${rawImg}`
        : rawImg;
    items.push({
      sourceType: 'article',
      id: art.id,
      slug: art.slug,
      title: art.title,
      status: art.status,
      categoryOrRegion: art.category?.name || 'Editorial',
      summary: art.excerpt || plainBody.slice(0, 220),
      plainBody: plainBody.slice(0, 9000),
      verifiedMetrics: [],
      canonicalUrl: `${CANONICAL_ORIGIN}/articles/${encodeURIComponent(art.slug)}`,
      imageUrl,
      imageAlt: art.featured_image_alt || art.title,
      updatedAt: art.updated_at || art.published_at || art.created_at || null,
      publishedAt: art.published_at || null,
      contentHash: `${art.title}|${art.updated_at || ''}|${plainBody.length}`,
    });
  }

  for (const m of params.globalMarkets) {
    const metrics: string[] = [];
    if (m.avg_sale_price !== null && m.avg_sale_price !== undefined) {
      metrics.push(`Average Sale Price: ${formatMarketCurrency(m.avg_sale_price, m.currency)}`);
    }
    if (m.avg_monthly_rent !== null && m.avg_monthly_rent !== undefined) {
      metrics.push(`Average Monthly Rent: ${formatMarketCurrency(m.avg_monthly_rent, m.currency)}/mo`);
    }
    if (m.property_price_trend_pct !== null && m.property_price_trend_pct !== undefined) {
      metrics.push(`Price Trend: ${formatMarketTrend(m.property_price_trend_pct, m.property_price_trend_dir)}`);
    }
    if (m.data_period) metrics.push(`Period: ${m.data_period}`);
    if (m.data_source_name) metrics.push(`Source: ${m.data_source_name}`);

    const socialMeta = resolveMarketSocialImageMetadata({ report: m, fallbackTitle: m.title });
    items.push({
      sourceType: 'market_report',
      id: m.id,
      slug: m.slug,
      title: m.title,
      status: m.status,
      categoryOrRegion: m.city_name ? `${m.city_name}, ${m.country_name}` : m.country_name,
      summary: m.market_overview || m.seo_description || '',
      plainBody: [m.market_overview, m.market_analysis, m.investment_insights]
        .filter(Boolean)
        .join('\n\n'),
      verifiedMetrics: metrics,
      canonicalUrl: resolveReportCanonicalUrl(m, params.globalMarkets, CANONICAL_ORIGIN),
      imageUrl: socialMeta.image || m.social_image || m.cover_image || null,
      imageAlt: socialMeta.imageAlt || m.social_image_alt || m.cover_image_alt || m.title,
      updatedAt: m.updated_at || m.published_at || m.created_at || null,
      publishedAt: m.published_at || null,
      contentHash: `${m.title}|${m.updated_at || ''}|${metrics.join(';')}`,
    });
  }

  for (const cmp of params.comparisons) {
    const metrics: string[] = [];
    for (const c of [cmp.city_a, cmp.city_b]) {
      const basis = resolveCityMarketBasis(c);
      const benchmark = c.benchmark_sale_price;
      const sale = c.median_sale_price ?? c.avg_sale_price;
      const rent = c.median_monthly_rent ?? c.avg_monthly_rent;
      const saleLabel = c.median_sale_price != null ? basis.saleMedianLabel : basis.saleAvgLabel;
      const rentLabel = c.median_monthly_rent != null ? basis.rentMedianLabel : basis.rentAvgLabel;
      const prefix = `${c.city_name}, ${c.country_name}`;
      if (benchmark !== null && benchmark !== undefined) {
        metrics.push(`${prefix} ${basis.saleBenchmarkLabel}: ${formatMarketCurrency(benchmark, c.currency)}`);
      }
      if (sale !== null && sale !== undefined) {
        metrics.push(`${prefix} ${saleLabel}: ${formatMarketCurrency(sale, c.currency)}`);
      }
      if (rent !== null && rent !== undefined) {
        metrics.push(`${prefix} ${rentLabel}: ${formatMarketCurrency(rent, c.currency)}/mo`);
      }
      if (c.property_price_trend_pct !== null && c.property_price_trend_pct !== undefined) {
        metrics.push(`${prefix} Trend: ${formatMarketTrend(c.property_price_trend_pct, c.property_price_trend_dir)}`);
      }
      if (c.data_source_name) {
        metrics.push(`${prefix} Source: ${c.data_source_name}`);
      }
    }
    const socialMeta = resolveComparisonSocialImageMetadata({ comparison: cmp });
    items.push({
      sourceType: 'comparison',
      id: cmp.id,
      slug: cmp.slug,
      title: cmp.title,
      status: cmp.status,
      categoryOrRegion: `${cmp.city_a.city_name} vs ${cmp.city_b.city_name}`,
      summary: cmp.short_intro || '',
      plainBody: [
        cmp.short_intro,
        `${cmp.city_a.city_name}: ${cmp.city_a.market_overview} ${cmp.city_a.market_analysis}`,
        `${cmp.city_b.city_name}: ${cmp.city_b.market_overview} ${cmp.city_b.market_analysis}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      verifiedMetrics: metrics,
      canonicalUrl: resolveComparisonCanonicalUrl(cmp, CANONICAL_ORIGIN),
      imageUrl: socialMeta.image || cmp.social_image || cmp.city_a.image_url || null,
      imageAlt: socialMeta.imageAlt || cmp.social_image_alt || `${cmp.city_a.city_name} vs ${cmp.city_b.city_name}`,
      updatedAt: cmp.updated_at || cmp.published_at || cmp.created_at || null,
      publishedAt: cmp.published_at || null,
      contentHash: `${cmp.title}|${cmp.updated_at || ''}|${metrics.join(';')}`,
    });
  }

  return items;
}

export async function fetchSocialConnections(): Promise<SocialConnectionsOverview> {
  return requestJson('/api/social/connections');
}

export async function fetchLinkedInOAuthUrl(scopeMode: 'publish' | 'basic' = 'publish'): Promise<{
  url: string;
  redirectUri: string;
  scope: string;
}> {
  return requestJson(`/api/social/oauth/linkedin/url?scopeMode=${scopeMode}`);
}

export async function fetchFacebookOAuthUrl(): Promise<{
  url: string;
  redirectUri: string;
}> {
  return requestJson('/api/social/oauth/facebook/url');
}

export async function checkSocialConnection(platform: SocialPlatform): Promise<{
  connection: SocialConnectionInfo;
  verified: boolean;
  message?: string;
}> {
  return requestJson(`/api/social/connections/${encodeURIComponent(platform)}/check`, {
    method: 'POST',
  });
}

export async function disconnectSocialPlatform(platform: SocialPlatform): Promise<{
  success: boolean;
  connection: SocialConnectionInfo;
}> {
  return requestJson(`/api/social/connections/${encodeURIComponent(platform)}/disconnect`, {
    method: 'POST',
  });
}

export async function fetchSocialSources(): Promise<{ sources: SocialSourceItem[] }> {
  return requestJson('/api/social/sources');
}

export interface GeneratedSocialVariantDraft {
  platform: SocialPlatform;
  enabled: boolean;
  headline: string;
  body: string;
  shortDescription: string;
  verifiedFacts: string[];
  hashtags: string[];
  cta: string;
  suggestedImageDescription?: string;
  canonicalUrl?: string;
  targetUrl: string;
  imageUrl: string | null;
  imageAlt: string;
}

export async function generateSocialDraftWithGemini(payload: {
  sourceType: SocialSourceType;
  sourceId: string;
  platforms: SocialPlatform[];
  sourceSnapshot?: SocialSourceItem;
}): Promise<{
  source: SocialSourceItem;
  campaign: {
    utm_medium: string;
    utm_campaign: string;
    utm_content: string;
    ga4MeasurementId: string;
  };
  variants: GeneratedSocialVariantDraft[];
}> {
  return requestJson('/api/social/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSocialPosts(): Promise<{
  posts: SocialPostRecord[];
  logs: SocialPublishLog[];
  schemaPending: boolean;
}> {
  return requestJson('/api/social/posts');
}

export async function saveSocialPost(payload: {
  id?: string;
  sourceType: SocialSourceType;
  sourceId: string;
  sourceSlug: string;
  sourceTitle: string;
  sourceUrl: string;
  sourceUpdatedAt?: string | null;
  sourceContentHash?: string | null;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
  timezone?: string;
  approved?: boolean;
  status?: SocialPostRecord['status'];
  variants: Array<{
    id?: string;
    platform: SocialPlatform;
    enabled: boolean;
    headline: string;
    body: string;
    shortDescription: string;
    verifiedFacts: string[];
    hashtags: string[];
    cta: string;
    targetUrl: string;
    imageUrl?: string | null;
    imageAlt?: string | null;
  }>;
}): Promise<{ post: SocialPostRecord; schemaPending: boolean }> {
  return requestJson('/api/social/posts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSocialPostStatus(
  postId: string,
  status: SocialPostRecord['status']
): Promise<{ post: SocialPostRecord; schemaPending: boolean }> {
  return requestJson(`/api/social/posts/${encodeURIComponent(postId)}/status`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export async function scheduleSocialPost(
  postId: string,
  payload: { approved: boolean; scheduledFor: string; timezone: string }
): Promise<{ post: SocialPostRecord; schemaPending: boolean }> {
  return requestJson(`/api/social/posts/${encodeURIComponent(postId)}/schedule`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function cancelScheduledSocialPost(
  postId: string
): Promise<{ post: SocialPostRecord; schemaPending: boolean }> {
  return requestJson(`/api/social/posts/${encodeURIComponent(postId)}/cancel`, {
    method: 'POST',
  });
}

export async function publishSocialPostNow(
  postId: string,
  payload: { approved: boolean; platforms?: SocialPlatform[] }
): Promise<{ post: SocialPostRecord; results: Record<string, any> }> {
  return requestJson(`/api/social/posts/${encodeURIComponent(postId)}/publish`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function markVariantManualShared(
  postId: string,
  payload: {
    platform: SocialPlatform;
    externalPostUrl?: string;
    sharedDate?: string;
    variantStatus?: 'shared_manually' | 'published_manually';
  }
): Promise<{ post: SocialPostRecord; schemaPending: boolean }> {
  return requestJson(`/api/social/posts/${encodeURIComponent(postId)}/mark-manual-shared`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteSocialPost(postId: string): Promise<{ deleted: boolean }> {
  return requestJson(`/api/social/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
}

export async function fetchSocialAnalytics(): Promise<SocialAnalyticsOverview> {
  return requestJson('/api/social/analytics');
}

export const FACEBOOK_DESTINATION_URL = 'https://facebook.com/amaanestate';
export const LINKEDIN_DESTINATION_URL = 'https://www.linkedin.com/in/jama-abdulahi-6bb0a7195/';

export function buildManualShareUrl(
  platform: SocialPlatform,
  targetUrl: string,
  headline?: string,
  body?: string
): string {
  const encodedUrl = encodeURIComponent(targetUrl || CANONICAL_ORIGIN);
  if (platform === 'facebook') {
    return `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
  }
  if (platform === 'linkedin') {
    return `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
  }
  if (platform === 'x') {
    const fullText = encodeURIComponent(`${headline || ''}\n\n${body || ''}\n\n${targetUrl}`.trim());
    return `https://twitter.com/intent/tweet?text=${fullText}`;
  }
  return targetUrl || CANONICAL_ORIGIN;
}

export function formatSocialVariantForClipboard(variant: {
  headline: string;
  body: string;
  verifiedFacts?: string[];
  cta: string;
  hashtags: string[];
  targetUrl: string;
}): string {
  const factsBlock =
    variant.verifiedFacts && variant.verifiedFacts.length > 0
      ? `\nKey Findings:\n${variant.verifiedFacts.map((f) => `- ${f}`).join('\n')}`
      : '';
  const hashtagLine = variant.hashtags.length > 0 ? `\n${variant.hashtags.join(' ')}` : '';
  return [
    variant.headline.trim(),
    '',
    variant.body.trim(),
    factsBlock,
    variant.cta.trim() ? `\n${variant.cta.trim()}` : '',
    hashtagLine,
    `\n${variant.targetUrl.trim()}`,
  ]
    .filter((section, idx, arr) => !(section === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();
}

export function formatSocialStatusLabel(status: string): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'ready_for_review':
      return 'Ready for review';
    case 'approved':
      return 'Approved';
    case 'scheduled_manually':
    case 'scheduled':
      return 'Scheduled manually';
    case 'shared_manually':
    case 'manual_shared':
    case 'partially_published':
      return 'Shared manually';
    case 'published_manually':
    case 'published':
      return 'Published manually';
    case 'cancelled':
      return 'Cancelled';
    case 'failed':
      return 'Needs attention';
    default:
      return status.replace(/_/g, ' ');
  }
}

export function createBlankVariantsFromSource(source: SocialSourceItem): GeneratedSocialVariantDraft[] {
  const campaign = slugifyMarketSegment(source.slug || source.title).slice(0, 48) || 'editorial';
  const contentTag = `${source.sourceType}_${campaign}`;
  const defaultBody = source.summary || source.plainBody.slice(0, 260);
  return (['facebook', 'linkedin'] as SocialPlatform[]).map((platform) => ({
    platform,
    enabled: true,
    headline: source.title,
    body: defaultBody,
    shortDescription: source.summary.slice(0, 180),
    verifiedFacts: source.verifiedMetrics.slice(0, 4),
    hashtags: ['#RealEstate', '#GlobalMarkets', '#AmaanEstate'],
    cta: 'Read the full report on AMAAN ESTATE.',
    canonicalUrl: source.canonicalUrl,
    targetUrl: buildSocialUtmUrl(source.canonicalUrl, {
      platform,
      utmCampaign: campaign,
      utmContent: contentTag,
    }),
    imageUrl: source.imageUrl,
    imageAlt: source.imageAlt,
  }));
}

