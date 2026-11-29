import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Article, Category, SiteSettings, Tag } from '../types';

async function getDemoHelpers() {
  return import('./demoContent');
}

const EDITORIAL_CACHE_TTL_MS = 60_000;
const ARTICLE_CARD_SELECT_FIELDS =
  'id,title,slug,excerpt,featured_image,featured_image_alt,featured_image_caption,category_id,author_id,status,is_featured,reading_time,view_count,seo_title,seo_description,og_image,focus_keyword,supporting_keywords,search_intent,target_country,target_audience,canonical_url,robots_directive,schema_type,alternate_language,alternate_article_slug,published_at,scheduled_for,created_by,created_at,updated_at';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

let cachedCategories: CacheEntry<Category[]> | null = null;
let inFlightCategories: Promise<Category[]> | null = null;
let cachedSiteSettings: CacheEntry<SiteSettings> | null = null;
let inFlightSiteSettings: Promise<SiteSettings> | null = null;
const articleListCache = new Map<string, CacheEntry<Article[]>>();
const articleListInFlight = new Map<string, Promise<Article[]>>();
const articleSlugCache = new Map<string, CacheEntry<Article | null>>();
const articleSlugInFlight = new Map<string, Promise<Article | null>>();

export function invalidateEditorialCache(): void {
  cachedCategories = null;
  inFlightCategories = null;
  cachedSiteSettings = null;
  inFlightSiteSettings = null;
  articleListCache.clear();
  articleListInFlight.clear();
  articleSlugCache.clear();
  articleSlugInFlight.clear();
}

export function getCachedCategoriesSnapshot(): Category[] | null {
  if (cachedCategories && cachedCategories.expiresAt > Date.now()) {
    return cachedCategories.value;
  }
  return null;
}

export function getCachedSiteSettingsSnapshot(): SiteSettings | null {
  if (cachedSiteSettings && cachedSiteSettings.expiresAt > Date.now()) {
    return cachedSiteSettings.value;
  }
  return null;
}

export interface ArticleQueryOptions {
  categorySlug?: string;
  search?: string;
  tagSlug?: string;
  featured?: boolean;
  sortBy?: 'latest' | 'popular';
  limit?: number;
}

export function getCachedPublishedArticlesSnapshot(
  options: ArticleQueryOptions = {}
): Article[] | null {
  const key = JSON.stringify({
    categorySlug: options.categorySlug || '',
    search: (options.search || '').trim(),
    tagSlug: options.tagSlug || '',
    featured: options.featured ?? null,
    sortBy: options.sortBy || 'latest',
    limit: options.limit ?? null,
  });
  const hit = articleListCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }
  return null;
}

function normalizeArticleRow(row: any): Article {
  const tags: Tag[] = Array.isArray(row.article_tags)
    ? row.article_tags.map((at: any) => at.tags).filter(Boolean)
    : Array.isArray(row.tags)
    ? row.tags
    : [];
  const supportingKeywords = Array.isArray(row.supporting_keywords)
    ? row.supporting_keywords
    : [];
  const rawKeywords = [
    ...(row.focus_keyword ? [String(row.focus_keyword)] : []),
    ...supportingKeywords.map(String),
    ...tags.map((t) => t.name).filter(Boolean),
  ];
  const keywords = Array.from(new Set(rawKeywords.filter(Boolean)));

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt || '',
    content: row.content || '',
    featured_image: row.featured_image || null,
    featured_image_alt: row.featured_image_alt || null,
    featured_image_caption: row.featured_image_caption || null,
    gallery_images: Array.isArray(row.gallery_images) ? row.gallery_images : [],
    category_id: row.category_id,
    author_id: row.author_id,
    category: row.categories || row.category || null,
    author: row.authors || row.author || null,
    tags,
    keywords,
    status: row.status,
    is_featured: Boolean(row.is_featured),
    reading_time: Number(row.reading_time) || 5,
    view_count: Number(row.view_count) || 0,
    seo_title: row.seo_title || null,
    seo_description: row.seo_description || null,
    og_image: row.og_image || null,
    focus_keyword: row.focus_keyword || null,
    supporting_keywords: Array.isArray(row.supporting_keywords) ? row.supporting_keywords : [],
    search_intent: row.search_intent || 'Informational',
    target_country: row.target_country || null,
    target_audience: row.target_audience || null,
    canonical_url: row.canonical_url || null,
    robots_directive: row.robots_directive || 'index, follow',
    schema_type: row.schema_type || (row.categories?.slug === 'news' ? 'NewsArticle' : 'Article'),
    alternate_language: row.alternate_language || null,
    alternate_article_slug: row.alternate_article_slug || null,
    seo_score: typeof row.seo_score === 'number' ? row.seo_score : null,
    seo_analysis_json: row.seo_analysis_json || null,
    last_seo_analyzed_at: row.last_seo_analyzed_at || null,
    published_at: row.published_at || null,
    scheduled_for: row.scheduled_for || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at || undefined,
  };
}

