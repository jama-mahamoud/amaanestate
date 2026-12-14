import {
  getCategoryBySlug,
  getPublishedArticles,
  prefetchArticleBySlug,
} from '../services/editorialService';
import {
  getGlobalMarketComparisonBySlug,
  getGlobalMarketCountryPageData,
} from '../services/globalMarketsService';

const CATEGORY_SLUGS = new Set([
  'investment',
  'architecture',
  'construction',
  'home-living',
  'news',
]);

export const pageLoaders = {
  globalMarketsIndex: () => import('../pages/GlobalMarketsIndexPage'),
  globalMarket: () => import('../pages/GlobalMarketPage'),
  globalMarketComparison: () => import('../pages/GlobalMarketComparisonPage'),
  category: () => import('../pages/CategoryPage'),
  search: () => import('../pages/SearchPage'),
  articleDetails: () => import('../pages/ArticleDetailsPage'),
  about: () => import('../pages/AboutPage'),
  advertise: () => import('../pages/AdvertisePage'),
  contact: () => import('../pages/ContactPage'),
  editorialPolicy: () => import('../pages/EditorialPolicyPage'),
  privacyPolicy: () => import('../pages/PrivacyPolicyPage'),
  terms: () => import('../pages/TermsPage'),
  cookiePolicy: () => import('../pages/CookiePolicyPage'),
  advertisingDisclosure: () => import('../pages/AdvertisingDisclosurePage'),
  correctionsPolicy: () => import('../pages/CorrectionsPolicyPage'),
  newsletter: () => import('../pages/NewsletterPage'),
  auth: () => import('../pages/AuthPage'),
  account: () => import('../pages/AccountPage'),
  adminDashboard: () => import('../pages/admin/AdminDashboardPage'),
  legacyNews: () => import('../pages/LegacyNewsRoute'),
  notFound: () => import('../pages/NotFoundPage'),
};

const prefetchedRouteKeys = new Set<string>();
const prefetchedDataKeys = new Set<string>();

function runOnce(key: string, fn: () => Promise<unknown>): void {
  if (prefetchedRouteKeys.has(key)) return;
  prefetchedRouteKeys.add(key);
  fn().catch(() => {
    prefetchedRouteKeys.delete(key);
  });
}

