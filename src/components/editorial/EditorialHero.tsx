import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import GlobalSearchBar from './GlobalSearchBar';
import { prefetchRoute } from '../../lib/routePrefetch';

export default function EditorialHero() {
  return (
    <section
      aria-labelledby="home-hero-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 lg:pt-12"
    >
      <div className="pb-10 sm:pb-12 border-b border-[#E5E0D8]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Editorial Positioning + Global Research Search */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.18em] font-semibold text-[#8C4A27]">
                AMAAN ESTATE · Global Real Estate Media &amp; Research
              </p>
              <h1
                id="home-hero-heading"
                className="text-3xl sm:text-5xl lg:text-[3.15rem] xl:text-[3.4rem] font-serif font-semibold leading-[1.08] text-[#141413] tracking-tight text-balance"
              >
                Global Real Estate. Informed Decisions.
              </h1>
              <p className="text-sm sm:text-base lg:text-[1.0625rem] text-[#4A4843] leading-[1.65] max-w-xl">
                Explore international residential markets, institutional investment analysis, architecture, and independent real estate journalism from around the world.
              </p>
            </div>

            {/* Global Editorial & Market Research Search */}
            <GlobalSearchBar variant="hero" />

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold">
              <Link
                to="/global-markets"
                onMouseEnter={() => prefetchRoute('/global-markets')}
                onFocus={() => prefetchRoute('/global-markets')}
                onTouchStart={() => prefetchRoute('/global-markets')}
                className="inline-flex items-center gap-1.5 text-[#1E3A5F] hover:text-[#8C4A27] transition-colors"
              >
                <span>Explore Global Markets</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <span aria-hidden="true" className="text-[#D6CEBE]">|</span>
              <Link
                to="/investment"
                onMouseEnter={() => prefetchRoute('/investment')}
                onFocus={() => prefetchRoute('/investment')}
                onTouchStart={() => prefetchRoute('/investment')}
                className="text-[#5C5A55] hover:text-[#141413] transition-colors"
              >
                Investment Analysis
              </Link>
              <Link
                to="/news"
                onMouseEnter={() => prefetchRoute('/news')}
                onFocus={() => prefetchRoute('/news')}
                onTouchStart={() => prefetchRoute('/news')}
                className="text-[#5C5A55] hover:text-[#141413] transition-colors"
              >
                Global News
              </Link>
            </div>
          </div>

          {/* Right: Editorial Real Estate Photography (Optimized LCP Element) */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[16/11] lg:aspect-[4/3] w-full overflow-hidden rounded-md bg-[#EBE6DF] border border-[#E5E0D8] group">
              <picture className="block w-full h-full">
                <source
                  media="(max-width: 639px)"
                  type="image/avif"
                  srcSet="/images/hero/hero-pavilion-400.avif 400w, /images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-768.avif 768w"
                  sizes="calc(100vw - 2rem)"
                />
                <source
                  media="(min-width: 640px) and (max-width: 1023px)"
                  type="image/avif"
                  srcSet="/images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-960.avif 960w"
                  sizes="calc(100vw - 3rem)"
                />
                <source
                  media="(min-width: 1024px)"
                  type="image/avif"
                  srcSet="/images/hero/hero-pavilion-640.avif 640w, /images/hero/hero-pavilion-960.avif 960w, /images/hero/hero-pavilion-1200.avif 1200w"
                  sizes="600px"
                />
                <source
                  media="(max-width: 639px)"
                  type="image/webp"
                  srcSet="/images/hero/hero-pavilion-400.webp 400w, /images/hero/hero-pavilion-640.webp 640w, /images/hero/hero-pavilion-768.webp 768w"
                  sizes="calc(100vw - 2rem)"
                />
                <source
                  media="(min-width: 640px) and (max-width: 1023px)"
                  type="image/webp"
                  srcSet="/images/hero/hero-pavilion-640.webp 640w, /images/hero/hero-pavilion-960.webp 960w"
                  sizes="calc(100vw - 3rem)"
                />
                <source
                  media="(min-width: 1024px)"
                  type="image/webp"
                  srcSet="/images/hero/hero-pavilion-640.webp 640w, /images/hero/hero-pavilion-960.webp 960w, /images/hero/hero-pavilion-1200.webp 1200w"
                  sizes="600px"
                />
                <img
                  src="/images/hero/hero-pavilion-768.jpg"
                  alt="Contemporary limestone and glass architectural residence overlooking landscaped grounds"
                  width={1200}
                  height={670}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                  className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                />
              </picture>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