export async function getCategories(): Promise<Category[]> {
  const now = Date.now();
  if (cachedCategories && cachedCategories.expiresAt > now) {
    return cachedCategories.value;
  }
  if (inFlightCategories) {
    return inFlightCategories;
  }

  inFlightCategories = (async () => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('display_order', { ascending: true });
      if (error) {
        console.error('Supabase getCategories error:', error);
        return [];
      }
      const list = data || [];
      cachedCategories = { value: list, expiresAt: Date.now() + EDITORIAL_CACHE_TTL_MS };
      return list;
    }

    const { loadDemoDb } = await getDemoHelpers();
    const db = loadDemoDb();
    const list = [...db.categories].sort((a, b) => a.display_order - b.display_order);
    cachedCategories = { value: list, expiresAt: Date.now() + EDITORIAL_CACHE_TTL_MS };
    return list;
  })().finally(() => {
    inFlightCategories = null;
  });

  return inFlightCategories;
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  if (cachedCategories && cachedCategories.expiresAt > Date.now()) {
    const match = cachedCategories.value.find((c) => c.slug === slug);
    if (match) return match;
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    if (error) {
      console.error('Supabase getCategoryBySlug error:', error);
      return null;
    }
    return data || null;
  }

  const { loadDemoDb } = await getDemoHelpers();
  const db = loadDemoDb();
  return db.categories.find((c) => c.slug === slug) || null;
}

export async function getPublishedArticles(options: ArticleQueryOptions = {}): Promise<Article[]> {
  const { categorySlug, search, tagSlug, featured, sortBy = 'latest', limit } = options;
  const trimmedSearch = (search || '').trim();
  const cacheKey = JSON.stringify({
    categorySlug: categorySlug || '',
    search: trimmedSearch,
    tagSlug: tagSlug || '',
    featured: featured ?? null,
    sortBy,
    limit: limit ?? null,
  });

  const nowMs = Date.now();
  const cached = articleListCache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) {
    return cached.value;
  }
  const existingPromise = articleListInFlight.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const fetchPromise = (async () => {
    if (isSupabaseConfigured && supabase) {
      const nowIso = new Date().toISOString();
      const categorySelect =
        categorySlug && categorySlug !== 'all' ? 'categories!inner (*)' : 'categories (*)';
      const baseColumns = trimmedSearch ? '*' : ARTICLE_CARD_SELECT_FIELDS;

      let query = supabase
        .from('articles')
        .select(
          `
          ${baseColumns},
          ${categorySelect},
          authors (*),
          article_tags (
            tags (*)
          )
        `
        )
        .eq('status', 'published')
        .or(`published_at.is.null,published_at.lte.${nowIso}`);

      if (categorySlug && categorySlug !== 'all') {
        query = query.eq('categories.slug', categorySlug);
      }

      if (featured !== undefined) {
        query = query.eq('is_featured', featured);
      }

      if (trimmedSearch) {
        const safeTerm = trimmedSearch.replace(/[(),%]/g, ' ').replace(/\s+/g, ' ').trim();
        if (safeTerm) {
          query = query.or(
            `title.ilike.%${safeTerm}%,excerpt.ilike.%${safeTerm}%,content.ilike.%${safeTerm}%`
          );
        }
      }

      if (sortBy === 'popular') {
        query = query.order('view_count', { ascending: false });
      } else {
        query = query.order('published_at', { ascending: false, nullsFirst: false });
      }

      if (limit && !tagSlug) {
        query = query.limit(limit);
      }

      const { data, error } = await query;
      if (error) {
        console.error('Supabase getPublishedArticles error:', error);
        return [];
      }

      let results = (data || []).map(normalizeArticleRow);

      if (tagSlug) {
        results = results.filter((a) => a.tags?.some((t) => t.slug === tagSlug));
      }

      if (limit) {
        results = results.slice(0, limit);
      }

      articleListCache.set(cacheKey, {
        value: results,
        expiresAt: Date.now() + EDITORIAL_CACHE_TTL_MS,
      });
      return results;
    }

    // Demonstration fallback when Supabase credentials are not yet configured
    const { loadDemoDb, hydrateDemoArticle } = await getDemoHelpers();
    const db = loadDemoDb();
    const now = Date.now();
    let results = db.articles
      .filter((a) => a.status === 'published' && (!a.published_at || new Date(a.published_at).getTime() <= now))
      .map((a) => hydrateDemoArticle(db, a));

    if (categorySlug && categorySlug !== 'all') {
      results = results.filter((a) => a.category?.slug === categorySlug);
    }
    if (featured !== undefined) {
      results = results.filter((a) => a.is_featured === featured);
    }
    if (tagSlug) {
      results = results.filter((a) => a.tags?.some((t) => t.slug === tagSlug));
    }
    if (trimmedSearch) {
      const q = trimmedSearch.toLowerCase();
      results = results.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.excerpt.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q) ||
          a.category?.name.toLowerCase().includes(q) ||
          a.author?.name.toLowerCase().includes(q)
      );
    }

    if (sortBy === 'popular') {
      results.sort((a, b) => b.view_count - a.view_count);
    } else {
      results.sort(
        (a, b) =>
          new Date(b.published_at || b.created_at).getTime() -
          new Date(a.published_at || a.created_at).getTime()
      );
    }

    const sliced = limit ? results.slice(0, limit) : results;
    articleListCache.set(cacheKey, {
      value: sliced,
      expiresAt: Date.now() + EDITORIAL_CACHE_TTL_MS,
    });
    return sliced;
  })().finally(() => {
    articleListInFlight.delete(cacheKey);
  });

  articleListInFlight.set(cacheKey, fetchPromise);
  return fetchPromise;
}

