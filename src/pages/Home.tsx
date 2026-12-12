import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Article } from '../types';
import {
  getCachedPublishedArticlesSnapshot,
  getPublishedArticles,
} from '../services/editorialService';
import { getCanonicalOrigin, useSEO } from '../hooks/useSEO';
import {
  buildHomeStructuredData,
  DEFAULT_SEO_DESCRIPTION,
  DEFAULT_SEO_TITLE,
} from '../lib/seoUtils';
import { prefetchRoute } from '../lib/routePrefetch';
import EditorialHero from '../components/editorial/EditorialHero';
import GlobalMarketsSection from '../components/marketplace/GlobalMarketsSection';
import HeadToHeadComparisonsSection from '../components/marketplace/HeadToHeadComparisonsSection';
import ArticleCard from '../components/editorial/ArticleCard';
import NewsletterSection from '../components/editorial/NewsletterSection';

export default function Home() {
  const initialSnapshot = getCachedPublishedArticlesSnapshot({ sortBy: 'latest', limit: 3 });
  const [latestNews, setLatestNews] = useState<Article[]>(initialSnapshot || []);
  const [loadingNews, setLoadingNews] = useState(!initialSnapshot);

  const origin = getCanonicalOrigin();
  const homeStructuredData = useMemo(() => buildHomeStructuredData(origin), [origin]);

  useSEO({
    title: DEFAULT_SEO_TITLE,
    description: DEFAULT_SEO_DESCRIPTION,
    url: `${origin}/`,
    image: '/images/articles/sovereign-capital-logistics-corridors.jpg',
    imageAlt: 'AmaanEstate — Global Real Estate Media, Research & Market Intelligence',
    structuredData: homeStructuredData,
  });

  useEffect(() => {
    let active = true;

    async function loadEditorial() {
      if (!getCachedPublishedArticlesSnapshot({ sortBy: 'latest', limit: 3 })) {
        setLoadingNews(true);
      }
      try {
        const latestRes = await getPublishedArticles({ sortBy: 'latest', limit: 3 });
        if (!active) return;
        setLatestNews(latestRes);
      } catch {
        if (!active) return;
        setLatestNews([]);
      } finally {
        if (active) setLoadingNews(false);
      }
    }

    loadEditorial();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="pb-10 sm:pb-14 space-y-12 sm:space-y-16 lg:space-y-20">
      {/* Section 1 – Hero / Main Search */}
      <EditorialHero />

      {/* Section 2 – Head-to-Head Research (City Market Comparisons) */}
      <HeadToHeadComparisonsSection maxComparisons={3} />

      {/* Section 3 – Explore Global Markets */}
      <GlobalMarketsSection maxCountries={4} />

      {/* Section 4 – Latest Real Estate Insights */}
      <section
        aria-labelledby="latest-news-heading"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5 sm:space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#E5E0D8] pb-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">
              Editorial Intelligence
            </p>
            <h2
              id="latest-news-heading"
              className="text-2xl sm:text-3xl font-serif font-semibold text-[#141413]"
            >
              Latest Real Estate Insights
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-semibold text-[#1E3A5F]">
            <Link
              to="/news"
              onMouseEnter={() => prefetchRoute('/news')}
              onFocus={() => prefetchRoute('/news')}
              onTouchStart={() => prefetchRoute('/news')}
              className="inline-flex items-center min-h-[36px] hover:underline whitespace-nowrap"
            >
              Global News &rarr;
            </Link>
            <span aria-hidden="true" className="text-[#D6CEBE]">|</span>
            <Link
              to="/search"
              onMouseEnter={() => prefetchRoute('/search')}
              onFocus={() => prefetchRoute('/search')}
              onTouchStart={() => prefetchRoute('/search')}
              className="inline-flex items-center min-h-[36px] hover:underline whitespace-nowrap"
            >
              Research Archive &rarr;
            </Link>
          </div>
        </div>

        {loadingNews ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-8">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="flex flex-col h-full bg-white border border-[#E5E0D8] rounded-lg p-4 sm:p-6 animate-pulse"
              >
                <div className="aspect-[16/10] w-full rounded-md bg-[#EBE6DF] mb-4 sm:mb-5" />
                <div className="flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5 sm:space-y-3">
                    <div className="h-3.5 w-24 rounded bg-[#EBE6DF]" />
                    <div className="space-y-2">
                      <div className="h-6 w-full rounded bg-[#EBE6DF]" />
                      <div className="h-6 w-4/5 rounded bg-[#EBE6DF]" />
                    </div>
                    <div className="space-y-2 pt-1">
                      <div className="h-4 w-full rounded bg-[#FAF8F5]" />
                      <div className="h-4 w-full rounded bg-[#FAF8F5]" />
                      <div className="h-4 w-3/4 rounded bg-[#FAF8F5]" />
                    </div>
                  </div>
                  <div className="pt-3 sm:pt-4 border-t border-[#F0ECE1] mt-auto">
                    <div className="h-10 w-28 rounded bg-[#FAF8F5]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : latestNews.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-8">
            {latestNews.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#5C5A55]">
            No published editorial stories available yet.
          </p>
        )}
      </section>

      {/* Section 5 – Newsletter */}
      <NewsletterSection />
    </div>
  );
}
