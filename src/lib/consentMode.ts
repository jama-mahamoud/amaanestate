export type CookieConsentChoice = 'all' | 'essential';

export const COOKIE_CONSENT_STORAGE_KEY = 'amaan_cookie_consent_v1';
export const GOOGLE_CMP_ACTIVE_STORAGE_KEY = 'amaan_google_cmp_active_v1';
export const GOOGLE_CMP_STATE_EVENT = 'amaan:google-cmp-state-change';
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

export interface TcfDataLike {
  gdprApplies?: boolean;
  eventStatus?: string;
  tcString?: string;
  purpose?: {
    consents?: Record<string, boolean | undefined>;
  };
}

export interface GoogleFcApiLike {
  callbackQueue?: Array<(() => void) | Record<string, () => void>>;
  showRevocationMessage?: () => void;
  getGoogleConsentModeValues?: () => unknown;
  usstatesoptout?: {
    overrideDnsLink?: boolean;
    openConfirmationDialog?: (callback?: (optedOut: boolean) => void) => void;
  };
}

export interface GppSectionRecord {
  SaleOptOut?: number;
  SharingOptOut?: number;
  TargetedAdvertisingOptOut?: number;
  Gpc?: boolean;
  [key: string]: unknown;
}

export interface GppPingDataLike {
  applicableSections?: number[];
  parsedSections?: Record<string, GppSectionRecord | GppSectionRecord[] | undefined>;
}

export interface GppEventDataLike {
  eventName?: string;
  pingData?: GppPingDataLike;
}

export interface ConsentRuntimeState {
  choice: CookieConsentChoice | null;
  analyticsGranted: boolean;
  adStorageGranted: boolean;
  restrictedRegion: boolean;
  storageAvailable: boolean;
  clarityScriptUrl: string | null;
  blockedClarityScripts: string[];
  googleCmpManaged?: boolean | null;
  googleCmpPurpose1Granted?: boolean | null;
  gpcActive?: boolean;
  usOptOutActive?: boolean;
  gppManaged?: boolean;
}

declare global {
  interface Window {
    __amaanConsentState?: ConsentRuntimeState;
    __amaanClarityGuardInstalled?: boolean;
    __amaanGoogleCmpBridgeInstalled?: boolean;
    __amaanTcfListenerRegistered?: boolean;
    __amaanGppListenerRegistered?: boolean;
    googlefc?: GoogleFcApiLike;
    __tcfapi?: (
      command: string,
      version: number,
      callback: (tcData: TcfDataLike | null, success: boolean) => void
    ) => void;
    __gpp?: (
      command: string,
      callback?: (data: GppEventDataLike | null, success: boolean) => void,
      parameter?: unknown
    ) => unknown;
    clarity?: ((command: string, ...args: unknown[]) => void) & { q?: unknown[]; v?: unknown };
  }
}

let inMemoryConsentFallback: CookieConsentChoice | null = null;
let storageWriteFailed = false;

export function resetConsentRuntimeForTests(): void {
  inMemoryConsentFallback = null;
  storageWriteFailed = false;
  if (typeof window !== 'undefined') {
    delete window.__amaanGoogleCmpBridgeInstalled;
    delete window.__amaanTcfListenerRegistered;
    delete window.__amaanGppListenerRegistered;
    if (window.__amaanConsentState) {
      window.__amaanConsentState.googleCmpManaged = null;
      window.__amaanConsentState.googleCmpPurpose1Granted = null;
      window.__amaanConsentState.gpcActive = false;
      window.__amaanConsentState.usOptOutActive = false;
      window.__amaanConsentState.gppManaged = false;
    }
  }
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

export function isGlobalPrivacyControlActive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean((window as unknown as { navigator?: { globalPrivacyControl?: unknown } }).navigator?.globalPrivacyControl === true);
  } catch {
    return false;
  }
}

export function isClarityPermitted(state: ConsentRuntimeState): boolean {
  if (state.analyticsGranted !== true) return false;
  const explicitTcfGrant =
    state.googleCmpManaged === true && state.googleCmpPurpose1Granted === true;
  if (!explicitTcfGrant && (state.gpcActive === true || state.usOptOutActive === true)) {
    return false;
  }
  return true;
}

