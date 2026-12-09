import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getCachedSiteSettingsSnapshot, getSiteSettings } from '../../services/editorialService';
import { evaluateAdSensePageEligibility } from '../../lib/languagePolicy';
import { SiteSettings } from '../../types';

interface AdPlacementProps {
  slotName: string;
  format?: 'leaderboard' | 'inline';
}

export default function AdPlacement({ slotName, format = 'leaderboard' }: AdPlacementProps) {
  const location = useLocation();
  const [settings, setSettings] = useState<SiteSettings | null>(() => getCachedSiteSettingsSnapshot());
  const [loaded, setLoaded] = useState<boolean>(() => Boolean(getCachedSiteSettingsSnapshot()));

  useEffect(() => {
    let active = true;
    getSiteSettings()
      .then((res) => {
        if (active) {
          setSettings(res);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasValidNumericSlot = /^\d{6,20}$/.test((slotName || '').trim());
  const runtimePolicy =
    typeof window !== 'undefined' ? window.__amaanAdSensePolicy : undefined;
  const docLang =
    typeof document !== 'undefined' ? document.documentElement.lang || 'und' : 'und';
  const effectiveLang =
    runtimePolicy && runtimePolicy.pathname === location.pathname
      ? runtimePolicy.lang
      : docLang;
  const eligibility = evaluateAdSensePageEligibility({
    pathname: location.pathname,
    lang: effectiveLang,
    adsenseEnabled: settings?.adsense_enabled,
  });

  if (
    !hasValidNumericSlot ||
    !loaded ||
    !settings?.adsense_enabled ||
    !settings?.adsense_client_id ||
    !eligibility.eligible ||
    (runtimePolicy && runtimePolicy.pathname === location.pathname && !runtimePolicy.allowed)
  ) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      className={`w-full border border-[#E5E0D8] bg-[#F4F1EB] rounded px-4 py-3 text-center ${
        format === 'leaderboard' ? 'min-h-[116px]' : 'min-h-[126px]'
      } flex flex-col items-center justify-center`}
    >
      <span className="text-[11px] uppercase tracking-widest text-[#7A7770] font-medium mb-1">
        Advertisement
      </span>
      <div
        className={`w-full flex items-center justify-center text-xs text-[#5C5A55] font-mono ${
          format === 'leaderboard' ? 'min-h-[90px]' : 'min-h-[100px]'
        }`}
      >
        <ins
          className="adsbygoogle block w-full min-h-[90px]"
          data-ad-client={settings.adsense_client_id}
          data-ad-slot={slotName.trim()}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
