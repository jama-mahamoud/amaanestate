import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, it } from 'node:test';
import {
  CLARITY_PROJECT_TAG_URL,
  COOKIE_CONSENT_STORAGE_KEY,
  GOOGLE_CMP_STATE_EVENT,
  OPEN_COOKIE_PREFERENCES_EVENT,
  applyGoogleConsentUpdate,
  getConsentRuntimeState,
  getStoredCookieConsent,
  installClarityConsentGuard,
  isGoogleCmpManagingRegion,
  isMicrosoftClarityUrl,
  isRestrictedConsentCountryCode,
  openCookiePreferences,
  registerGoogleCmpConsentListener,
  resetConsentRuntimeForTests,
  resolveEffectiveConsentFlags,
  saveCookieConsentChoice,
} from '../src/lib/consentMode';
import {
  evaluateAdSensePageEligibility,
  isAdSenseEligiblePath,
} from '../src/lib/languagePolicy';
import { TRUST_DOCUMENTS } from '../src/lib/trustContent';

const ROOT_DIR = process.cwd();

function extractInlineConsentScript(): string {
  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  const match = indexHtml.match(/<head>\s*<!-- Internal Traffic DataLayer Initialization[^>]*-->\s*<script>([\s\S]*?)<\/script>/i);
  assert.ok(match && match[1], 'Could not extract pre-GTM consent bootstrap script from index.html');
  return match[1];
}

function makeSecurityError(message = 'Access to storage is denied'): Error {
  const err = new Error(message);
  err.name = 'SecurityError';
  return err;
}

function createSimulatedDomEnvironment(options: {
  savedConsent?: 'all' | 'essential' | null;
  regionMeta?: 'eea-restricted' | 'standard' | null;
  timeZone?: string;
  search?: string;
  throwOnGetItem?: boolean;
  throwOnSetItem?: boolean;
  omitLocalStorage?: boolean;
}) {
  const storageMap = new Map<string, string>();
  if (options.savedConsent) {
    storageMap.set(COOKIE_CONSENT_STORAGE_KEY, options.savedConsent);
  }

  class MockNode {
    tagName = '';
    src = '';
    async = false;
    private attrs = new Map<string, string>();
    children: MockNode[] = [];
    parentNode: MockNode | null = null;

    setAttribute(name: string, val: string) {
      this.attrs.set(name, val);
      if (name === 'src') this.src = val;
    }
    getAttribute(name: string) {
      if (name === 'src' && this.src) return this.src;
      return this.attrs.get(name) ?? null;
    }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    }
    appendChild<T extends MockNode>(node: T): T {
      node.parentNode = this;
      this.children.push(node);
      return node;
    }
    insertBefore<T extends MockNode>(node: T, refNode: MockNode | null): T {
      node.parentNode = this;
      if (!refNode) {
        this.children.push(node);
        return node;
      }
      const idx = this.children.indexOf(refNode);
      if (idx === -1) {
        this.children.push(node);
      } else {
        this.children.splice(idx, 0, node);
      }
      return node;
    }
  }

  const headNode = new MockNode();
  headNode.tagName = 'HEAD';
  const anchorScript = new MockNode();
  anchorScript.tagName = 'SCRIPT';
  anchorScript.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-TGGX2LR5';
  headNode.appendChild(anchorScript);

  const cookiesWritten: string[] = [];

  const mockDocument = {
    head: headNode,
    cookie: '',
    createElement(tag: string) {
      const n = new MockNode();
      n.tagName = tag.toUpperCase();
      return n;
    },
    querySelector(selector: string) {
      if (selector.includes('amaan-consent-region')) {
        if (!options.regionMeta) return null;
        return {
          getAttribute: (name: string) => (name === 'content' ? options.regionMeta! : null),
        };
      }
      if (selector.includes('clarity.ms/tag/')) {
        return headNode.children.find((c) => c.src.includes('clarity.ms/tag/')) || null;
      }
      if (selector.includes('clarity.ms')) {
        return headNode.children.find((c) => isMicrosoftClarityUrl(c.src)) || null;
      }
      return null;
    },
    querySelectorAll(selector: string) {
      if (selector.includes('clarity.ms/tag/')) {
        return headNode.children.filter((c) => c.src.includes('clarity.ms/tag/'));
      }
      if (selector.includes('clarity.ms')) {
        return headNode.children.filter((c) => isMicrosoftClarityUrl(c.src));
      }
      return [];
    },
  };

  Object.defineProperty(mockDocument, 'cookie', {
    get: () => cookiesWritten.join('; '),
    set: (val: string) => {
      cookiesWritten.push(val);
    },
  });

  const mockLocalStorage = options.omitLocalStorage
    ? undefined
    : {
        getItem: (k: string) => {
          if (options.throwOnGetItem) {
            throw makeSecurityError('Failed to read localStorage property');
          }
          return storageMap.has(k) ? storageMap.get(k)! : null;
        },
        setItem: (k: string, v: string) => {
          if (options.throwOnSetItem) {
            throw makeSecurityError('Failed to write localStorage property');
          }
          storageMap.set(k, String(v));
        },
        removeItem: (k: string) => {
          if (options.throwOnSetItem) {
            throw makeSecurityError('Failed to remove localStorage property');
          }
          storageMap.delete(k);
        },
      };

  const mockWindow: Record<string, any> = {
    dataLayer: [],
    location: {
      pathname: '/',
      search: options.search || '',
      hash: '',
      hostname: 'www.amaanestate.com',
    },
    history: {
      replaceState: (_state: unknown, _title: string, url?: string) => {
        if (typeof url === 'string') {
          const [pathname, qs = ''] = url.split('?');
          mockWindow.location.pathname = pathname || '/';
          mockWindow.location.search = qs ? `?${qs}` : '';
        }
      },
    },
    localStorage: mockLocalStorage,
    dispatchEvent: () => true,
  };

  const MockIntl = {
    DateTimeFormat: () => ({
      resolvedOptions: () => ({ timeZone: options.timeZone || 'America/New_York' }),
    }),
  };

  return {
    MockNode,
    headNode,
    anchorScript,
    mockDocument,
    mockWindow,
    storageMap,
    cookiesWritten,
    MockIntl,
  };
}

