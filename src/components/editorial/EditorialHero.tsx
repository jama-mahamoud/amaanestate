import React, { useEffect, useRef, useState } from 'react';
import GlobalSearchBar from './GlobalSearchBar';
import { getPublicPartnershipStats, PublicPartnershipStats } from '../../services/advertisingService';

interface AnimatedCountProps {
  value: number;
  animate: boolean;
  suffix?: string;
}

function AnimatedStatNumber({ value, animate, suffix = '' }: AnimatedCountProps) {
  const [displayValue, setDisplayValue] = useState(0);
  const currentRef = useRef(0);

  useEffect(() => {
    if (!animate) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || value === currentRef.current) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startValue = currentRef.current;
    const targetValue = value;
    const durationMs = 850;
    let startTime: number | null = null;
    let rafId = 0;

    const step = (timestamp: number) => {
      if (startTime === null) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startValue + (targetValue - startValue) * eased);
      currentRef.current = nextVal;
      setDisplayValue(nextVal);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = targetValue;
        setDisplayValue(targetValue);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, animate]);

  return (
    <>
      {displayValue.toLocaleString()}
      {suffix}
    </>
  );
}

export default function EditorialHero() {
  const [stats, setStats] = useState<PublicPartnershipStats | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const statsRef = useRef<HTMLDListElement | null>(null);
  const lastFetchedAtRef = useRef(0);

  useEffect(() => {
    let active = true;

    const refreshStats = (force = false) => {
      const now = Date.now();
      if (!force && now - lastFetchedAtRef.current < 4000) return;
      lastFetchedAtRef.current = now;
      getPublicPartnershipStats().then((result) => {
        if (active && result) {
          setStats(result);
        }
      });
    };

    refreshStats(true);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshStats(false);
      }
    };
    const handleFocus = () => refreshStats(false);
    const handleStatsUpdated = () => refreshStats(true);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('partnership_stats_updated', handleStatsUpdated);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshStats(true);
      }
    }, 30000);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('partnership_stats_updated', handleStatsUpdated);
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hasLoadedStats = stats !== null;
  const suffix = hasLoadedStats && stats.showPlusSuffix !== false ? '+' : '';
  const statItems = [
    { label: 'Registered Companies', value: stats?.registeredCompanies ?? 0 },
    { label: 'Business Partners', value: stats?.businessPartners ?? 0 },
    { label: 'Active Campaigns', value: stats?.activeCampaigns ?? 0 },
  ];

  return (
    <section
      aria-labelledby="home-hero-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 lg:pt-12"
    >
      <div className="pb-10 sm:pb-12 border-b border-[#E5E0D8]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Editorial Positioning + Global Research Search */}
          <div className="lg:col-span-7 space-y-6">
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
            <GlobalSearchBar variant="hero" showAdvertiseButton />

            {/* Verified Platform Commercial & Partnership Statistics */}
            <dl
              ref={statsRef}
              aria-label="Platform partnership and commercial activity statistics"
              className="grid grid-cols-3 divide-x divide-[#E5E0D8] pt-4 border-t border-[#E5E0D8]/80"
            >
              {statItems.map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col justify-between px-3 sm:px-5 first:pl-0 last:pr-0"
                >
                  <dd className="font-serif text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[#1E3A5F] tabular-nums leading-none">
                    <AnimatedStatNumber
                      value={item.value}
                      animate={isVisible && hasLoadedStats}
                      suffix={suffix}
                    />
                  </dd>
                  <div className="mt-2 flex flex-col gap-1">
                    <span aria-hidden="true" className="block w-5 h-[2px] rounded-full bg-[#A47732]" />
                    <dt className="text-[11px] sm:text-xs font-medium text-[#5C5A55] leading-snug">
                      {item.label}
                    </dt>
                  </div>
                </div>
              ))}
            </dl>
          </div>

          {/* Right: Editorial Real Estate Photography (Optimized LCP Element) */}
          <div className="lg:col-span-5">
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
