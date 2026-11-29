import { Profile } from '../types';

const DEMO_ADMIN_SESSION_KEY = 'amaan_estate_demo_admin_session';

export function hasStoredAuthSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(DEMO_ADMIN_SESSION_KEY) === 'active') {
      return true;
    }
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const val = window.localStorage.getItem(key);
        if (val && val.length > 2) return true;
      }
    }
    const href = window.location.href;
    if (
      href.includes('type=recovery') ||
      href.includes('access_token=') ||
      href.includes('code=')
    ) {
      return true;
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

let inFlightProfilePromise: Promise<Profile | null> | null = null;
let cachedProfile: Profile | null | undefined;
let cachedProfileAt = 0;
const PROFILE_CACHE_TTL_MS = 15_000;

export function clearCachedUserProfile(): void {
  cachedProfile = undefined;
  cachedProfileAt = 0;
  inFlightProfilePromise = null;
}

export async function getSharedUserProfile(forceRefresh = false): Promise<Profile | null> {
  const now = Date.now();
  if (!forceRefresh && cachedProfile !== undefined && now - cachedProfileAt < PROFILE_CACHE_TTL_MS) {
    return cachedProfile;
  }

  if (!forceRefresh && !hasStoredAuthSession()) {
    cachedProfile = null;
    cachedProfileAt = now;
    return null;
  }

  if (!forceRefresh && inFlightProfilePromise) {
    return inFlightProfilePromise;
  }

  inFlightProfilePromise = import('../services/adminService')
    .then(({ getCurrentUserProfile }) => getCurrentUserProfile())
    .then((profile) => {
      cachedProfile = profile;
      cachedProfileAt = Date.now();
      return profile;
    })
    .catch(() => null)
    .finally(() => {
      inFlightProfilePromise = null;
    });

  return inFlightProfilePromise;
}
