export type CookieConsentChoice = 'all' | 'essential';

export const COOKIE_CONSENT_STORAGE_KEY = 'amaan_cookie_consent_v1';
export const OPEN_COOKIE_PREFERENCES_EVENT = 'amaan:open-cookie-preferences';
export const CLARITY_PROJECT_TAG_URL = 'https://www.clarity.ms/tag/zkabf6d1rt?ref=gtm';

export const EEA_UK_CH_COUNTRY_CODES = new Set<string>([
  'AT',
  'BE',
  'BG',
  'CH',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'FI',
  'FR',
  'GB',
  'GR',
  'HR',
  'HU',
  'IE',
  'IS',
  'IT',
  'LI',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'NO',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
]);

export const EEA_UK_CH_TIMEZONES = new Set<string>([
  'Arctic/Longyearbyen',
  'Atlantic/Azores',
  'Atlantic/Canary',
  'Atlantic/Faroe',
  'Atlantic/Madeira',
  'Atlantic/Reykjavik',
  'Europe/Amsterdam',
  'Europe/Andorra',
  'Europe/Athens',
  'Europe/Belfast',
  'Europe/Berlin',
  'Europe/Bratislava',
  'Europe/Brussels',
  'Europe/Bucharest',
  'Europe/Budapest',
  'Europe/Busingen',
  'Europe/Copenhagen',
  'Europe/Dublin',
  'Europe/Gibraltar',
  'Europe/Guernsey',
  'Europe/Helsinki',
  'Europe/Isle_of_Man',
  'Europe/Jersey',
  'Europe/Lisbon',
  'Europe/Ljubljana',
  'Europe/London',
  'Europe/Luxembourg',
  'Europe/Madrid',
  'Europe/Malta',
  'Europe/Mariehamn',
  'Europe/Monaco',
  'Europe/Nicosia',
  'Europe/Oslo',
  'Europe/Paris',
  'Europe/Prague',
  'Europe/Riga',
  'Europe/Rome',
  'Europe/San_Marino',
  'Europe/Sofia',
  'Europe/Stockholm',
  'Europe/Tallinn',
  'Europe/Vaduz',
  'Europe/Vatican',
  'Europe/Vienna',
  'Europe/Vilnius',
  'Europe/Warsaw',
  'Europe/Zagreb',
  'Europe/Zurich',
]);

export interface ConsentRuntimeState {
  choice: CookieConsentChoice | null;
  analyticsGranted: boolean;
  adStorageGranted: boolean;
  restrictedRegion: boolean;
  storageAvailable: boolean;
  clarityScriptUrl: string | null;
  blockedClarityScripts: string[];
}

declare global {
  interface Window {
    __amaanConsentState?: ConsentRuntimeState;
    __amaanClarityGuardInstalled?: boolean;
    clarity?: ((command: string, ...args: unknown[]) => void) & { q?: unknown[]; v?: unknown };
  }
}

let inMemoryConsentFallback: CookieConsentChoice | null = null;
let storageWriteFailed = false;

export function resetConsentRuntimeForTests(): void {
  inMemoryConsentFallback = null;
  storageWriteFailed = false;
}

export function isMicrosoftClarityUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  return /(^|\/\/|\.)clarity\.ms(\/|$|\?)/i.test(rawUrl.trim());
}

export function isClarityTagScriptUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  return /clarity\.ms\/tag\//i.test(rawUrl.trim());
}

export function isRestrictedConsentCountryCode(countryCode?: string | null): boolean {
  if (!countryCode || typeof countryCode !== 'string') return false;
  return EEA_UK_CH_COUNTRY_CODES.has(countryCode.trim().toUpperCase());
}

export function isRestrictedConsentRegionInBrowser(): boolean {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="amaan-consent-region"]');
    const content = (meta?.getAttribute('content') || '').trim().toLowerCase();
    if (content === 'eea-restricted') return true;
    if (content === 'standard') return false;
  }

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && (EEA_UK_CH_TIMEZONES.has(tz) || tz === 'Asia/Nicosia')) {
      return true;
    }
  } catch {
    // Ignore Intl lookup errors
  }

  return false;
}

export function resolveEffectiveConsentFlags(
  choice: CookieConsentChoice | null,
  restrictedRegion: boolean,
  storageAvailable = true
): {
  analyticsGranted: boolean;
  adStorageGranted: boolean;
} {
  if (choice === 'all') {
    return { analyticsGranted: true, adStorageGranted: true };
  }
  if (choice === 'essential') {
    return { analyticsGranted: false, adStorageGranted: false };
  }
  if (!storageAvailable) {
    return { analyticsGranted: false, adStorageGranted: false };
  }
  const defaultGranted = !restrictedRegion;
  return { analyticsGranted: defaultGranted, adStorageGranted: defaultGranted };
}

function pushToDataLayer(entry: unknown): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as { dataLayer?: unknown[] };
  win.dataLayer = win.dataLayer || [];
  win.dataLayer.push(entry);
}

