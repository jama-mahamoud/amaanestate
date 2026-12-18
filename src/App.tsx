import React, { Suspense, useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/layout/Layout';
import ScrollToTop from './components/layout/ScrollToTop';
import AdminLoadingShell from './components/admin/AdminLoadingShell';
import Home from './pages/Home';
import { supabase } from './lib/supabase';
import {
  clearCachedUserProfile,
  getSharedUserProfile,
  hasStoredAuthSession,
} from './lib/authSession';
import {
  installInternalTrafficGlobalHelper,
  syncInternalTrafficWithProfile,
} from './lib/internalTraffic';
import { pageLoaders, scheduleIdleRoutePrefetch } from './lib/routePrefetch';
import { prepareAdSenseForRouteNavigation } from './lib/adSenseManager';
import { installClarityConsentGuard } from './lib/consentMode';

function lazyRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    factory().catch((error) => {
      const key = 'chunk_retry_' + window.location.pathname;
      const retried = sessionStorage.getItem(key);
      if (!retried) {
        sessionStorage.setItem(key, 'true');
        window.location.reload();
        return new Promise(() => {});
      }
      throw error;
    })
  );
}

const GlobalMarketsIndexPage = lazyRetry(pageLoaders.globalMarketsIndex);
const GlobalMarketPage = lazyRetry(pageLoaders.globalMarket);
const GlobalMarketComparisonPage = lazyRetry(pageLoaders.globalMarketComparison);
const CategoryPage = lazyRetry(pageLoaders.category);
const SearchPage = lazyRetry(pageLoaders.search);
const ArticleDetailsPage = lazyRetry(pageLoaders.articleDetails);
const AboutPage = lazyRetry(pageLoaders.about);
const AdvertisePage = lazyRetry(pageLoaders.advertise);
const ContactPage = lazyRetry(pageLoaders.contact);
const EditorialPolicyPage = lazyRetry(pageLoaders.editorialPolicy);
const PrivacyPolicyPage = lazyRetry(pageLoaders.privacyPolicy);
const TermsPage = lazyRetry(pageLoaders.terms);
const CookiePolicyPage = lazyRetry(pageLoaders.cookiePolicy);
const AdvertisingDisclosurePage = lazyRetry(pageLoaders.advertisingDisclosure);
const CorrectionsPolicyPage = lazyRetry(pageLoaders.correctionsPolicy);
const NewsletterPage = lazyRetry(pageLoaders.newsletter);
const AuthPage = lazyRetry(pageLoaders.auth);
const AccountPage = lazyRetry(pageLoaders.account);
const AdminDashboardPage = lazyRetry(pageLoaders.adminDashboard);
const LegacyNewsRoute = lazyRetry(pageLoaders.legacyNews);
const NotFoundPage = lazyRetry(pageLoaders.notFound);

function PageFallback() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page content"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-pulse"
    >
      <div className="h-4 w-36 rounded bg-[#EBE6DF]" />
      <div className="h-10 w-3/4 max-w-xl rounded bg-[#EBE6DF]" />
      <div className="h-64 w-full rounded bg-[#EFECE6]" />
    </div>
  );
}

function PublicLayoutShell() {
  return (
    <Layout>
      <Suspense fallback={<PageFallback />}>
        <Outlet />
      </Suspense>
    </Layout>
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    installClarityConsentGuard();
    installInternalTrafficGlobalHelper();
    let active = true;

    const isAuthOrAdminRoute =
      location.pathname === '/login' ||
      location.pathname === '/register' ||
      location.pathname === '/account' ||
      location.pathname.startsWith('/admin');

    if (hasStoredAuthSession() || isAuthOrAdminRoute) {
      getSharedUserProfile()
        .then((profile) => {
          if (active) {
            syncInternalTrafficWithProfile(profile);
          }
        })
        .catch(() => {});
    }

    const subscription = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        clearCachedUserProfile();
        return;
      }
      if (event === 'PASSWORD_RECOVERY') {
        navigate('/account', { replace: true });
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        getSharedUserProfile(true)
          .then((profile) => {
            if (active) {
              syncInternalTrafficWithProfile(profile);
            }
          })
          .catch(() => {});
      }
    });

    return () => {
      active = false;
      subscription?.data.subscription.unsubscribe();
    };
  }, [navigate, location.pathname]);

  useEffect(() => {
    prepareAdSenseForRouteNavigation(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    return scheduleIdleRoutePrefetch();
  }, []);

  return (
    <ErrorBoundary>
      <ScrollToTop />
      <Toaster position="bottom-right" richColors />
      <Routes>
        {/* Standalone Admin Workspace */}
        <Route
          path="/admin"
          element={
            <Suspense fallback={<AdminLoadingShell statusMessage="Loading Editorial CMS…" />}>
              <AdminDashboardPage />
            </Suspense>
          }
        />

        {/* Persistent Header/Footer Shell across Public, Auth & Editorial Routes */}
        <Route element={<PublicLayoutShell />}>
          {/* Unified Authentication & Account Routes */}
          <Route path="/login" element={<AuthPage initialMode="signin" />} />
          <Route path="/register" element={<AuthPage initialMode="register" />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/admin/login" element={<AuthPage initialMode="signin" />} />

          {/* Public Research & Editorial Routes */}
          <Route path="/" element={<Home />} />
          <Route path="/global-markets" element={<GlobalMarketsIndexPage />} />
          <Route path="/global-markets/comparisons" element={<Navigate to="/global-markets#city-comparisons" replace />} />
          <Route path="/global-markets/comparisons/:comparisonSlug" element={<GlobalMarketComparisonPage />} />
          <Route path="/global-markets/:countrySlug" element={<GlobalMarketPage />} />
          <Route path="/global-markets/:countrySlug/:reportSlug" element={<GlobalMarketPage />} />
          <Route path="/investment" element={<CategoryPage forcedSlug="investment" />} />
          <Route path="/architecture" element={<CategoryPage forcedSlug="architecture" />} />
          <Route path="/construction" element={<CategoryPage forcedSlug="construction" />} />
          <Route path="/home-living" element={<CategoryPage forcedSlug="home-living" />} />
          <Route path="/news" element={<CategoryPage forcedSlug="news" />} />
          <Route path="/news/:slug" element={<LegacyNewsRoute />} />
          <Route path="/category/:slug" element={<CategoryPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/articles/:slug" element={<ArticleDetailsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/advertise" element={<AdvertisePage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/editorial-policy" element={<EditorialPolicyPage />} />
          <Route path="/corrections-policy" element={<CorrectionsPolicyPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/cookie-policy" element={<CookiePolicyPage />} />
          <Route path="/advertising-disclosure" element={<AdvertisingDisclosurePage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/newsletter" element={<NewsletterPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
