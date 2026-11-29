import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GlobalMarketComparisonReport } from '../../types';
import {
  GLOBAL_MARKETS_CHANNEL,
  GLOBAL_MARKETS_UPDATED_EVENT,
  getCachedPublishedMarketComparisonsSnapshot,
  getPublishedMarketComparisons,
} from '../../services/globalMarketsService';
import { prefetchRoute } from '../../lib/routePrefetch';
import ComparisonMarketCard from './ComparisonMarketCard';

interface HeadToHeadComparisonsSectionProps {
  maxComparisons?: number;
}

export default function HeadToHeadComparisonsSection({
  maxComparisons = 3,
}: HeadToHeadComparisonsSectionProps) {
  const initialSnapshot = getCachedPublishedMarketComparisonsSnapshot();
  const initialSorted = initialSnapshot
    ? [...initialSnapshot.comparisons]
        .sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)))
        .slice(0, maxComparisons)
    : [];
  const [comparisons, setComparisons] = useState<GlobalMarketComparisonReport[]>(initialSorted);
  const [loading, setLoading] = useState(!initialSnapshot);

  const loadComparisons = useCallback(async (isInitial = false, forceRefresh = false) => {
    if (isInitial && !getCachedPublishedMarketComparisonsSnapshot()) {
      setLoading(true);
    }
    try {
      const allRes = await getPublishedMarketComparisons({ forceRefresh });
      const allList = Array.isArray(allRes.comparisons) ? allRes.comparisons : [];
      const sorted = [...allList].sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)));
      setComparisons(sorted.slice(0, maxComparisons));
    } catch {
      if (isInitial) {
        setComparisons([]);
      }
    } finally {
      if (isInitial) {
        setLoading(false);
      }
    }
  }, [maxComparisons]);

  useEffect(() => {
    loadComparisons(true, false);
  }, [loadComparisons]);

  useEffect(() => {
    const handleUpdate = () => {
      loadComparisons(false, true);
    };

    window.addEventListener(GLOBAL_MARKETS_UPDATED_EVENT, handleUpdate);

    let broadcastChannel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        broadcastChannel = new BroadcastChannel(GLOBAL_MARKETS_CHANNEL);
        broadcastChannel.onmessage = handleUpdate;
      } catch {
        broadcastChannel = null;
      }
    }

    return () => {
      window.removeEventListener(GLOBAL_MARKETS_UPDATED_EVENT, handleUpdate);
      if (broadcastChannel) {
        broadcastChannel.close();
      }
    };
  }, [loadComparisons]);

  if (!loading && comparisons.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="head-to-head-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5 sm:space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#E5E0D8] pb-4">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">
            Head-to-Head Research
          </p>
          <h2
            id="head-to-head-heading"
            className="text-2xl sm:text-3xl font-serif font-semibold text-[#141413]"
          >
            City Market Comparisons
          </h2>
        </div>

        <Link
          to="/global-markets#city-comparisons"
          onMouseEnter={() => prefetchRoute('/global-markets')}
          onFocus={() => prefetchRoute('/global-markets')}
          onTouchStart={() => prefetchRoute('/global-markets')}
          className="inline-flex items-center min-h-[36px] text-xs font-semibold text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0"
        >
          Explore All Comparisons &rarr;
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div
            aria-hidden="true"
            className="flex flex-col justify-between bg-white border border-[#E5E0D8] rounded-md overflow-hidden animate-pulse"
          >
            <div className="p-2.5 pb-0">
              <div className="h-24 sm:h-28 w-full grid grid-cols-2 gap-1.5">
                <div className="h-full w-full rounded-[5px] bg-[#0F233D]/85" />
                <div className="h-full w-full rounded-[5px] bg-[#132946]/85" />
              </div>
            </div>
            <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-h-[100px] bg-[#FAF8F5] border border-[#E5E0D8] rounded-[5px]" />
                <div className="min-h-[100px] bg-[#FAF8F5] border border-[#E5E0D8] rounded-[5px]" />
              </div>
              <div className="pt-2 border-t border-[#F0ECE1] min-h-[38px] flex items-center justify-between gap-2">
                <div className="h-3.5 w-28 rounded bg-[#FAF8F5]" />
                <div className="h-7 w-28 rounded bg-[#EBE6DF]" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {comparisons.map((comparison) => (
            <ComparisonMarketCard key={comparison.id} comparison={comparison} />
          ))}
        </div>
      )}
    </section>
  );
}