export function resolveEffectiveConsentFlags(
  choice: CookieConsentChoice | null,
  restrictedRegion: boolean,
  storageAvailable = true,
  gpcActive = false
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
  return {
    analyticsGranted: defaultGranted,
    adStorageGranted: defaultGranted && !gpcActive,
  };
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
  const browserGpc = isGlobalPrivacyControlActive();
  if (typeof window !== 'undefined' && window.__amaanConsentState) {
    const restrictedRegion = window.__amaanConsentState.restrictedRegion;
    const effectiveStorageAvailable =
      window.__amaanConsentState.storageAvailable === false ? false : storageAvailable;
    const gpcActive = browserGpc || window.__amaanConsentState.gpcActive === true;
    const usOptOutActive =
      window.__amaanConsentState.gppManaged === true
        ? window.__amaanConsentState.usOptOutActive === true || gpcActive
        : gpcActive || window.__amaanConsentState.usOptOutActive === true;
    const effective =
      window.__amaanConsentState.googleCmpManaged === true &&
      typeof window.__amaanConsentState.googleCmpPurpose1Granted === 'boolean'
        ? {
            analyticsGranted: window.__amaanConsentState.googleCmpPurpose1Granted,
            adStorageGranted: window.__amaanConsentState.googleCmpPurpose1Granted,
          }
        : resolveEffectiveConsentFlags(
            stored,
            restrictedRegion,
            effectiveStorageAvailable,
            usOptOutActive
          );
    window.__amaanConsentState.choice = stored;
    window.__amaanConsentState.storageAvailable = effectiveStorageAvailable;
    window.__amaanConsentState.gpcActive = gpcActive;
    window.__amaanConsentState.usOptOutActive = usOptOutActive;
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
  const effective = resolveEffectiveConsentFlags(
    stored,
    restrictedRegion,
    storageAvailable,
    browserGpc
  );
  const state: ConsentRuntimeState = {
    choice: stored,
    analyticsGranted: effective.analyticsGranted,
    adStorageGranted: effective.adStorageGranted,
    restrictedRegion,
    storageAvailable,
    clarityScriptUrl: null,
    blockedClarityScripts: [],
    gpcActive: browserGpc,
    usOptOutActive: browserGpc,
    gppManaged: false,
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
  const clarityAllowed = isClarityPermitted(state);

  const consentV2Payload = {
    ad_Storage: adStorageGranted ? 'granted' : 'denied',
    analytics_Storage: clarityAllowed ? 'granted' : 'denied',
  };

  if (!clarityAllowed) {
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

    if (isClarityPermitted(current)) {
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

  gtag('set', 'ads_data_redaction', choice !== 'all');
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

export function canShowGoogleRevocationMessage(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof window.googlefc?.showRevocationMessage === 'function';
}

export function isGoogleCmpManagingRegion(): boolean {
  if (typeof window === 'undefined') return false;
  const state = getConsentRuntimeState();
  if (state.googleCmpManaged === true) return true;
  if (state.googleCmpManaged === false) return false;
  if (state.restrictedRegion && canShowGoogleRevocationMessage()) {
    return true;
  }
  return false;
}

function dispatchGoogleCmpStateChange(detail: {
  googleCmpManaged: boolean;
  purpose1Granted: boolean | null;
}): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent(GOOGLE_CMP_STATE_EVENT, { detail }));
  } catch {
    // Ignore CustomEvent issues in restricted/legacy environments
  }
}

function setGoogleCmpActiveMarker(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (!window.localStorage) return;
    if (active) {
      window.localStorage.setItem(GOOGLE_CMP_ACTIVE_STORAGE_KEY, '1');
      // Prevent stale legacy custom-banner 'all' choice from overriding Google CMP on reload.
      window.localStorage.removeItem(COOKIE_CONSENT_STORAGE_KEY);
      inMemoryConsentFallback = null;
    } else {
      window.localStorage.removeItem(GOOGLE_CMP_ACTIVE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

function isGoogleConsentModeValueGranted(val: unknown): boolean | null {
  if (val === 'granted' || val === true || val === 1 || val === 'GRANTED') return true;
  if (val === 'denied' || val === false || val === 2 || val === 'DENIED') return false;
  return null;
}

function handleConsentModeDataReady(): void {
  if (typeof window === 'undefined') return;
  attachTcfListenerIfAvailable();
  const state = getConsentRuntimeState();
  // If TCF listener already provided an authoritative Purpose 1 decision, do not override it.
  if (typeof state.googleCmpPurpose1Granted === 'boolean') {
    dispatchGoogleCmpStateChange({
      googleCmpManaged: state.googleCmpManaged === true,
      purpose1Granted: state.googleCmpPurpose1Granted,
    });
    return;
  }

  try {
    const getter = window.googlefc?.getGoogleConsentModeValues;
    if (typeof getter !== 'function') return;
    const raw = getter() as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== 'object') return;
    const analyticsStatus = isGoogleConsentModeValueGranted(
      raw.analyticsStoragePurposeConsentStatus ?? raw.analytics_storage
    );
    if (analyticsStatus !== null && state.restrictedRegion) {
      state.googleCmpManaged = true;
      state.googleCmpPurpose1Granted = analyticsStatus;
      setGoogleCmpActiveMarker(true);
      syncMicrosoftClarityWithConsent(analyticsStatus, analyticsStatus);
      dispatchGoogleCmpStateChange({
        googleCmpManaged: true,
        purpose1Granted: analyticsStatus,
      });
    }
  } catch {
    // Fail closed if Google Consent Mode API throws
  }
}

function handleTcfDataUpdate(tcData: TcfDataLike | null, success: boolean): void {
  if (!success || !tcData || typeof window === 'undefined') return;

  const state = getConsentRuntimeState();
  if (tcData.gdprApplies !== true) {
    setGoogleCmpActiveMarker(false);
    if (state.googleCmpManaged) {
      state.googleCmpManaged = false;
      state.googleCmpPurpose1Granted = null;
      dispatchGoogleCmpStateChange({ googleCmpManaged: false, purpose1Granted: null });
    }
    return;
  }

  state.googleCmpManaged = true;
  setGoogleCmpActiveMarker(true);
  const status = tcData.eventStatus;
  if (status === 'tcloaded' || status === 'useractioncomplete') {
    const purpose1Granted = tcData.purpose?.consents?.['1'] === true;
    state.googleCmpPurpose1Granted = purpose1Granted;
    // Do NOT overwrite Google Consent Mode signals managed natively by Google Privacy & messaging.
    // Sync Microsoft Clarity strictly to real IAB TCF Purpose 1 (device storage) consent.
    syncMicrosoftClarityWithConsent(purpose1Granted, purpose1Granted);
    dispatchGoogleCmpStateChange({ googleCmpManaged: true, purpose1Granted });
  } else {
    dispatchGoogleCmpStateChange({
      googleCmpManaged: true,
      purpose1Granted: state.googleCmpPurpose1Granted ?? null,
    });
  }
}

function attachTcfListenerIfAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__amaanTcfListenerRegistered) return true;
  if (typeof window.__tcfapi !== 'function') return false;

  window.__amaanTcfListenerRegistered = true;
  try {
    window.__tcfapi('addEventListener', 2, handleTcfDataUpdate);
    return true;
  } catch {
    window.__amaanTcfListenerRegistered = false;
    return false;
  }
}

const GPP_US_SECTION_NAME_PREFIX = /^us/i;
const GPP_US_SECTION_IDS = new Set<number>([
  7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
]);

export function evaluateGppUsOptOut(pingData?: GppPingDataLike | null): {
  usApplicable: boolean;
  optedOut: boolean;
} {
  if (!pingData || typeof pingData !== 'object') {
    return { usApplicable: false, optedOut: false };
  }

  const applicable = Array.isArray(pingData.applicableSections)
    ? pingData.applicableSections.filter((n) => typeof n === 'number')
    : [];
  const parsed =
    pingData.parsedSections && typeof pingData.parsedSections === 'object'
      ? pingData.parsedSections
      : {};

  const usKeys = Object.keys(parsed).filter((k) => GPP_US_SECTION_NAME_PREFIX.test(k));
  const usApplicable =
    applicable.some((id) => GPP_US_SECTION_IDS.has(id)) || usKeys.length > 0;

  if (!usApplicable) {
    return { usApplicable: false, optedOut: false };
  }

  let optedOut = false;
  for (const key of usKeys) {
    const raw = parsed[key];
    const records = Array.isArray(raw) ? raw : raw ? [raw] : [];
    for (const rec of records) {
      if (!rec || typeof rec !== 'object') continue;
      // Per IAB GPP US National / State schemas: 1 = Opted Out, 2 = Did Not Opt Out, 0 = N/A.
      if (
        rec.SaleOptOut === 1 ||
        rec.SharingOptOut === 1 ||
        rec.TargetedAdvertisingOptOut === 1 ||
        rec.Gpc === true
      ) {
        optedOut = true;
        break;
      }
    }
    if (optedOut) break;
  }

  return { usApplicable: true, optedOut };
}

function handleGppEvent(data: GppEventDataLike | null, success: boolean): void {
  if (!success || !data || typeof window === 'undefined') return;
  const { usApplicable, optedOut } = evaluateGppUsOptOut(data.pingData);
  const state = getConsentRuntimeState();
  if (!usApplicable) return;

  state.gppManaged = true;
  const effectiveOptOut = optedOut || isGlobalPrivacyControlActive();
  state.usOptOutActive = effectiveOptOut;
  // Do NOT overwrite native Google Consent Mode signals managed by Google Privacy & messaging.
  // Sync Microsoft Clarity and local adStorage flag strictly to live IAB GPP + GPC opt-out state.
  if (effectiveOptOut) {
    state.adStorageGranted = false;
    syncMicrosoftClarityWithConsent(state.analyticsGranted, false);
  } else if (state.googleCmpManaged !== true) {
    state.adStorageGranted = state.choice !== 'essential' && state.storageAvailable !== false;
    syncMicrosoftClarityWithConsent(state.analyticsGranted, state.adStorageGranted);
  }
}

function attachGppListenerIfAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__amaanGppListenerRegistered) return true;
  if (typeof window.__gpp !== 'function') return false;

  window.__amaanGppListenerRegistered = true;
  try {
    window.__gpp('addEventListener', handleGppEvent);
    return true;
  } catch {
    window.__amaanGppListenerRegistered = false;
    return false;
  }
}