export function prefetchRoute(rawHref?: string | null): void {
  if (!rawHref || typeof window === 'undefined') return;
  const cleanPath = (rawHref.split('#')[0].split('?')[0] || '/').replace(/\/+$/, '') || '/';

  if (cleanPath === '/') {
    // Home is statically bundled with the app shell.
    return;
  }

  if (cleanPath === '/global-markets') {
    runOnce('globalMarketsIndex', pageLoaders.globalMarketsIndex);
    return;
  }

  if (cleanPath.startsWith('/global-markets/comparisons/')) {
    runOnce('globalMarketComparison', pageLoaders.globalMarketComparison);
    const slug = cleanPath.slice('/global-markets/comparisons/'.length);
    if (slug && !prefetchedDataKeys.has(`comp:${slug}`)) {
      prefetchedDataKeys.add(`comp:${slug}`);
      getGlobalMarketComparisonBySlug(decodeURIComponent(slug)).catch(() => {});
    }
    return;
  }

  if (cleanPath.startsWith('/global-markets/')) {
    runOnce('globalMarket', pageLoaders.globalMarket);
    const parts = cleanPath.slice('/global-markets/'.length).split('/').filter(Boolean);
    if (parts[0] && !prefetchedDataKeys.has(`country:${parts[0]}`)) {
      prefetchedDataKeys.add(`country:${parts[0]}`);
      getGlobalMarketCountryPageData(decodeURIComponent(parts[0])).catch(() => {});
    }
    return;
  }

  if (cleanPath.startsWith('/articles/')) {
    runOnce('articleDetails', pageLoaders.articleDetails);
    const slug = cleanPath.slice('/articles/'.length);
    if (slug && !prefetchedDataKeys.has(`art:${slug}`)) {
      prefetchedDataKeys.add(`art:${slug}`);
      prefetchArticleBySlug(decodeURIComponent(slug)).catch(() => {});
    }
    return;
  }

  if (cleanPath.startsWith('/news/')) {
    runOnce('legacyNews', pageLoaders.legacyNews);
    return;
  }

  const singleSegment = cleanPath.slice(1);
  if (CATEGORY_SLUGS.has(singleSegment) || cleanPath.startsWith('/category/')) {
    runOnce('category', pageLoaders.category);
    const catSlug = cleanPath.startsWith('/category/')
      ? cleanPath.slice('/category/'.length)
      : singleSegment;
    if (catSlug && !prefetchedDataKeys.has(`cat:${catSlug}`)) {
      prefetchedDataKeys.add(`cat:${catSlug}`);
      getCategoryBySlug(catSlug).catch(() => {});
      getPublishedArticles({ categorySlug: catSlug, sortBy: 'latest' }).catch(() => {});
    }
    return;
  }

  if (cleanPath === '/search') return runOnce('search', pageLoaders.search);
  if (cleanPath === '/about') return runOnce('about', pageLoaders.about);
  if (cleanPath === '/advertise') return runOnce('advertise', pageLoaders.advertise);
  if (cleanPath === '/contact') return runOnce('contact', pageLoaders.contact);
  if (cleanPath === '/editorial-policy') return runOnce('editorialPolicy', pageLoaders.editorialPolicy);
  if (cleanPath === '/corrections-policy') return runOnce('correctionsPolicy', pageLoaders.correctionsPolicy);
  if (cleanPath === '/privacy-policy') return runOnce('privacyPolicy', pageLoaders.privacyPolicy);
  if (cleanPath === '/cookie-policy') return runOnce('cookiePolicy', pageLoaders.cookiePolicy);
  if (cleanPath === '/advertising-disclosure') return runOnce('advertisingDisclosure', pageLoaders.advertisingDisclosure);
  if (cleanPath === '/terms') return runOnce('terms', pageLoaders.terms);
  if (cleanPath === '/newsletter') return runOnce('newsletter', pageLoaders.newsletter);
  if (cleanPath === '/login' || cleanPath === '/register' || cleanPath === '/admin/login') {
    return runOnce('auth', pageLoaders.auth);
  }
  if (cleanPath === '/account') return runOnce('account', pageLoaders.account);
}

export function scheduleIdleRoutePrefetch(): () => void {
  if (typeof window === 'undefined') return () => {};
  const conn = (navigator as any).connection;
  if (conn && (conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g')) {
    return () => {};
  }

  let cancelled = false;
  let idleId: number | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const warmChunks = () => {
    if (cancelled) return;
    runOnce('category', pageLoaders.category);
    runOnce('articleDetails', pageLoaders.articleDetails);
    runOnce('globalMarketsIndex', pageLoaders.globalMarketsIndex);
    runOnce('about', pageLoaders.about);
  };

  const scheduleWarmup = () => {
    if (cancelled) return;
    if ('requestIdleCallback' in window) {
      idleId = (window as any).requestIdleCallback(warmChunks, { timeout: 5500 });
    } else {
      timerId = setTimeout(warmChunks, 3800);
    }
  };

  if (document.readyState === 'complete') {
    timerId = setTimeout(scheduleWarmup, 2500);
  } else {
    window.addEventListener('load', () => {
      if (!cancelled) {
        timerId = setTimeout(scheduleWarmup, 2500);
      }
    }, { once: true });
  }

  return () => {
    cancelled = true;
    if (idleId !== null && 'cancelIdleCallback' in window) {
      (window as any).cancelIdleCallback(idleId);
    }
    if (timerId !== null) clearTimeout(timerId);
  };
}