describe('Priority 1 Consent & Privacy Remediation: Clarity Gating & Consent Persistence', () => {
  beforeEach(() => {
    resetConsentRuntimeForTests();
  });

  it('blocks Microsoft Clarity when Essential Only is selected (including on refresh) while allowing GA4 & AdSense', () => {
    const scriptCode = extractInlineConsentScript();
    const env = createSimulatedDomEnvironment({
      savedConsent: 'essential',
      regionMeta: 'standard',
      timeZone: 'America/New_York',
    });

    vm.runInNewContext(scriptCode, {
      window: env.mockWindow,
      document: env.mockDocument,
      Node: env.MockNode,
      Intl: env.MockIntl,
      URLSearchParams,
    });

    assert.equal(env.mockWindow.__amaanConsentState.choice, 'essential');
    assert.equal(env.mockWindow.__amaanConsentState.analyticsGranted, false);

    // Consent default must set all 4 signals to denied
    const consentDefaultCall = env.mockWindow.dataLayer.find(
      (entry: any) => entry?.[0] === 'consent' && entry?.[1] === 'default'
    );
    assert.ok(consentDefaultCall);
    assert.equal(consentDefaultCall[2].analytics_storage, 'denied');
    assert.equal(consentDefaultCall[2].ad_storage, 'denied');

    // Simulate GTM trying to inject Clarity via appendChild and insertBefore
    const clarityAppend = env.mockDocument.createElement('script');
    clarityAppend.src = CLARITY_PROJECT_TAG_URL;
    env.headNode.appendChild(clarityAppend);

    const clarityInsert = env.mockDocument.createElement('script');
    clarityInsert.src = 'https://www.clarity.ms/tag/zkabf6d1rt';
    env.headNode.insertBefore(clarityInsert, env.anchorScript);

    // Verify zero Clarity scripts entered DOM, while GA4 & AdSense still pass through
    assert.equal(
      env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)),
      false,
      'Clarity must NOT be appended into DOM when analytics_storage is denied'
    );
    assert.equal(
      env.mockWindow.__amaanConsentState.blockedClarityScripts.includes(CLARITY_PROJECT_TAG_URL),
      true
    );

    const ga4Script = env.mockDocument.createElement('script');
    ga4Script.src = 'https://www.googletagmanager.com/gtag/js?id=G-F9LW304JWK';
    env.headNode.appendChild(ga4Script);

    const adsenseScript = env.mockDocument.createElement('script');
    adsenseScript.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7965451372324178';
    env.headNode.appendChild(adsenseScript);

    assert.equal(env.headNode.children.includes(ga4Script), true);
    assert.equal(env.headNode.children.includes(adsenseScript), true);
  });

  it('blocks Microsoft Clarity prior to explicit consent in EEA/UK/Switzerland and allows Clarity when Accept All Cookies is stored', () => {
    const scriptCode = extractInlineConsentScript();

    // Case 1: EEA visitor before choice (null)
    const eeaUnconsented = createSimulatedDomEnvironment({
      savedConsent: null,
      regionMeta: 'eea-restricted',
      timeZone: 'Europe/Berlin',
    });
    vm.runInNewContext(scriptCode, {
      window: eeaUnconsented.mockWindow,
      document: eeaUnconsented.mockDocument,
      Node: eeaUnconsented.MockNode,
      Intl: eeaUnconsented.MockIntl,
      URLSearchParams,
    });
    assert.equal(eeaUnconsented.mockWindow.__amaanConsentState.restrictedRegion, true);
    assert.equal(eeaUnconsented.mockWindow.__amaanConsentState.analyticsGranted, false);

    const clarityBlocked = eeaUnconsented.mockDocument.createElement('script');
    clarityBlocked.src = CLARITY_PROJECT_TAG_URL;
    eeaUnconsented.headNode.appendChild(clarityBlocked);
    assert.equal(
      eeaUnconsented.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)),
      false
    );

    // Case 2: Visitor accepted all cookies -> persists across refresh
    const acceptedEnv = createSimulatedDomEnvironment({
      savedConsent: 'all',
      regionMeta: 'eea-restricted',
      timeZone: 'Europe/Berlin',
    });
    vm.runInNewContext(scriptCode, {
      window: acceptedEnv.mockWindow,
      document: acceptedEnv.mockDocument,
      Node: acceptedEnv.MockNode,
      Intl: acceptedEnv.MockIntl,
      URLSearchParams,
    });
    assert.equal(acceptedEnv.mockWindow.__amaanConsentState.choice, 'all');
    assert.equal(acceptedEnv.mockWindow.__amaanConsentState.analyticsGranted, true);

    const clarityAllowed = acceptedEnv.mockDocument.createElement('script');
    clarityAllowed.src = CLARITY_PROJECT_TAG_URL;
    acceptedEnv.headNode.appendChild(clarityAllowed);
    assert.equal(acceptedEnv.headNode.children.includes(clarityAllowed), true);
  });

  it('handles repeated same-tab consent transitions cleanly (Accept All -> Essential Only -> Accept All) without duplicate scripts', () => {
    const env = createSimulatedDomEnvironment({
      savedConsent: null,
      regionMeta: 'standard',
      timeZone: 'America/New_York',
    });
    const clarityCalls: unknown[][] = [];
    env.mockWindow.clarity = (...args: unknown[]) => {
      clarityCalls.push(args);
    };
    env.mockWindow.CustomEvent = class MockCustomEvent {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    };

    const g = globalThis as any;
    const prevWindow = g.window;
    const prevDocument = g.document;
    const prevNode = g.Node;

    try {
      g.window = env.mockWindow;
      g.document = env.mockDocument;
      g.Node = env.MockNode;

      installClarityConsentGuard();

      // 1) Initial Accept All -> GTM inserts Clarity + GA4 + AdSense
      saveCookieConsentChoice('all');
      const initialClarity = env.mockDocument.createElement('script');
      initialClarity.src = CLARITY_PROJECT_TAG_URL;
      env.headNode.appendChild(initialClarity);

      const ga4Script = env.mockDocument.createElement('script');
      ga4Script.src = 'https://www.googletagmanager.com/gtag/js?id=G-F9LW304JWK';
      env.headNode.appendChild(ga4Script);

      const adsenseScript = env.mockDocument.createElement('script');
      adsenseScript.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7965451372324178';
      env.headNode.appendChild(adsenseScript);

      // Duplicate tag insertion attempt while granted must NOT create a duplicate Clarity script
      const dupClarityAttempt = env.mockDocument.createElement('script');
      dupClarityAttempt.src = CLARITY_PROJECT_TAG_URL;
      env.headNode.appendChild(dupClarityAttempt);

      assert.equal(
        env.headNode.children.filter((n) => isMicrosoftClarityUrl(n.src)).length,
        1
      );
      assert.equal(env.mockWindow.__amaanConsentState.clarityScriptUrl, CLARITY_PROJECT_TAG_URL);

      // 2) Switch to Essential Only -> revokes consent, preserves URL, strips script, expires cookies, blocks further loads
      saveCookieConsentChoice('essential');
      assert.equal(getStoredCookieConsent(), 'essential');
      assert.equal(getConsentRuntimeState().analyticsGranted, false);
      assert.equal(getConsentRuntimeState().clarityScriptUrl, CLARITY_PROJECT_TAG_URL);
      assert.equal(
        clarityCalls.some(
          (c) => c[0] === 'consentv2' && (c[1] as any)?.analytics_Storage === 'denied'
        ),
        true
      );
      assert.equal(
        clarityCalls.some((c) => c[0] === 'consent' && c[1] === false),
        true
      );
      assert.equal(
        env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)),
        false,
        'Switching to Essential Only must strip Clarity script nodes'
      );
      assert.equal(
        env.cookiesWritten.some((c) => c.startsWith('_clck=;')),
        true,
        'Switching to Essential Only must expire Clarity cookies'
      );

      // Clarity attempt while denied must remain blocked
      const blockedAttempt = env.mockDocument.createElement('script');
      blockedAttempt.src = CLARITY_PROJECT_TAG_URL;
      env.headNode.appendChild(blockedAttempt);
      assert.equal(env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)), false);

      // 3) Switch back to Accept All without page refresh -> re-injects exactly 1 Clarity script & grants consentv2
      clarityCalls.length = 0;
      saveCookieConsentChoice('all');
      assert.equal(getStoredCookieConsent(), 'all');
      assert.equal(getConsentRuntimeState().analyticsGranted, true);
      assert.equal(
        env.headNode.children.filter((n) => n.src === CLARITY_PROJECT_TAG_URL).length,
        1,
        'Re-granting Accept All in same tab must restore Clarity once'
      );
      assert.equal(
        clarityCalls.some(
          (c) => c[0] === 'consentv2' && (c[1] as any)?.analytics_Storage === 'granted'
        ),
        true
      );

      // Calling Accept All repeatedly must NOT inject duplicate Clarity scripts
      saveCookieConsentChoice('all');
      applyGoogleConsentUpdate('all');
      assert.equal(
        env.headNode.children.filter((n) => isMicrosoftClarityUrl(n.src)).length,
        1,
        'Repeated Accept All updates must never create duplicate Clarity scripts'
      );

      // 4) Revoke again when Clarity runtime is already initialized (.v present) and re-grant -> no duplicate init/script
      env.mockWindow.clarity.v = '0.8.9';
      saveCookieConsentChoice('essential');
      assert.equal(env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)), false);
      saveCookieConsentChoice('all');
      assert.equal(
        env.headNode.children.filter((n) => isMicrosoftClarityUrl(n.src)).length,
        0,
        'Already-initialized Clarity runtime should resume via consentv2 without re-injecting loader script'
      );
      assert.equal(
        clarityCalls.some((c) => c[0] === 'consent' && c[1] === true),
        true
      );

      // GTM, GA4, and AdSense remain completely unaffected throughout all transitions
      assert.equal(env.headNode.children.includes(env.anchorScript), true);
      assert.equal(env.headNode.children.includes(ga4Script), true);
      assert.equal(env.headNode.children.includes(adsenseScript), true);
    } finally {
      g.window = prevWindow;
      g.document = prevDocument;
      g.Node = prevNode;
    }
  });

  it('fails safely when localStorage.getItem throws SecurityError: initializes Consent Mode defaults and blocks Clarity while preserving GTM/GA4/AdSense', () => {
    const scriptCode = extractInlineConsentScript();
    const env = createSimulatedDomEnvironment({
      regionMeta: 'standard',
      timeZone: 'America/New_York',
      search: '?ae_traffic=public',
      throwOnGetItem: true,
      throwOnSetItem: true,
    });

    vm.runInNewContext(scriptCode, {
      window: env.mockWindow,
      document: env.mockDocument,
      Node: env.MockNode,
      Intl: env.MockIntl,
      URLSearchParams,
    });

    // Must not abort before installing state, Consent Mode defaults, and Clarity guard
    assert.ok(env.mockWindow.__amaanConsentState);
    assert.equal(env.mockWindow.__amaanConsentState.storageAvailable, false);
    assert.equal(env.mockWindow.__amaanConsentState.analyticsGranted, false);
    assert.equal(env.mockWindow.__amaanClarityGuardInstalled, true);

    const consentDefaultCall = env.mockWindow.dataLayer.find(
      (entry: any) => entry?.[0] === 'consent' && entry?.[1] === 'default'
    );
    assert.ok(consentDefaultCall, 'Consent Mode default must still initialize when storage throws SecurityError');
    assert.equal(consentDefaultCall[2].analytics_storage, 'denied');
    assert.equal(consentDefaultCall[2].ad_storage, 'denied');

    // Clarity remains blocked when storage is unavailable
    const clarityBlocked = env.mockDocument.createElement('script');
    clarityBlocked.src = CLARITY_PROJECT_TAG_URL;
    env.headNode.appendChild(clarityBlocked);
    assert.equal(env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)), false);

    // GTM, GA4 & AdSense still insert cleanly
    const ga4Script = env.mockDocument.createElement('script');
    ga4Script.src = 'https://www.googletagmanager.com/gtag/js?id=G-F9LW304JWK';
    env.headNode.appendChild(ga4Script);

    const adsenseScript = env.mockDocument.createElement('script');
    adsenseScript.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7965451372324178';
    env.headNode.appendChild(adsenseScript);

    assert.equal(env.headNode.children.includes(env.anchorScript), true);
    assert.equal(env.headNode.children.includes(ga4Script), true);
    assert.equal(env.headNode.children.includes(adsenseScript), true);
  });

  it('handles localStorage.setItem SecurityError safely during runtime consent updates without crashing or duplicating Clarity scripts', () => {
    const env = createSimulatedDomEnvironment({
      savedConsent: null,
      regionMeta: 'standard',
      timeZone: 'America/New_York',
      throwOnGetItem: true,
      throwOnSetItem: true,
    });

    const g = globalThis as any;
    const prevWindow = g.window;
    const prevDocument = g.document;
    const prevNode = g.Node;

    try {
      g.window = env.mockWindow;
      g.document = env.mockDocument;
      g.Node = env.MockNode;

      installClarityConsentGuard();

      // Unavailable storage before any user action must fail closed even in standard region
      assert.equal(getConsentRuntimeState().storageAvailable, false);
      assert.equal(getConsentRuntimeState().analyticsGranted, false);

      const earlyClarity = env.mockDocument.createElement('script');
      earlyClarity.src = CLARITY_PROJECT_TAG_URL;
      env.headNode.appendChild(earlyClarity);
      assert.equal(env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)), false);

      // Selecting Essential Only when setItem throws SecurityError must not throw and must keep Clarity blocked
      saveCookieConsentChoice('essential');
      assert.equal(getStoredCookieConsent(), 'essential');
      assert.equal(getConsentRuntimeState().analyticsGranted, false);

      // Selecting Accept All in-tab when setItem throws SecurityError must work cleanly in-memory without duplicates
      saveCookieConsentChoice('all');
      assert.equal(getStoredCookieConsent(), 'all');
      assert.equal(getConsentRuntimeState().analyticsGranted, true);
      assert.equal(
        env.headNode.children.filter((n) => isMicrosoftClarityUrl(n.src)).length,
        1
      );

      saveCookieConsentChoice('essential');
      assert.equal(env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)), false);
      saveCookieConsentChoice('all');
      assert.equal(
        env.headNode.children.filter((n) => isMicrosoftClarityUrl(n.src)).length,
        1
      );
    } finally {
      g.window = prevWindow;
      g.document = prevDocument;
      g.Node = prevNode;
    }
  });

  it('correctly resolves EEA/UK/CH country codes and consent flag logic including storage unavailability', () => {
    assert.equal(isRestrictedConsentCountryCode('DE'), true);
    assert.equal(isRestrictedConsentCountryCode('gb'), true);
    assert.equal(isRestrictedConsentCountryCode('CH'), true);
    assert.equal(isRestrictedConsentCountryCode('US'), false);
    assert.deepEqual(resolveEffectiveConsentFlags(null, true), {
      analyticsGranted: false,
      adStorageGranted: false,
    });
    assert.deepEqual(resolveEffectiveConsentFlags(null, false), {
      analyticsGranted: true,
      adStorageGranted: true,
    });
    assert.deepEqual(resolveEffectiveConsentFlags(null, false, false), {
      analyticsGranted: false,
      adStorageGranted: false,
    });
    assert.deepEqual(resolveEffectiveConsentFlags('essential', false), {
      analyticsGranted: false,
      adStorageGranted: false,
    });
    assert.deepEqual(resolveEffectiveConsentFlags('all', true), {
      analyticsGranted: true,
      adStorageGranted: true,
    });
  });
});

