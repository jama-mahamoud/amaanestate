import {
  evaluateAdSensePageEligibility,
  isAdSenseEligiblePath,
  isLanguageSupportedByAdSense,
  OFFICIAL_ADSENSE_PUBLISHER_ID,
} from './languagePolicy';

export interface AdSenseRuntimePolicy {
  allowed: boolean;
  lang: string;
  pathname: string;
  reason: string;
  updatedAt: string;
}

declare global {
  interface Window {
    __amaanAdSensePolicy?: AdSenseRuntimePolicy;
    adsbygoogle?: any[];
  }
}

const RELOAD_GUARD_KEY = 'amaan_adsense_clean_reload_href';
const RELOAD_GUARD_WINDOW_MS = 10_000;

let pendingScheduleTimer: ReturnType<typeof setTimeout> | null = null;
let pendingIdleHandle: number | null = null;
let lastSyncKey = '';
let bfcacheGuardInstalled = false;

function cancelScheduledLoad(): void {
  if (pendingScheduleTimer !== null) {
    clearTimeout(pendingScheduleTimer);
    pendingScheduleTimer = null;
  }
  if (
    pendingIdleHandle !== null &&
    typeof window !== 'undefined' &&
    'cancelIdleCallback' in window
  ) {
    (window as any).cancelIdleCallback(pendingIdleHandle);
    pendingIdleHandle = null;
  }
}

export function hasExecutedAdSenseRuntime(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const loadedScript = Boolean(
    document.querySelector('script[src*="pagead/js/adsbygoogle.js"]')
  );
  const autoAdsDomPresent = Boolean(
    document.querySelector(
      '.google-auto-placed, ins.adsbygoogle, iframe[src*="googlesyndication"], iframe[src*="doubleclick"], iframe[id^="aswift_"], ins[id^="gpt_unit"]'
    )
  );
  const adsArray = window.adsbygoogle as any;
  const arrayLoaded = Boolean(
    adsArray &&
      (typeof adsArray.loaded !== 'undefined' ||
        typeof adsArray.pauseAdRequests !== 'undefined' ||
        (Array.isArray(adsArray) && adsArray.length > 0))
  );
  return loadedScript || autoAdsDomPresent || arrayLoaded;
}

export function purgeAdSensePlacementNodesOnly(): void {
  if (typeof document === 'undefined') return;
  const selectors = [
    'ins.adsbygoogle',
    '.google-auto-placed',
    'iframe[src*="googlesyndication"]',
    'iframe[src*="doubleclick"]',
    'iframe[id^="aswift_"]',
    'ins[id^="gpt_unit"]',
  ];
  document.querySelectorAll(selectors.join(', ')).forEach((node) => {
    try {
      node.remove();
    } catch {
      // ignore DOM removal error
    }
  });
}

export function purgeAdSenseDomElements(): void {
  if (typeof document === 'undefined') return;
  const selectors = [
    'script[src*="pagead/js/adsbygoogle.js"]',
    'ins.adsbygoogle',
    '.google-auto-placed',
    'iframe[src*="googlesyndication"]',
    'iframe[src*="doubleclick"]',
    'iframe[id^="aswift_"]',
    'ins[id^="gpt_unit"]',
  ];
  document.querySelectorAll(selectors.join(', ')).forEach((node) => {
    try {
      node.remove();
    } catch {
      // ignore DOM removal error
    }
  });
}

