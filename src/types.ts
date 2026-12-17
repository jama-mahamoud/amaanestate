export type RoleName = 'admin' | 'editor' | 'author' | 'reader';

export interface Role {
  id: string;
  name: RoleName;
  description?: string;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  role_id?: string | null;
  role?: Role | null;
  created_at: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image_url?: string | null;
  display_order: number;
  seo_title?: string | null;
  seo_description?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Author {
  id: string;
  profile_id?: string | null;
  name: string;
  slug: string;
  title: string;
  bio: string;
  avatar_url?: string | null;
  email?: string | null;
  twitter_url?: string | null;
  linkedin_url?: string | null;
  active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export type ArticleStatus = 'draft' | 'scheduled' | 'published';

export type SearchIntent = 'Informational' | 'Commercial' | 'Transactional' | 'Navigational';

export type RobotsDirective =
  | 'index, follow'
  | 'noindex, follow'
  | 'noindex, nofollow'
  | 'index, nofollow';

export type ArticleSchemaType = 'Article' | 'NewsArticle';

export interface Article {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featured_image?: string | null;
  featured_image_alt?: string | null;
  featured_image_caption?: string | null;
  gallery_images: string[];
  category_id: string;
  author_id: string | null;
  category?: Category | null;
  author?: Author | null;
  tags?: Tag[];
  keywords?: string[];
  status: ArticleStatus;
  is_featured: boolean;
  reading_time: number;
  view_count: number;
  seo_title?: string | null;
  seo_description?: string | null;
  og_image?: string | null;
  focus_keyword?: string | null;
  supporting_keywords?: string[];
  search_intent?: SearchIntent;
  target_country?: string | null;
  target_audience?: string | null;
  canonical_url?: string | null;
  robots_directive?: RobotsDirective;
  schema_type?: ArticleSchemaType;
  alternate_language?: string | null;
  alternate_article_slug?: string | null;
  seo_score?: number | null;
  seo_analysis_json?: Record<string, any> | null;
  last_seo_analyzed_at?: string | null;
  published_at?: string | null;
  scheduled_for?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface SeoRedirect {
  id: string;
  source_path: string;
  target_path: string;
  status_code: 301 | 302;
  is_active: boolean;
  notes?: string;
  hit_count: number;
  last_hit_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface SeoAuditIssue {
  id: string;
  severity: 'critical' | 'warning' | 'passed';
  category:
    | 'metadata'
    | 'content'
    | 'media'
    | 'links'
    | 'technical'
    | 'structured_data'
    | 'redirects';
  title: string;
  description: string;
  url?: string;
  entityType?: 'article' | 'category' | 'site' | 'redirect';
  entityId?: string;
  recommendation?: string;
}

export interface SeoAuditSummary {
  auditedAt: string;
  totalUrlsChecked: number;
  publishedArticlesCount: number;
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  orphanArticleIds: string[];
  duplicateTitlesCount: number;
  duplicateDescriptionsCount: number;
  brokenInternalLinksCount: number;
  missingAltCount: number;
  noindexArticlesCount: number;
  averageArticleSeoScore: number;
}

export interface SeoAuditRun {
  id?: string;
  summary: SeoAuditSummary;
  issues: SeoAuditIssue[];
  created_at: string;
}

export interface GscStatusResponse {
  oauthConfigured: boolean;
  connected: boolean;
  needsReconnect?: boolean;
  googleEmail?: string | null;
  selectedSiteUrl?: string | null;
  permissionLevel?: string | null;
  sites: Array<{ siteUrl: string; permissionLevel: string }>;
  callbackUrls: {
    development: string;
    production?: string;
    configuredAppUrl?: string;
  };
  missingEnvVars?: string[];
  message?: string;
}

export interface GscAnalyticsResponse {
  connected: boolean;
  siteUrl?: string;
  dateRange: '7d' | '28d' | '90d';
  periodStart: string;
  periodEnd: string;
  totals: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
    prevClicks?: number;
    prevImpressions?: number;
  };
  daily: Array<{
    date: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  topQueries: Array<{
    query: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  topPages: Array<{
    page: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  highImpressionLowCtr: Array<{
    page: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  decliningPages: Array<{
    page: string;
    clicks: number;
    prevClicks: number;
    clickDelta: number;
    impressions: number;
    prevImpressions: number;
    position: number;
  }>;
  countries: Array<{
    country: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  devices: Array<{
    device: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  error?: string;
}

export interface MediaItem {
  id: string;
  file_name: string;
  storage_path: string;
  public_url: string;
  mime_type: string;
  size_bytes: number;
  alt_text?: string;
  uploaded_by?: string | null;
  created_at: string;
}

export type SubscriberStatus = 'subscribed' | 'unsubscribed';

export interface NewsletterSubscriber {
  id: string;
  email: string;
  status: SubscriberStatus;
  source: string;
  confirmed_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export type ContactMessageStatus = 'unread' | 'read' | 'replied' | 'archived';

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  admin_notes?: string;
  created_at: string;
  updated_at?: string;
}

export type AdvertisingServiceType =
  | 'featured_business'
  | 'sponsored_article'
  | 'featured_property'
  | 'market_research'
  | 'custom_partnership';

export type AdvertisingInquiryStatus =
  | 'new'
  | 'reviewing'
  | 'quoted'
  | 'accepted'
  | 'declined'
  | 'archived';

export interface AdvertisingInquiry {
  id: string;
  full_name: string;
  company_name: string;
  business_email: string;
  website_url?: string | null;
  country: string;
  service_interest: AdvertisingServiceType;
  estimated_budget: string;
  campaign_details: string;
  status: AdvertisingInquiryStatus;
  quoted_amount?: string;
  admin_notes?: string;
  source_path?: string;
  storage_mode?: 'advertising_inquiries' | 'contact_messages_fallback' | 'local_demo';
  created_at: string;
  updated_at?: string;
}

export interface SiteSettings {
  id: number;
  site_name: string;
  tagline: string;
  domain: string;
  default_seo_title: string;
  default_seo_description: string;
  default_og_image?: string | null;
  editorial_email: string;
  social_links: {
    twitter?: string;
    linkedin?: string;
    instagram?: string;
    youtube?: string;
  };
  adsense_client_id?: string;
  adsense_enabled: boolean;
  updated_at?: string;
}

export interface DashboardMetrics {
  totalArticles: number;
  publishedArticles: number;
  draftArticles: number;
  scheduledArticles: number;
  totalCategories: number;
  totalAuthors: number;
  totalSubscribers: number;
  totalViews: number;
  unreadMessages: number;
  totalMessages: number;
  newAdvertisingInquiries?: number;
}

export type PublicationStatus = 'draft' | 'published' | 'archived';

export type MarketTrendDirection = 'up' | 'down' | 'flat';

export type MarketDataPeriodType = 'month' | 'quarter' | 'year';

export type MarketDataSourceType =
  | 'manual'
  | 'bis'
  | 'oecd'
  | 'national_stats'
  | 'central_bank'
  | 'other_authorized';

export type MarketLevel = 'country' | 'city';

export interface GlobalMarketReport {
  id: string;
  country_name: string;
  country_code: string;
  country_slug: string;
  city_name?: string | null;
  market_level: MarketLevel;
  title: string;
  slug: string;
  market_overview: string;
  avg_sale_price?: number | null;
  avg_monthly_rent?: number | null;
  currency: string;
  property_price_trend_pct?: number | null;
  property_price_trend_dir?: MarketTrendDirection | null;
  rental_price_trend_pct?: number | null;
  rental_price_trend_dir?: MarketTrendDirection | null;
  investment_insights: string;
  market_analysis: string;
  data_period: string;
  data_period_type: MarketDataPeriodType;
  data_source_name: string;
  data_source_url?: string | null;
  data_source_type: MarketDataSourceType;
  last_verified_at?: string | null;
  cover_image?: string | null;
  cover_image_alt?: string | null;
  social_image?: string | null;
  social_image_alt?: string | null;
  status: PublicationStatus;
  is_featured: boolean;
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  published_at?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface GlobalMarketCountrySummary {
  countryName: string;
  countryCode: string;
  countrySlug: string;
  flag: string;
  reportCount: number;
  cityCount: number;
  cities: string[];
  latestUpdatedAt?: string | null;
  latestDataPeriod?: string | null;
  coverImage?: string | null;
  coverImageAlt?: string | null;
  socialImage?: string | null;
  socialImageAlt?: string | null;
  primaryCoverImage?: string | null;
  primaryCoverImageAlt?: string | null;
  primaryReportSlug?: string | null;
  primaryTitle: string;
  primaryOverview: string;
  avgSalePrice?: number | null;
  avgMonthlyRent?: number | null;
  currency: string;
  propertyPriceTrendPct?: number | null;
  propertyPriceTrendDir?: MarketTrendDirection | null;
  rentalPriceTrendPct?: number | null;
  rentalPriceTrendDir?: MarketTrendDirection | null;
  isFeatured: boolean;
}

export type ComparisonCitySlot = 'A' | 'B';

export interface GlobalMarketComparisonCity {
  id?: string;
  comparison_id?: string;
  city_slot: ComparisonCitySlot;
  city_name: string;
  country_name: string;
  country_code: string;
  image_url?: string | null;
  image_alt?: string | null;
  median_sale_price?: number | null;
  benchmark_sale_price?: number | null;
  avg_sale_price?: number | null;
  median_monthly_rent?: number | null;
  avg_monthly_rent?: number | null;
  currency: string;
  property_price_trend_pct?: number | null;
  property_price_trend_dir?: MarketTrendDirection | null;
  rental_price_trend_pct?: number | null;
  rental_price_trend_dir?: MarketTrendDirection | null;
  homes_sold?: number | null;
  days_on_market?: number | null;
  data_source_name: string;
  data_source_url?: string | null;
  data_period: string;
  market_overview: string;
  market_analysis: string;
  investment_insights: string;
  created_at?: string;
  updated_at?: string;
}

export interface GlobalMarketComparisonReport {
  id: string;
  title: string;
  slug: string;
  short_intro: string;
  status: PublicationStatus;
  is_featured: boolean;
  reporting_period: string;
  reporting_granularity: MarketDataPeriodType;
  last_verified_at?: string | null;
  social_image?: string | null;
  social_image_alt?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  published_at?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
  city_a: GlobalMarketComparisonCity;
  city_b: GlobalMarketComparisonCity;
}

export type SocialPlatform = 'facebook' | 'linkedin' | 'instagram' | 'x';
export type SocialSourceType = 'article' | 'market_report' | 'comparison';
export type SocialConnectionState =
  | 'disconnected'
  | 'profile_only'
  | 'connected'
  | 'expired'
  | 'error';

export interface SocialConnectionInfo {
  platform: SocialPlatform;
  status: SocialConnectionState;
  accountName: string | null;
  accountHandle: string | null;
  profileUrl: string | null;
  externalAccountId: string | null;
  pageId: string | null;
  pageName: string | null;
  grantedScopes: string[];
  canPublish: boolean;
  hasStoredToken: boolean;
  tokenExpiresAt: string | null;
  metadata: Record<string, any>;
  lastVerifiedAt: string | null;
  lastError: string | null;
  updatedAt: string | null;
}

export interface SocialConnectionsOverview {
  connections: SocialConnectionInfo[];
  readiness: {
    geminiAi: 'connected' | 'needs_api_key';
    facebook: 'manual_sharing_available' | 'connected';
    linkedin: 'manual_sharing_available' | 'connected';
    ga4Utm: 'available';
    automaticPublishing: 'not_enabled' | 'enabled';
    facebookDestinationUrl: string;
    linkedinDestinationUrl: string;
    ga4MeasurementId: string;
  };
  envStatus: {
    geminiConfigured: boolean;
    linkedinConfigured: boolean;
    facebookConfigured: boolean;
    encryptionConfigured: boolean;
    ga4MeasurementId: string;
    ga4PropertyIdConfigured: boolean;
  };
  schemaPending: boolean;
  callbackUrls: {
    linkedin: {
      configured: string;
      development: string;
      sharedPreview: string;
      production: string;
    };
    facebook: {
      configured: string;
      development: string;
      sharedPreview: string;
      production: string;
    };
  };
  existingIntegrationAudit: {
    existingSocialLinksTable: string;
    facebookFooterUrl: string;
    facebookGraphApiConnected: boolean;
    linkedinTargetProfileUrl: string;
    ga4MeasurementId: string;
    ga4LoaderLocation: string;
    note: string;
  };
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

export type SocialVariantStatus =
  | 'draft'
  | 'ready_for_review'
  | 'approved'
  | 'scheduled_manually'
  | 'shared_manually'
  | 'published_manually'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'manual_ready'
  | 'manual_shared'
  | 'cancelled';

export interface SocialPostVariant {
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
  platform_status: SocialVariantStatus;
  external_post_id: string | null;
  external_post_url: string | null;
  idempotency_key: string;
  published_at: string | null;
  manual_shared_at?: string | null;
  last_error: string | null;
  suggestedImageDescription?: string;
  created_at: string;
  updated_at: string;
}

export type SocialPostOverallStatus =
  | 'draft'
  | 'ready_for_review'
  | 'approved'
  | 'scheduled_manually'
  | 'shared_manually'
  | 'published_manually'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'partially_published'
  | 'failed'
  | 'cancelled';

export interface SocialPostRecord {
  id: string;
  source_type: SocialSourceType;
  source_id: string;
  source_slug: string;
  source_title: string;
  source_url: string;
  source_updated_at: string | null;
  source_content_hash: string | null;
  sourceUpdatedAfterDraft?: boolean;
  latestSourceHash?: string | null;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  image_url: string | null;
  image_alt: string | null;
  status: SocialPostOverallStatus;
  scheduled_for: string | null;
  manual_shared_at?: string | null;
  timezone: string;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  variants: SocialPostVariant[];
}

export interface SocialPublishLog {
  id: string;
  post_id: string | null;
  variant_id: string | null;
  platform: SocialPlatform | 'system';
  action: string;
  status: 'success' | 'failed' | 'skipped' | 'info';
  request_summary: Record<string, any>;
  response_summary: Record<string, any>;
  error_message: string | null;
  actor_id: string | null;
  created_at: string;
}

export interface SocialAnalyticsOverview {
  ga4MeasurementId: string;
  ga4UtmAvailable: boolean;
  ga4StatusMessage: string;
  ga4DistinctionNotice: string;
  counts: {
    totalCampaigns: number;
    draft: number;
    readyForReview: number;
    approved: number;
    scheduledManually: number;
    sharedManually: number;
    publishedManually: number;
    cancelled: number;
    sharedVariants: number;
    recentLogCount: number;
  };
  trackedCampaignLinks: Array<{
    postId: string;
    sourceType: SocialSourceType;
    sourceTitle: string;
    status: SocialPostOverallStatus;
    utmCampaign: string;
    utmContent: string;
    variants: Array<{
      platform: SocialPlatform;
      platformStatus: SocialVariantStatus;
      targetUrl: string;
      externalPostUrl: string | null;
      publishedAt: string | null;
      manualSharedAt: string | null;
    }>;
  }>;
}