async function fetchPublishedArticleInternal(
  slug: string,
  countView: boolean
): Promise<Article | null> {
  const cached = articleSlugCache.get(slug);
  if (cached && cached.expiresAt > Date.now()) {
    if (countView && cached.value && isSupabaseConfigured && supabase) {
      Promise.resolve(supabase.rpc('increment_article_view', { article_slug: slug })).catch(() => {});
    }
    return cached.value;
  }

  const inFlight = articleSlugInFlight.get(slug);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async () => {
    if (isSupabaseConfigured && supabase) {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('articles')
        .select(
          `
          *,
          categories (*),
          authors (*),
          article_tags (
            tags (*)
          )
        `
        )
        .eq('slug', slug)
        .eq('status', 'published')
        .or(`published_at.is.null,published_at.lte.${nowIso}`)
        .maybeSingle();

      if (error) {
        console.error('Supabase getPublishedArticleBySlug error:', error);
        return null;
      }

      if (!data) {
        articleSlugCache.set(slug, { value: null, expiresAt: Date.now() + 15_000 });
        return null;
      }

      if (countView) {
        Promise.resolve(supabase.rpc('increment_article_view', { article_slug: slug })).catch(() => {});
      }

      const normalized = normalizeArticleRow(data);
      articleSlugCache.set(slug, { value: normalized, expiresAt: Date.now() + EDITORIAL_CACHE_TTL_MS });
      return normalized;
    }

    const { loadDemoDb, saveDemoDb, hydrateDemoArticle } = await getDemoHelpers();
    const db = loadDemoDb();
    const found = db.articles.find((a) => a.slug === slug && a.status === 'published');
    if (!found) return null;

    if (countView) {
      found.view_count = (found.view_count || 0) + 1;
      saveDemoDb(db);
    }
    const hydrated = hydrateDemoArticle(db, found);
    articleSlugCache.set(slug, { value: hydrated, expiresAt: Date.now() + EDITORIAL_CACHE_TTL_MS });
    return hydrated;
  })().finally(() => {
    articleSlugInFlight.delete(slug);
  });

  articleSlugInFlight.set(slug, promise);
  return promise;
}

export async function prefetchArticleBySlug(slug: string): Promise<Article | null> {
  return fetchPublishedArticleInternal(slug, false);
}

export async function getPublishedArticleBySlug(slug: string): Promise<Article | null> {
  return fetchPublishedArticleInternal(slug, true);
}

export async function getRelatedArticles(article: Article, limit = 3): Promise<Article[]> {
  const all = await getPublishedArticles({ sortBy: 'latest' });
  const sameCategory = all.filter(
    (a) => a.id !== article.id && a.category_id === article.category_id
  );
  if (sameCategory.length >= limit) {
    return sameCategory.slice(0, limit);
  }
  const others = all.filter((a) => a.id !== article.id && a.category_id !== article.category_id);
  return [...sameCategory, ...others].slice(0, limit);
}