function readStoredConsentWithStatus(): {
  choice: CookieConsentChoice | null;
  storageAvailable: boolean;
} {
  if (typeof window === 'undefined') {
    return { choice: inMemoryConsentFallback, storageAvailable: false };
  }
  try {
    if (!window.localStorage || typeof window.localStorage.getItem !== 'function') {
      return { choice: inMemoryConsentFallback, storageAvailable: false };
    }
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (raw === 'all' || raw === 'essential') {
      inMemoryConsentFallback = raw;
      return { choice: raw, storageAvailable: true };
    }
    return {
      choice: storageWriteFailed ? inMemoryConsentFallback : null,
      storageAvailable: true,
    };
  } catch {
    return { choice: inMemoryConsentFallback, storageAvailable: false };
  }
}

export function getStoredCookieConsent(): CookieConsentChoice | null {
  return readStoredConsentWithStatus().choice;
}

export function getConsentRuntimeState(): ConsentRuntimeState {
  const { choice: stored, storageAvailable } = readStoredConsentWithStatus();
  if (typeof window !== 'undefined' && window.__amaanConsentState) {
    const restrictedRegion = window.__amaanConsentState.restrictedRegion;
    const effectiveStorageAvailable =
      window.__amaanConsentState.storageAvailable === false ? false : storageAvailable;
    const effective = resolveEffectiveConsentFlags(
      stored,
      restrictedRegion,
      effectiveStorageAvailable
    );
    window.__amaanConsentState.choice = stored;
    window.__amaanConsentState.storageAvailable = effectiveStorageAvailable;
    window.__amaanConsentState.analyticsGranted = effective.analyticsGranted;
    window.__amaanConsentState.adStorageGranted = effective.adStorageGranted;
    if (window.__amaanConsentState.clarityScriptUrl === undefined) {
      window.__amaanConsentState.clarityScriptUrl = null;
    }
    if (!Array.isArray(window.__amaanConsentState.blockedClarityScripts)) {
      window.__amaanConsentState.blockedClarityScripts = [];
    }
    return window.__amaanConsentState;
  }

  const restrictedRegion = isRestrictedConsentRegionInBrowser();
  const effective = resolveEffectiveConsentFlags(stored, restrictedRegion, storageAvailable);
  const state: ConsentRuntimeState = {
    choice: stored,
    analyticsGranted: effective.analyticsGranted,
    adStorageGranted: effective.adStorageGranted,
    restrictedRegion,
    storageAvailable,
    clarityScriptUrl: null,
    blockedClarityScripts: [],
  };
  if (typeof window !== 'undefined') {
    window.__amaanConsentState = state;
  }
  return state;
}

function recordKnownClarityUrl(state: ConsentRuntimeState, candidateUrl?: string | null): void {
  if (!candidateUrl || !isMicrosoftClarityUrl(candidateUrl)) return;
  const trimmed = candidateUrl.trim();
  if (isClarityTagScriptUrl(trimmed) || !state.clarityScriptUrl) {
    state.clarityScriptUrl = trimmed;
  }
}