describe('Priority 1 Consent & Privacy Remediation: Policy Disclosures & /corrections-policy Suppression', () => {
  it('suppresses AdSense on /corrections-policy across policy helper and live Express SSR', async () => {
    assert.equal(isAdSenseEligiblePath('/corrections-policy'), false);
    assert.equal(
      evaluateAdSensePageEligibility({
        pathname: '/corrections-policy',
        lang: 'en',
        adsenseEnabled: true,
      }).eligible,
      false
    );

    const originalFetch = globalThis.fetch;
    const prevDisableListen = process.env.DISABLE_SERVER_LISTEN;
    const prevSupabaseUrl = process.env.VITE_SUPABASE_URL;
    const prevSupabaseAnon = process.env.VITE_SUPABASE_ANON_KEY;

    process.env.DISABLE_SERVER_LISTEN = 'true';
    process.env.VITE_SUPABASE_URL = 'https://mock-supabase.local';
    process.env.VITE_SUPABASE_ANON_KEY = 'mock-anon-key';

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('https://mock-supabase.local/rest/v1/')) {
        if (url.includes('/site_settings')) {
          return new Response(
            JSON.stringify([{ adsense_enabled: true, adsense_client_id: 'ca-pub-7965451372324178' }]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input as any, init);
    }) as typeof fetch;

    const { default: app } = await import('../server');
    const server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });

    try {
      const address = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const cpRes = await originalFetch(`${baseUrl}/corrections-policy`, {
        headers: { 'x-vercel-ip-country': 'FR' },
      });
      assert.equal(cpRes.status, 200);
      const cpHtml = await cpRes.text();
      assert.equal(cpHtml.includes('pagead/js/adsbygoogle.js'), false);
      assert.equal(
        cpHtml.includes('<meta name="amaan-consent-region" content="eea-restricted" />'),
        true
      );
      assert.equal(cpHtml.includes('<meta name="robots" content="index, follow" />'), true);

      const usRes = await originalFetch(`${baseUrl}/about`, {
        headers: { 'x-vercel-ip-country': 'US' },
      });
      assert.equal(usRes.status, 200);
      const usHtml = await usRes.text();
      assert.equal(
        usHtml.includes('<meta name="amaan-consent-region" content="standard" />'),
        true
      );
      assert.equal(usHtml.includes('pagead/js/adsbygoogle.js'), true);
    } finally {
      globalThis.fetch = originalFetch;
      if (prevDisableListen === undefined) delete process.env.DISABLE_SERVER_LISTEN;
      else process.env.DISABLE_SERVER_LISTEN = prevDisableListen;
      if (prevSupabaseUrl === undefined) delete process.env.VITE_SUPABASE_URL;
      else process.env.VITE_SUPABASE_URL = prevSupabaseUrl;
      if (prevSupabaseAnon === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
      else process.env.VITE_SUPABASE_ANON_KEY = prevSupabaseAnon;

      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('accurately discloses Microsoft Clarity, Google Analytics 4, and Consent Mode behavior in Privacy Policy and Cookie Policy', () => {
    const privacyText = JSON.stringify(TRUST_DOCUMENTS['/privacy-policy']);
    const cookieText = JSON.stringify(TRUST_DOCUMENTS['/cookie-policy']);

    assert.equal(privacyText.includes('Microsoft Clarity'), true);
    assert.equal(privacyText.includes('Google Analytics 4'), true);
    assert.equal(cookieText.includes('Microsoft Clarity'), true);
    assert.equal(cookieText.includes('Google Analytics 4'), true);
    assert.equal(cookieText.includes('_clck'), true);
    assert.equal(cookieText.includes('Essential Only'), true);
    assert.equal(cookieText.includes('Accept All Cookies'), true);
    // Must not falsely claim all GTM signals are blocked or falsely claim certified CMP is already active/certified
    assert.equal(/Google-certified CMP is active|already certified/i.test(cookieText), false);
    assert.equal(cookieText.includes('Google AdSense Privacy & messaging'), true);
    assert.equal(cookieText.includes('when enabled in our AdSense account'), true);
    assert.equal(cookieText.includes('suppresses its custom banner to avoid duplicate prompts'), true);
    assert.equal(
      cookieText.includes('rather than blocking every cookieless GTM network signal'),
      true
    );
  });

  it('interoperates with Google Privacy & messaging (googlefc / __tcfapi): suppresses duplicate banner, syncs Clarity to TCF Purpose 1, and delegates revocation', () => {
    resetConsentRuntimeForTests();
    const env = createSimulatedDomEnvironment({
      savedConsent: null,
      regionMeta: 'eea-restricted',
      timeZone: 'Europe/Berlin',
    });

    const dispatchedEvents: string[] = [];
    let revocationInvoked = 0;
    let tcfCallback: ((tcData: any, success: boolean) => void) | null = null;
    const fcQueue: Array<any> = [];

    env.mockWindow.CustomEvent = class MockCustomEvent {
      type: string;
      detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type;
        this.detail = init?.detail;
      }
    };
    env.mockWindow.dispatchEvent = (ev: any) => {
      dispatchedEvents.push(ev?.type);
      return true;
    };
    env.mockWindow.googlefc = {
      callbackQueue: {
        push: (item: any) => {
          fcQueue.push(item);
          if (typeof item === 'function') item();
          return fcQueue.length;
        },
      },
      showRevocationMessage: () => {
        revocationInvoked++;
      },
    };
    env.mockWindow.__tcfapi = (cmd: string, _ver: number, cb: (tcData: any, success: boolean) => void) => {
      if (cmd === 'addEventListener') {
        tcfCallback = cb;
      }
    };

    const g = globalThis as any;
    const prevWindow = g.window;
    const prevDocument = g.document;
    const prevNode = g.Node;
    const prevCustomEvent = g.CustomEvent;

    try {
      g.window = env.mockWindow;
      g.document = env.mockDocument;
      g.Node = env.MockNode;
      g.CustomEvent = env.mockWindow.CustomEvent;

      installClarityConsentGuard();
      registerGoogleCmpConsentListener();

      // Simulate Google CMP firing TCF Purpose 1 = denied (EEA/UK/CH user rejected storage)
      assert.ok(tcfCallback, 'Expected __tcfapi addEventListener callback to be registered');
      tcfCallback!(
        {
          gdprApplies: true,
          eventStatus: 'useractioncomplete',
          purpose: { consents: { '1': false } },
        },
        true
      );
      assert.equal(isGoogleCmpManagingRegion(), true);
      assert.equal(getConsentRuntimeState().analyticsGranted, false);
      assert.equal(dispatchedEvents.includes(GOOGLE_CMP_STATE_EVENT), true);

      const blockedClarity = env.mockDocument.createElement('script');
      blockedClarity.src = CLARITY_PROJECT_TAG_URL;
      env.headNode.appendChild(blockedClarity);
      assert.equal(env.headNode.children.some((n) => isMicrosoftClarityUrl(n.src)), false);

      // Footer Cookie Preferences delegates to Google's showRevocationMessage API instead of opening custom banner
      openCookiePreferences();
      assert.equal(revocationInvoked, 1);
      assert.equal(dispatchedEvents.includes(OPEN_COOKIE_PREFERENCES_EVENT), false);

      // Simulate user granting Purpose 1 via Google CMP revocation dialog -> Clarity unblocks once
      tcfCallback!(
        {
          gdprApplies: true,
          eventStatus: 'useractioncomplete',
          purpose: { consents: { '1': true } },
        },
        true
      );
      assert.equal(getConsentRuntimeState().analyticsGranted, true);
      assert.equal(
        env.headNode.children.filter((n) => isMicrosoftClarityUrl(n.src)).length,
        1
      );

      // Outside GDPR / when Google CMP is absent, footer Cookie Preferences falls back to custom banner
      tcfCallback!({ gdprApplies: false, eventStatus: 'tcloaded' }, true);
      assert.equal(isGoogleCmpManagingRegion(), false);
      delete env.mockWindow.googlefc.showRevocationMessage;
      openCookiePreferences();
      assert.equal(dispatchedEvents.includes(OPEN_COOKIE_PREFERENCES_EVENT), true);
    } finally {
      g.window = prevWindow;
      g.document = prevDocument;
      g.Node = prevNode;
      g.CustomEvent = prevCustomEvent;
    }
  });
});
