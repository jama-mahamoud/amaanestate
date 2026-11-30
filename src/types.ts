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