function clearClarityCookiesAndNodes(state: ConsentRuntimeState): void {
  if (typeof document === 'undefined') return;

  document.querySelectorAll('script[src*="clarity.ms"]').forEach((node) => {
    const el = node as Partial<HTMLScriptElement>;
    const rawSrc =
      el.src || (typeof el.getAttribute === 'function' ? el.getAttribute('src') : '') || '';
    if (rawSrc) {
      recordKnownClarityUrl(state, rawSrc);
    }
    try {
      node.remove();
    } catch {
      // Ignore DOM cleanup failure
    }
  });

  if (typeof window !== 'undefined' && window.clarity && Array.isArray(window.clarity.q)) {
    window.clarity.q.length = 0;
  }

  const hostParts = (typeof window !== 'undefined' ? window.location.hostname : '').split('.');
  const domains = ['', typeof window !== 'undefined' ? window.location.hostname : ''];
  if (hostParts.length >= 2) {
    domains.push(`.${hostParts.slice(-2).join('.')}`);
  }

  for (const cookieName of ['_clck', '_clsk', 'CLID', 'ANONCHK', 'MR', 'MUID', 'SM']) {
    for (const domain of new Set(domains)) {
      const domainAttr = domain ? `; domain=${domain}` : '';
      try {
        document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainAttr}; SameSite=Lax`;
      } catch {
        // Ignore cookie clearing restriction
      }
    }
  }
}

export function syncMicrosoftClarityWithConsent(analyticsGranted: boolean, adStorageGranted: boolean): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const state = getConsentRuntimeState();
  state.analyticsGranted = analyticsGranted;
  state.adStorageGranted = adStorageGranted;

  const consentV2Payload = {
    ad_Storage: adStorageGranted ? 'granted' : 'denied',
    analytics_Storage: analyticsGranted ? 'granted' : 'denied',
  };

  if (!analyticsGranted) {
    if (typeof window.clarity === 'function') {
      try {
        window.clarity('consentv2', consentV2Payload);
        window.clarity('consent', false);
      } catch {
        // Ignore Clarity API errors
      }
    }
    clearClarityCookiesAndNodes(state);
    return;
  }

  if (typeof window.clarity === 'function') {
    try {
      window.clarity('consentv2', consentV2Payload);
      window.clarity('consent', true);
    } catch {
      // Ignore Clarity API errors
    }
  }

  // Pick a preserved Clarity tag URL (from blocked attempt or prior revocation)
  const blockedUrls = [...state.blockedClarityScripts];
  state.blockedClarityScripts.length = 0;

  const preferredUrl =
    blockedUrls.find((url) => isClarityTagScriptUrl(url)) ||
    (state.clarityScriptUrl && isClarityTagScriptUrl(state.clarityScriptUrl)
      ? state.clarityScriptUrl
      : null) ||
    blockedUrls[0] ||
    state.clarityScriptUrl;

  if (preferredUrl) {
    recordKnownClarityUrl(state, preferredUrl);
  }

  const existingTagScript = document.querySelector('script[src*="clarity.ms/tag/"]');
  const existingAnyClarityScript =
    existingTagScript || document.querySelector('script[src*="clarity.ms"]');
  const clarityRuntimeInitialized =
    typeof window.clarity === 'function' && Boolean(window.clarity.v);

  if (
    !existingAnyClarityScript &&
    !clarityRuntimeInitialized &&
    preferredUrl &&
    isMicrosoftClarityUrl(preferredUrl)
  ) {
    const script = document.createElement('script');
    script.async = true;
    script.src = preferredUrl;
    document.head.appendChild(script);
  }
}

export function installClarityConsentGuard(): void {
  if (typeof window === 'undefined' || typeof Node === 'undefined') return;
  if (window.__amaanClarityGuardInstalled) return;
  window.__amaanClarityGuardInstalled = true;

  getConsentRuntimeState();

  const origAppendChild = Node.prototype.appendChild;
  const origInsertBefore = Node.prototype.insertBefore;

  const shouldInterceptClarityNode = (node: Node): boolean => {
    const el = node as Partial<HTMLScriptElement>;
    if (!el || !el.tagName || String(el.tagName).toUpperCase() !== 'SCRIPT') return false;
    const rawSrc =
      el.src || (typeof el.getAttribute === 'function' ? el.getAttribute('src') : '') || '';
    if (!isMicrosoftClarityUrl(rawSrc)) return false;

    const current = getConsentRuntimeState();
    recordKnownClarityUrl(current, rawSrc);

    if (current.analyticsGranted) {
      if (
        isClarityTagScriptUrl(rawSrc) &&
        typeof document !== 'undefined' &&
        typeof document.querySelector === 'function' &&
        document.querySelector('script[src*="clarity.ms/tag/"]')
      ) {
        return true;
      }
      return false;
    }

    if (!current.blockedClarityScripts.includes(rawSrc)) {
      current.blockedClarityScripts.push(rawSrc);
    }
    return true;
  };

  Node.prototype.appendChild = function <T extends Node>(node: T): T {
    if (shouldInterceptClarityNode(node)) {
      return node;
    }
    return origAppendChild.call(this, node) as T;
  };

  Node.prototype.insertBefore = function <T extends Node>(node: T, child: Node | null): T {
    if (shouldInterceptClarityNode(node)) {
      return node;
    }
    return origInsertBefore.call(this, node, child) as T;
  };
}

export function applyGoogleConsentUpdate(choice: CookieConsentChoice): void {
  if (typeof window === 'undefined') return;

  const state = getConsentRuntimeState();
  state.choice = choice;
  state.analyticsGranted = choice === 'all';
  state.adStorageGranted = choice === 'all';

  const granted = choice === 'all' ? 'granted' : 'denied';
  const payload = {
    ad_storage: granted,
    ad_user_data: granted,
    ad_personalization: granted,
    analytics_storage: granted,
  };

  function gtag(...args: unknown[]) {
    pushToDataLayer(args);
  }

  gtag('consent', 'update', payload);
  pushToDataLayer({
    event: 'amaan_consent_update',
    consent_choice: choice,
    analytics_storage: granted,
    ad_storage: granted,
  });

  syncMicrosoftClarityWithConsent(state.analyticsGranted, state.adStorageGranted);
}

export function saveCookieConsentChoice(choice: CookieConsentChoice): void {
  inMemoryConsentFallback = choice;
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage && typeof window.localStorage.setItem === 'function') {
      window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, choice);
      storageWriteFailed = false;
    } else {
      storageWriteFailed = true;
    }
  } catch {
    storageWriteFailed = true;
  }
  applyGoogleConsentUpdate(choice);
}

export function openCookiePreferences(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
}