export async function getSiteSettings(): Promise<SiteSettings> {
  const now = Date.now();
  if (cachedSiteSettings && cachedSiteSettings.expiresAt > now) {
    return cachedSiteSettings.value;
  }
  if (inFlightSiteSettings) {
    return inFlightSiteSettings;
  }

  inFlightSiteSettings = (async () => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('site_settings').select('*').eq('id', 1).maybeSingle();
      if (!error && data) {
        const settings = data as SiteSettings;
        cachedSiteSettings = { value: settings, expiresAt: Date.now() + 120_000 };
        return settings;
      }
    }
    const { loadDemoDb } = await getDemoHelpers();
    const fallback = loadDemoDb().siteSettings;
    cachedSiteSettings = { value: fallback, expiresAt: Date.now() + 120_000 };
    return fallback;
  })().finally(() => {
    inFlightSiteSettings = null;
  });

  return inFlightSiteSettings;
}

export async function subscribeNewsletter(
  email: string,
  source = 'website'
): Promise<{ success: boolean; message: string }> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { success: false, message: 'Please enter a valid email address.' };
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('subscribe_newsletter', {
      subscriber_email: normalized,
      subscribe_source: source,
    });
    if (error) {
      console.error('Supabase subscribeNewsletter error:', error);
      return { success: false, message: 'Unable to complete subscription right now.' };
    }
    if (data === 'already_subscribed') {
      return { success: true, message: 'You are already subscribed to AMAAN ESTATE briefings.' };
    }
    if (data === 'invalid_email') {
      return { success: false, message: 'Please enter a valid email address.' };
    }
    return { success: true, message: 'Subscription confirmed. Welcome to AMAAN ESTATE.' };
  }

  const { loadDemoDb, saveDemoDb } = await getDemoHelpers();
  const db = loadDemoDb();
  const existing = db.subscribers.find((s) => s.email.toLowerCase() === normalized);
  if (existing) {
    existing.status = 'subscribed';
    existing.updated_at = new Date().toISOString();
    saveDemoDb(db);
    return { success: true, message: 'Subscription confirmed. Welcome to AMAAN ESTATE.' };
  }
  db.subscribers.unshift({
    id: `sub-${Date.now()}`,
    email: normalized,
    status: 'subscribed',
    source,
    confirmed_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  });
  saveDemoDb(db);
  return { success: true, message: 'Subscription confirmed. Welcome to AMAAN ESTATE.' };
}

export async function unsubscribeNewsletter(email: string): Promise<{ success: boolean; message: string }> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { success: false, message: 'Please enter a valid email address.' };
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('unsubscribe_newsletter', {
      subscriber_email: normalized,
    });
    if (error) {
      return { success: false, message: 'Unable to process your request.' };
    }
    if (!data) {
      return { success: false, message: 'No active subscription found for that email address.' };
    }
    return { success: true, message: 'You have been unsubscribed from future editorial mailings.' };
  }

  const { loadDemoDb, saveDemoDb } = await getDemoHelpers();
  const db = loadDemoDb();
  const existing = db.subscribers.find((s) => s.email.toLowerCase() === normalized);
  if (!existing) {
    return { success: false, message: 'No subscription found for that email address.' };
  }
  existing.status = 'unsubscribed';
  existing.updated_at = new Date().toISOString();
  saveDemoDb(db);
  return { success: true, message: 'You have been unsubscribed from future editorial mailings.' };
}

export async function submitContactMessage(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('contact_messages').insert({
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      subject: payload.subject.trim() || 'General Inquiry',
      message: payload.message.trim(),
    });
    if (error) {
      console.error('Supabase submitContactMessage error:', error);
      return { success: false, error: 'Unable to deliver your message. Please verify your inputs.' };
    }
    return { success: true };
  }

  const { loadDemoDb, saveDemoDb } = await getDemoHelpers();
  const db = loadDemoDb();
  db.messages.unshift({
    id: `msg-${Date.now()}`,
    name: payload.name.trim(),
    email: payload.email.trim().toLowerCase(),
    subject: payload.subject.trim() || 'General Inquiry',
    message: payload.message.trim(),
    status: 'unread',
    admin_notes: '',
    created_at: new Date().toISOString(),
  });
  saveDemoDb(db);
  return { success: true };
}
