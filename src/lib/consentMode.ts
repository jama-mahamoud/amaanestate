export type CookieConsentChoice = 'all' | 'essential';

export const COOKIE_CONSENT_STORAGE_KEY = 'amaan_cookie_consent_v1';
export const OPEN_COOKIE_PREFERENCES_EVENT = 'amaan:open-cookie-preferences';

function pushToDataLayer(entry: unknown): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as { dataLayer?: unknown[] };
  win.dataLayer = win.dataLayer || [];
  win.dataLayer.push(entry);
}

export function getStoredCookieConsent(): CookieConsentChoice | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (raw === 'all' || raw === 'essential') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function applyGoogleConsentUpdate(choice: CookieConsentChoice): void {
  if (typeof window === 'undefined') return;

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
  });
}

export function saveCookieConsentChoice(choice: CookieConsentChoice): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, choice);
  } catch {
    // Ignore storage quota / private mode restrictions
  }
  applyGoogleConsentUpdate(choice);
}

export function openCookiePreferences(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
}