function injectAdSenseScriptNow(clientId: string): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (!window.__amaanAdSensePolicy?.allowed) return;
  if (document.querySelector('script[src*="pagead/js/adsbygoogle.js"]')) return;

  const cleanClient = (clientId || OFFICIAL_ADSENSE_PUBLISHER_ID).trim() || OFFICIAL_ADSENSE_PUBLISHER_ID;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    cleanClient
  )}`;
  document.head.appendChild(script);
}

function scheduleAdSenseScriptLoad(clientId: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.querySelector('script[src*="pagead/js/adsbygoogle.js"]')) return;

  cancelScheduledLoad();

  const trigger = () => {
    if (!window.__amaanAdSensePolicy?.allowed) return;
    if ('requestIdleCallback' in window) {
      pendingIdleHandle = (window as any).requestIdleCallback(
        () => injectAdSenseScriptNow(clientId),
        { timeout: 1200 }
      );
    } else {
      pendingScheduleTimer = setTimeout(() => injectAdSenseScriptNow(clientId), 200);
    }
  };

  if (document.readyState === 'complete') {
    trigger();
  } else {
    window.addEventListener('load', trigger, { once: true });
    pendingScheduleTimer = setTimeout(() => injectAdSenseScriptNow(clientId), 3500);
  }
}

function clearReloadGuard(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RELOAD_GUARD_KEY);
  } catch {
    // ignore
  }
}

function attemptSingleCleanReloadForDisallowedRoute(): void {
  if (typeof window === 'undefined') return;
  try {
    const currentHref = window.location.href;
    const rawGuard = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (rawGuard) {
      const parsed = JSON.parse(rawGuard) as { href?: string; ts?: number };
      if (
        parsed?.href === currentHref &&
        typeof parsed?.ts === 'number' &&
        Date.now() - parsed.ts < RELOAD_GUARD_WINDOW_MS
      ) {
        return;
      }
    }
    window.sessionStorage.setItem(
      RELOAD_GUARD_KEY,
      JSON.stringify({ href: currentHref, ts: Date.now() })
    );
    window.location.replace(currentHref);
  } catch {
    // ignore sessionStorage / navigation restrictions
  }
}

export function installAdSenseBFCacheGuard(): void {
  if (typeof window === 'undefined' || bfcacheGuardInstalled) return;
  bfcacheGuardInstalled = true;

  window.addEventListener('pageshow', (event: PageTransitionEvent) => {
    if (!event.persisted) return;

    const pathname = window.location.pathname || '/';
    const docLang = document.documentElement?.lang || '';
    const lastPolicy = window.__amaanAdSensePolicy;

    const pathAllowed = isAdSenseEligiblePath(pathname);
    const langAllowed =
      lastPolicy && lastPolicy.pathname === pathname
        ? lastPolicy.allowed
        : docLang
        ? isLanguageSupportedByAdSense(docLang)
        : true;

    if ((!pathAllowed || !langAllowed) && hasExecutedAdSenseRuntime()) {
      cancelScheduledLoad();
      purgeAdSenseDomElements();
      attemptSingleCleanReloadForDisallowedRoute();
    } else if (pathAllowed && langAllowed) {
      clearReloadGuard();
    }
  });
}

export function prepareAdSenseForRouteNavigation(pathname: string): void {
  if (typeof window === 'undefined') return;
  installAdSenseBFCacheGuard();
  cancelScheduledLoad();

  if (!isAdSenseEligiblePath(pathname)) {
    const hadExecutedRuntime = hasExecutedAdSenseRuntime();
    purgeAdSenseDomElements();
    if (hadExecutedRuntime) {
      attemptSingleCleanReloadForDisallowedRoute();
    } else {
      clearReloadGuard();
    }
    return;
  }

  // While async article data loads on /articles/* or /news/*, immediately strip
  // any Auto Ads placements from the previous route without dropping <script> yet
  // (English -> English stays SPA-fast; English -> Somali reloads cleanly once ready).
  if (
    (pathname.startsWith('/articles/') || pathname.startsWith('/news/')) &&
    hasExecutedAdSenseRuntime()
  ) {
    purgeAdSensePlacementNodesOnly();
  }
}

export function getAdSenseRuntimePolicy(): AdSenseRuntimePolicy | null {
  if (typeof window === 'undefined') return null;
  return window.__amaanAdSensePolicy || null;
}

export function syncAdSenseForCurrentRoute(params: {
  pathname: string;
  lang?: string | null;
  noIndex?: boolean;
  isNotFound?: boolean;
  clientId?: string | null;
  adsenseEnabled?: boolean;
  deferLoad?: boolean;
}): AdSenseRuntimePolicy {
  installAdSenseBFCacheGuard();

  const decision = evaluateAdSensePageEligibility({
    pathname: params.pathname,
    lang: params.lang,
    noIndex: params.noIndex,
    isNotFound: params.isNotFound,
    adsenseEnabled: params.adsenseEnabled,
  });

  const policy: AdSenseRuntimePolicy = {
    allowed: decision.eligible,
    lang: decision.normalizedLang,
    pathname: params.pathname,
    reason: decision.reason,
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    window.__amaanAdSensePolicy = policy;
  }

  const syncKey = `${policy.allowed}|${policy.lang}|${policy.pathname}|${policy.reason}`;
  if (syncKey === lastSyncKey && policy.allowed) {
    return policy;
  }
  lastSyncKey = syncKey;

  if (!policy.allowed) {
    cancelScheduledLoad();
    const hadExecutedRuntime = hasExecutedAdSenseRuntime();
    purgeAdSenseDomElements();
    // If Auto Ads / adsbygoogle.js already initialized in this window during prior SPA
    // navigation (e.g. English article -> Somali article via React Link or Back/Forward),
    // reload once so Google Auto Ads timers and globals are 100% absent from memory.
    if (hadExecutedRuntime) {
      attemptSingleCleanReloadForDisallowedRoute();
    } else {
      // Disallowed document confirmed clean with zero AdSense runtime in memory:
      // clear reload guard so subsequent Back -> Forward cycles work seamlessly.
      clearReloadGuard();
    }
    return policy;
  }

  clearReloadGuard();

  const clientId = (params.clientId || OFFICIAL_ADSENSE_PUBLISHER_ID).trim() || OFFICIAL_ADSENSE_PUBLISHER_ID;
  if (params.deferLoad === false) {
    injectAdSenseScriptNow(clientId);
  } else {
    scheduleAdSenseScriptLoad(clientId);
  }

  return policy;
}