export function registerGoogleCmpConsentListener(): void {
  if (typeof window === 'undefined') return;

  // Attach immediately if __tcfapi / __gpp are already available on the page.
  attachTcfListenerIfAvailable();
  attachGppListenerIfAvailable();

  if (window.__amaanGoogleCmpBridgeInstalled) return;
  window.__amaanGoogleCmpBridgeInstalled = true;

  window.googlefc = window.googlefc || {};
  window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];

  // Invoked natively by Google Privacy & messaging when TCF / GPP / Consent Mode data is ready.
  window.googlefc.callbackQueue.push({
    CONSENT_DATA_READY: () => {
      attachTcfListenerIfAvailable();
      attachGppListenerIfAvailable();
      if (isGoogleCmpManagingRegion()) {
        const state = getConsentRuntimeState();
        dispatchGoogleCmpStateChange({
          googleCmpManaged: true,
          purpose1Granted: state.googleCmpPurpose1Granted ?? null,
        });
      }
    },
    CONSENT_MODE_DATA_READY: () => {
      handleConsentModeDataReady();
    },
  });
}

export function openCookiePreferences(): boolean {
  if (typeof window === 'undefined') return false;

  // Invoke Google Privacy & messaging official revocation dialog whenever active for EEA/UK/CH.
  if (isGoogleCmpManagingRegion() && canShowGoogleRevocationMessage()) {
    window.googlefc = window.googlefc || {};
    window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
    window.googlefc.callbackQueue.push(window.googlefc.showRevocationMessage!);
    return true;
  }

  return false;
}
