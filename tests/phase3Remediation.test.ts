import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  evaluateAdSensePageEligibility,
  isAdSenseEligiblePath,
  OFFICIAL_ADSENSE_PUBLISHER_ID,
} from '../src/lib/languagePolicy';
import {
  getComparisonPublishReadiness,
  isSafeRootRelativeImagePath,
  isValidComparisonImageUrl,
  isValidComparisonSocialImageUrl,
  resolveComparisonSocialImageMetadata,
} from '../src/lib/globalMarkets';
import {
  DEFAULT_EDITORIAL_IMAGE_ALT,
  deriveSafeImageAltText,
  enhanceEditorialHtmlAccessibility,
} from '../src/lib/editorialAccessibility';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderMarketProseBlocks } from '../src/lib/marketProse';
import { ALL_SEED_EDITORIAL_ARTICLES } from '../src/data/allArticles';
import { resolveLegacyArticleRedirectSlug } from '../src/lib/legacyRedirects';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

describe('Phase 3: AdSense eligibility & route suppression', () => {
  it('suppresses AdSense on /newsletter, /contact, /advertise, /global-markets, and country directory routes', () => {
    const suppressedPaths = [
      '/newsletter',
      '/newsletter/',
      '/contact',
      '/contact/',
      '/advertise',
      '/advertise/',
      '/privacy-policy',
      '/privacy-policy/',
      '/terms',
      '/terms/',
      '/cookie-policy',
      '/cookie-policy/',
      '/advertising-disclosure',
      '/advertising-disclosure/',
      '/about',
      '/about/',
      '/editorial-policy',
      '/editorial-policy/',
      '/articles/what-is-amaanestate-exploring-our-mission-vision-and-global-real-estate-platform',
      '/articles/what-is-amaanestate-exploring-our-mission-vision-and-global-real-estate-platform/',
      '/global-markets',
      '/global-markets/',
      '/global-markets/canada',
      '/global-markets/canada/',
      '/global-markets/united-arab-emirates',
      '/global-markets/comparisons',
      '/global-markets/comparisons/',
      '/search',
      '/login',
      '/register',
      '/account',
      '/admin',
      '/admin/login',
    ];

    for (const routePath of suppressedPaths) {
      assert.equal(
        isAdSenseEligiblePath(routePath),
        false,
        `Expected isAdSenseEligiblePath('${routePath}') to be false`
      );
      const decision = evaluateAdSensePageEligibility({
        pathname: routePath,
        lang: 'en',
        noIndex: false,
        isNotFound: false,
        adsenseEnabled: true,
      });
      assert.equal(
        decision.eligible,
        false,
        `Expected evaluateAdSensePageEligibility('${routePath}') to be ineligible`
      );
    }
  });

  it('preserves AdSense eligibility on full market reports, comparisons, categories, and articles', () => {
    const eligiblePaths = [
      '/',
      '/investment',
      '/articles/global-housing-supply-2027',
      '/global-markets/canada/toronto-housing-market-report',
      '/global-markets/canada/toronto-housing-market-report/',
      '/global-markets/comparisons/toronto-vs-vancouver-property-market',
      '/global-markets/comparisons/toronto-vs-vancouver-property-market/',
    ];

    for (const routePath of eligiblePaths) {
      assert.equal(
        isAdSenseEligiblePath(routePath),
        true,
        `Expected isAdSenseEligiblePath('${routePath}') to be true`
      );
      const decision = evaluateAdSensePageEligibility({
        pathname: routePath,
        lang: 'en',
        noIndex: false,
        isNotFound: false,
        adsenseEnabled: true,
      });
      assert.equal(
        decision.eligible,
        true,
        `Expected evaluateAdSensePageEligibility('${routePath}') to be eligible`
      );
    }

    const somaliDecision = evaluateAdSensePageEligibility({
      pathname: '/articles/somali-housing-update',
      lang: 'so',
      adsenseEnabled: true,
    });
    assert.equal(somaliDecision.eligible, false);
  });
});

describe('Phase 3: Comparison image URL validation', () => {
  it('accepts valid HTTPS URLs and safe root-relative /images/... paths', () => {
    const validUrls = [
      'https://cdn.amaanestate.com/markets/toronto.webp',
      'https://images.example.org/skyline.jpg?w=1200',
      '/images/markets/toronto.webp',
      '/images/articles/london-prime.jpg',
      '/images/hero/hero-pavilion-768.jpg',
    ];

    for (const url of validUrls) {
      assert.equal(
        isValidComparisonImageUrl(url),
        true,
        `Expected isValidComparisonImageUrl('${url}') to be true`
      );
      assert.equal(
        isValidComparisonSocialImageUrl(url),
        true,
        `Expected isValidComparisonSocialImageUrl('${url}') to be true`
      );
    }

    assert.equal(isSafeRootRelativeImagePath('/images/markets/dubai.webp'), true);
  });

  it('blocks unsafe URL schemes, protocol-relative URLs, path traversal, and non-/images relative paths', () => {
    const unsafeUrls = [
      '',
      '   ',
      'http://example.com/toronto.jpg',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(document.cookie)',
      'data:image/png;base64,iVBORw0KGgo=',
      'blob:https://www.amaanestate.com/abc-123',
      '//evil.example.com/toronto.jpg',
      '/assets/toronto.jpg',
      '/images/',
      '/images/../secret.jpg',
      '/images/%2e%2e/secret.jpg',
      '/images/..\\secret.jpg',
      '/images/has space.jpg',
      'images/toronto.jpg',
    ];

    for (const url of unsafeUrls) {
      assert.equal(
        isValidComparisonImageUrl(url),
        false,
        `Expected isValidComparisonImageUrl('${url}') to be false`
      );
      assert.equal(
        isValidComparisonSocialImageUrl(url),
        false,
        `Expected isValidComparisonSocialImageUrl('${url}') to be false`
      );
    }
  });

  it('resolves comparison social images and publish readiness for /images/... paths', () => {
    const socialMetaFromCityA = resolveComparisonSocialImageMetadata({
      comparison: {
        title: 'Toronto vs Vancouver Property Market',
        social_image: null,
        social_image_alt: null,
        city_a: {
          city_slot: 'A',
          city_name: 'Toronto',
          country_name: 'Canada',
          country_code: 'CA',
          currency: 'CAD',
          data_source_name: 'TRREB',
          data_period: 'Q3 2026',
          market_overview: 'Detailed overview of Toronto residential market conditions.',
          market_analysis: '',
          investment_insights: '',
          image_url: '/images/markets/toronto.webp',
          image_alt: 'Toronto skyline',
        },
        city_b: {
          city_slot: 'B',
          city_name: 'Vancouver',
          country_name: 'Canada',
          country_code: 'CA',
          currency: 'CAD',
          data_source_name: 'GVR',
          data_period: 'Q3 2026',
          market_overview: 'Detailed overview of Vancouver residential market conditions.',
          market_analysis: '',
          investment_insights: '',
          image_url: 'javascript:alert(1)',
          image_alt: 'Invalid',
        },
      },
    });
    assert.equal(socialMetaFromCityA.image, '/images/markets/toronto.webp');
    assert.equal(socialMetaFromCityA.source, 'city_a');

    const readinessValid = getComparisonPublishReadiness({
      title: 'Toronto vs Vancouver Property Market',
      slug: 'toronto-vs-vancouver-property-market',
      reporting_period: 'Q3 2026',
      last_verified_at: '2026-10-15T00:00:00Z',
      social_image: '/images/markets/toronto-vs-vancouver.webp',
      city_a: {
        city_slot: 'A',
        city_name: 'Toronto',
        country_name: 'Canada',
        country_code: 'CA',
        currency: 'CAD',
        data_source_name: 'TRREB',
        data_period: 'Q3 2026',
        market_overview: 'Comprehensive analysis of Toronto completed home sales and inventory.',
        market_analysis: '',
        investment_insights: '',
        image_url: '/images/markets/toronto.webp',
      },
      city_b: {
        city_slot: 'B',
        city_name: 'Vancouver',
        country_name: 'Canada',
        country_code: 'CA',
        currency: 'CAD',
        data_source_name: 'GVR',
        data_period: 'Q3 2026',
        market_overview: 'Comprehensive analysis of Vancouver benchmark prices and absorption.',
        market_analysis: '',
        investment_insights: '',
        image_url: '/images/markets/vancouver.webp',
      },
    });
    assert.equal(readinessValid.isReadyToPublish, true, readinessValid.issues.join('; '));

    const readinessUnsafe = getComparisonPublishReadiness({
      title: 'Toronto vs Vancouver Property Market',
      slug: 'toronto-vs-vancouver-property-market',
      reporting_period: 'Q3 2026',
      last_verified_at: '2026-10-15T00:00:00Z',
      city_a: {
        city_slot: 'A',
        city_name: 'Toronto',
        country_name: 'Canada',
        country_code: 'CA',
        currency: 'CAD',
        data_source_name: 'TRREB',
        data_period: 'Q3 2026',
        market_overview: 'Comprehensive analysis of Toronto completed home sales and inventory.',
        market_analysis: '',
        investment_insights: '',
        image_url: 'http://insecure.example.com/toronto.jpg',
      },
      city_b: {
        city_slot: 'B',
        city_name: 'Vancouver',
        country_name: 'Canada',
        country_code: 'CA',
        currency: 'CAD',
        data_source_name: 'GVR',
        data_period: 'Q3 2026',
        market_overview: 'Comprehensive analysis of Vancouver benchmark prices and absorption.',
        market_analysis: '',
        investment_insights: '',
        image_url: '/images/../secret.jpg',
      },
    });
    assert.equal(readinessUnsafe.isReadyToPublish, false);
    assert.equal(readinessUnsafe.issues.length, 2);
  });
});

describe('Phase 3: Editorial HTML & heading/contrast accessibility', () => {
  it('adds scope="col" on table headers, safe alt text on images, and downgrades body H1 to H2', () => {
    const rawHtml = `
      <h1>Embedded Section Title</h1>
      <table>
        <thead><tr><th>Metric</th><th scope="row">Explicit</th></tr></thead>
        <tbody><tr><td>Price</td><td>$500k</td></tr></tbody>
      </table>
      <p><img src="/images/articles/chart.webp"></p>
      <p><img src="/images/articles/chart2.webp" alt="" title="Annual Yield Chart"></p>
      <p><img src="/images/articles/decor.webp" alt="" aria-hidden="true"></p>
      <p><a href="/global-markets" target="_blank" rel="noopener">Internal</a> <a href="https://example.com" target="_blank" rel="noopener">External</a></p>
    `;

    const enhanced = enhanceEditorialHtmlAccessibility(rawHtml);

    assert.equal(enhanced.includes('<h1>'), false);
    assert.equal(enhanced.includes('<h2>Embedded Section Title</h2>'), true);
    assert.equal(enhanced.includes('<th scope="col">Metric</th>'), true);
    assert.equal(enhanced.includes('<th scope="row">Explicit</th>'), true);
    assert.equal(enhanced.includes(`alt="${DEFAULT_EDITORIAL_IMAGE_ALT}"`), true);
    assert.equal(enhanced.includes('alt="Annual Yield Chart"'), true);
    assert.equal(
      enhanced.includes('src="/images/articles/decor.webp" alt="" aria-hidden="true"'),
      true
    );
    assert.equal(enhanced.includes('<a href="/global-markets">Internal</a>'), true);
    assert.equal(
      enhanced.includes('<a href="https://example.com" target="_blank" rel="noopener">External</a>'),
      true
    );

    assert.equal(
      deriveSafeImageAltText({ alt: '  ', title: 'Fallback Title' }),
      'Fallback Title'
    );
    assert.equal(
      deriveSafeImageAltText({ alt: '', title: '', ariaHidden: true }),
      ''
    );
  });

  it('removes Monetag from index.html, deletes sw_fc096986.js, and cleans trust disclosures while preserving GTM, AdSense account, and skip-to-content landmarks', () => {
    const indexHtml = readWorkspaceFile('index.html');
    assert.equal(/monetag/i.test(indexHtml), false);
    assert.equal(indexHtml.includes('GTM-TGGX2LR5'), true);
    assert.equal(indexHtml.includes(OFFICIAL_ADSENSE_PUBLISHER_ID), true);
    assert.equal(indexHtml.includes('href="#main-content"'), true);
    assert.equal(indexHtml.includes('id="main-content"'), true);

    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, 'public/sw_fc096986.js')),
      false,
      'Residual Monetag service worker public/sw_fc096986.js must be deleted'
    );

    const trustSrc = readWorkspaceFile('src/lib/trustContent.ts');
    assert.equal(/monetag|infolinks/i.test(trustSrc), false, 'Trust copy must not reference Monetag or Infolinks');
  });

  it('ensures public layout and pages contain accessibility fixes and zero residual #7A7770', () => {
    const layoutSrc = readWorkspaceFile('src/components/layout/Layout.tsx');
    assert.equal(layoutSrc.includes('href="#main-content"'), true);
    assert.equal(layoutSrc.includes('id="main-content"'), true);
    assert.equal(/<h4\b/.test(layoutSrc), false);

    const comparisonSrc = readWorkspaceFile('src/pages/GlobalMarketComparisonPage.tsx');
    assert.equal(comparisonSrc.includes('<th scope="col"'), true);

    const articleCardSrc = readWorkspaceFile('src/components/editorial/ArticleCard.tsx');
    assert.equal(/<h4\b/.test(articleCardSrc), false);

    const aboutSrc = readWorkspaceFile('src/pages/AboutPage.tsx');
    assert.equal(/<h3\b/.test(aboutSrc), false);

    const articleDetailsSrc = readWorkspaceFile('src/pages/ArticleDetailsPage.tsx');
    assert.equal(/<h3\b/.test(articleDetailsSrc), false);

    const categorySrc = readWorkspaceFile('src/pages/CategoryPage.tsx');
    assert.equal(categorySrc.includes('id="category-articles-heading"'), true);

    const searchSrc = readWorkspaceFile('src/pages/SearchPage.tsx');
    assert.equal(searchSrc.includes('id="search-results-heading"'), true);

    const publicFiles = [
      'index.html',
      'server.ts',
      'src/components/layout/Layout.tsx',
      'src/pages/GlobalMarketComparisonPage.tsx',
      'src/components/marketplace/ComparisonMarketCard.tsx',
      'src/components/editorial/ArticleCard.tsx',
      'src/components/editorial/AdPlacement.tsx',
      'src/components/editorial/NewsletterSection.tsx',
      'src/components/editorial/NewsletterBox.tsx',
      'src/components/marketplace/MarketTrendIndicator.tsx',
      'src/components/marketplace/GlobalMarketsSection.tsx',
      'src/pages/GlobalMarketsIndexPage.tsx',
      'src/pages/GlobalMarketPage.tsx',
      'src/pages/ArticleDetailsPage.tsx',
      'src/pages/CategoryPage.tsx',
      'src/pages/AuthPage.tsx',
    ];
    for (const file of publicFiles) {
      const content = readWorkspaceFile(file);
      assert.equal(
        /#7a7770/i.test(content),
        false,
        `Found residual low-contrast #7A7770 in ${file}`
      );
    }
  });
});

describe('Phase 3: SSR HTML integration (AdSense suppression, indexing, Monetag removal, accessibility)', () => {
  let server: http.Server;
  let baseUrl = '';
  const originalFetch = globalThis.fetch;
  const prevEnv = {
    DISABLE_SERVER_LISTEN: process.env.DISABLE_SERVER_LISTEN,
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY,
  };

  before(async () => {
    process.env.DISABLE_SERVER_LISTEN = 'true';
    process.env.VITE_SUPABASE_URL = 'https://mock-supabase.local';
    process.env.VITE_SUPABASE_ANON_KEY = 'mock-anon-key';

    const mockMarket = {
      id: '11111111-1111-1111-1111-111111111111',
      country_name: 'Canada',
      country_code: 'CA',
      country_slug: 'canada',
      city_name: 'Toronto',
      market_level: 'city',
      slug: 'toronto-housing-market-report',
      title: 'Toronto Housing Market Report 2026',
      status: 'published',
      is_featured: true,
      avg_sale_price: 1085000,
      avg_monthly_rent: 2850,
      currency: 'CAD',
      property_price_trend_pct: 2.4,
      property_price_trend_dir: 'up',
      rental_price_trend_pct: -1.1,
      rental_price_trend_dir: 'down',
      data_source_name: 'TRREB',
      data_source_url: 'https://trreb.ca',
      data_period: 'Q3 2026',
      data_period_type: 'quarter',
      market_overview:
        'Toronto residential property market overview with verified benchmark sales and rental demand trends across the Greater Toronto Area.',
      market_analysis:
        'Detached and condominium segments continue adjusting to borrowing rates and new supply completions.',
      investment_insights:
        'Investors prioritize transit-linked corridors and resilient rental fundamentals.',
      last_verified_at: '2026-10-15T00:00:00Z',
      published_at: '2026-10-15T00:00:00Z',
      created_at: '2026-10-15T00:00:00Z',
      updated_at: '2026-10-15T00:00:00Z',
    };

    const mockComparison = {
      id: '22222222-2222-2222-2222-222222222222',
      title: 'Toronto vs Vancouver Property Market',
      slug: 'toronto-vs-vancouver-property-market',
      status: 'published',
      is_featured: true,
      reporting_period: 'Q3 2026',
      reporting_granularity: 'quarter',
      short_intro: 'Institutional comparison of Toronto and Vancouver residential housing benchmarks.',
      editorial_conclusion: 'Both markets reflect supply constraints and affordability pressures.',
      last_verified_at: '2026-10-15T00:00:00Z',
      published_at: '2026-10-15T00:00:00Z',
      created_at: '2026-10-15T00:00:00Z',
      updated_at: '2026-10-15T00:00:00Z',
      city_a: {
        city_name: 'Toronto',
        country_name: 'Canada',
        country_code: 'CA',
        currency: 'CAD',
        median_sale_price: 980000,
        avg_sale_price: 1085000,
        median_monthly_rent: 2650,
        avg_monthly_rent: 2850,
        property_price_trend_pct: 2.1,
        property_price_trend_dir: 'up',
        rental_price_trend_pct: -1.0,
        rental_price_trend_dir: 'down',
        homes_sold: 5200,
        days_on_market: 24,
        data_source_name: 'TRREB',
        data_period: 'Q3 2026',
        market_overview: 'Toronto residential market overview covering completed transactions.',
        market_analysis: 'Suburban detached homes remain relatively liquid.',
        investment_insights: 'Focus on transit corridors.',
        image_url: '/images/markets/toronto.webp',
        image_alt: 'Toronto residential skyline',
      },
      city_b: {
        city_name: 'Vancouver',
        country_name: 'Canada',
        country_code: 'CA',
        currency: 'CAD',
        median_sale_price: 1120000,
        avg_sale_price: 1210000,
        median_monthly_rent: 2950,
        avg_monthly_rent: 3100,
        property_price_trend_pct: 1.4,
        property_price_trend_dir: 'up',
        rental_price_trend_pct: -0.5,
        rental_price_trend_dir: 'down',
        homes_sold: 2400,
        days_on_market: 28,
        data_source_name: 'GVR',
        data_period: 'Q3 2026',
        market_overview: 'Vancouver residential market overview covering completed transactions.',
        market_analysis: 'Attached townhomes outperform luxury detached inventory.',
        investment_insights: 'Monitor municipal zoning reforms.',
        image_url: '/images/markets/vancouver.webp',
        image_alt: 'Vancouver residential skyline',
      },
    };

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('https://mock-supabase.local/rest/v1/')) {
        if (url.includes('/site_settings')) {
          return new Response(
            JSON.stringify([
              {
                adsense_enabled: true,
                adsense_client_id: OFFICIAL_ADSENSE_PUBLISHER_ID,
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/global_market_comparisons')) {
          return new Response(JSON.stringify([mockComparison]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/global_markets')) {
          return new Response(JSON.stringify([mockMarket]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/seo_redirects')) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input as any, init);
    }) as typeof fetch;

    const { default: app } = await import('../server');
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind ephemeral SSR test server');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    globalThis.fetch = originalFetch;
    if (prevEnv.DISABLE_SERVER_LISTEN === undefined) delete process.env.DISABLE_SERVER_LISTEN;
    else process.env.DISABLE_SERVER_LISTEN = prevEnv.DISABLE_SERVER_LISTEN;
    if (prevEnv.VITE_SUPABASE_URL === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = prevEnv.VITE_SUPABASE_URL;
    if (prevEnv.VITE_SUPABASE_ANON_KEY === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = prevEnv.VITE_SUPABASE_ANON_KEY;

    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('suppresses AdSense script while keeping index,follow and accessibility landmarks on excluded public routes', async () => {
    const routes = [
      '/newsletter',
      '/newsletter/',
      '/contact',
      '/contact/',
      '/advertise',
      '/advertise/',
      '/privacy-policy',
      '/privacy-policy/',
      '/terms',
      '/terms/',
      '/cookie-policy',
      '/cookie-policy/',
      '/advertising-disclosure',
      '/advertising-disclosure/',
      '/about',
      '/about/',
      '/editorial-policy',
      '/editorial-policy/',
      '/global-markets',
      '/global-markets/',
      '/global-markets/canada',
      '/global-markets/canada/',
    ];

    for (const route of routes) {
      const res = await originalFetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected HTTP 200 for ${route}`);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
      assert.equal(
        res.headers.get('permissions-policy'),
        'camera=(), microphone=(), geolocation=()'
      );
      const html = await res.text();
      assert.equal(
        html.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'),
        false,
        `AdSense script should be suppressed on ${route}`
      );
      assert.equal(
        html.includes('<meta name="robots" content="index, follow" />'),
        true,
        `Expected index, follow robots tag on ${route}`
      );
      assert.equal(/monetag/i.test(html), false, `Monetag tag must not exist on ${route}`);
      assert.equal(html.includes('GTM-TGGX2LR5'), true, `GTM container missing on ${route}`);
      assert.equal(
        html.includes(OFFICIAL_ADSENSE_PUBLISHER_ID),
        true,
        `AdSense publisher account meta missing on ${route}`
      );
      assert.equal(html.includes('href="#main-content"'), true, `Skip link missing on ${route}`);
      assert.equal(html.includes('id="main-content"'), true, `#main-content target missing on ${route}`);
    }
  });

  it('keeps AdSense script enabled on homepage, full market reports, and comparisons', async () => {
    const eligibleRoutes = [
      '/',
      '/global-markets/canada/toronto-housing-market-report',
      '/global-markets/comparisons/toronto-vs-vancouver-property-market',
    ];

    for (const route of eligibleRoutes) {
      const res = await originalFetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected HTTP 200 for ${route}`);
      const html = await res.text();
      assert.equal(
        html.includes(
          `pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${OFFICIAL_ADSENSE_PUBLISHER_ID}`
        ),
        true,
        `Expected AdSense script on ${route}`
      );
      assert.equal(html.includes('<meta name="robots" content="index, follow" />'), true);
      assert.equal(/monetag/i.test(html), false);
      assert.equal(html.includes('href="#main-content"'), true);
      assert.equal(html.includes('id="main-content"'), true);

      if (route.includes('/comparisons/')) {
        assert.equal(html.includes('<th scope="col">Metric</th>'), true);
      }
    }
  });
});

describe('Batch 2: Pending SQL patch & local visual asset integrity', () => {
  it('ensures 005_batch2_editorial_transformation_pending_approval.sql targets all 6 Batch 2 UUIDs cleanly and references existing local assets', () => {
    const patchSql = readWorkspaceFile(
      'supabase/manual_patches/005_batch2_editorial_transformation_pending_approval.sql'
    );

    const expectedIds = [
      '01da9bb3-9663-42ef-bc6c-17332800a7fc',
      '9da08072-87bd-4466-9b44-e3307ca4d818',
      '91b71e17-211b-4b49-aafb-6389faa6fc1b',
      'a866a75b-ce64-4720-a937-9dfacdda65eb',
      '04e24f67-cb7f-43ad-8d24-f1da9e69d57b',
      'c880ed66-f505-4185-880f-c90dc0d1f93a',
    ];
    for (const id of expectedIds) {
      assert.equal(patchSql.includes(id), true, `Missing Batch 2 UUID ${id}`);
    }

    const sectionB = patchSql.split(/^begin;/m)[1] || '';
    assert.equal(sectionB.length > 0, true, 'Missing transactional begin; section');
    assert.equal(/images\.openai\.com/i.test(sectionB), false, 'Section B must not contain ephemeral OpenAI URLs');
    assert.equal(/<h1\b/i.test(sectionB), false, 'Section B must not embed <h1> tags in article bodies');
    assert.equal(
      /rel="[^"]*nofollow[^"]*"[^>]*href="(\/|https:\/\/www\.amaanestate\.com)/i.test(sectionB),
      false,
      'Internal links must not carry nofollow'
    );
    assert.equal(/united state/i.test(sectionB), false, 'Corrupt target_country strings must be removed');
    assert.equal(/Property Marketplace/i.test(sectionB), false, 'Stale marketplace claim must be removed');

    const localRefs = sectionB.match(/\/images\/(?:articles|charts)\/[a-z0-9._-]+\.(?:jpg|jpeg|png|webp)/gi) || [];
    assert.equal(localRefs.length >= 9, true, 'Expected featured images and charts in Batch 2 patch');
    for (const relUrl of new Set(localRefs)) {
      const diskPath = path.join(ROOT_DIR, 'public', relUrl.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Referenced Batch 2 asset missing on disk: ${diskPath}`);
    }

    // Batch 2 QA regression guards
    assert.equal(/1,115,979|-11\.8%/i.test(sectionB), false, 'Disputed D.C. detached figures must remain removed');
    assert.equal(/217,100|632,300/i.test(sectionB), false, 'Unverified Ethiopia index band must remain removed');
    assert.equal(/betegna/i.test(sectionB), false, 'Betegna attribution must remain removed');
    assert.equal(/Phase 2/i.test(sectionB), false, 'Unverified British Land Phase 2 wording must remain removed');
    assert.equal(/srspr\.gov\.et/i.test(sectionB), false, 'Unrelated Somali Regional State root URL must remain removed');
    assert.equal(/above \$400,000/i.test(sectionB), false, 'D.C. tax threshold must read "$400,000 and above"');
    assert.equal(sectionB.includes('$400,000 and above'), true, 'Expected exact "$400,000 and above" tax threshold');
    assert.equal(/\((?:Opportunities|Risks)\)/i.test(sectionB), false, 'Somali table headers must not contain English parentheticals');
    assert.equal(sectionB.includes('Pending primary-source verification'), true, 'Expected transparent D.C. detached verification state');
    assert.equal(sectionB.includes('20 November 2024'), true, 'Expected Paris PLU bioclimatique adoption chronology');

    const requiredPrimaryUrls = [
      'https://corporate.kaufmanbroad.fr/en/pestana-buys-a-hotel-from-austerlitz-a7-a8-in-kaufman-broad/',
      'https://www.pestanagroup.com/en/pestana-hotel-group-and-cristiano-ronaldo-open-hotel-in-paris/',
      'https://ethiopia.un.org/en/318020-advancing-nexus-practice-afar-and-somali-regions-exchange-lessons',
      'https://www.oecd.org/en/publications/rural-development-strategy-review-of-ethiopia_a325a658-en.html',
      'https://ethiopiapropertycentre.com/market-trends/average-prices',
      'https://openknowledge.worldbank.org/entities/publication/d5929a56-ffd3-5985-b90e-aaa0e429d6a7',
      'https://www.theguardian.com/news/2026/nov/11/property-london-empty-high-end-flats-developers',
      'https://www.jll.com/en-ae/insights/global-construction-costs-index',
      'https://www.jll.com/en-us/insights/market-perspectives/global',
      'https://www.royallepage.ca/en/realestate/info-and-advice/market-reports-and-surveys/housing-price-market-report-greater-toronto-area-q3-2026/',
      'https://www.brightmls.com/press-release/bright-mls-october-2026-housing-market-report',
      'https://www.gcaar.com/',
      'https://regles-urbanisme.paris.fr/plu-bioclimatique/',
      'https://otr.cfo.dc.gov/publication/rod-11-reduced-recordation-tax-rate-first-time-homebuyers-fy2027',
    ];
    for (const url of requiredPrimaryUrls) {
      assert.equal(sectionB.includes(url), true, `Missing verified primary source URL: ${url}`);
    }
    assert.equal(sectionB.includes("('Housing Affordability', 'housing-affordability')"), true);
    assert.equal(/reading_time\s*=\s*4/.test(sectionB), true);
    assert.equal(/reading_time\s*=\s*5/.test(sectionB), true);

    // Check PostgreSQL dollar-quote tag balance and transaction safety
    const tags = sectionB.match(/\$b2_art_\d+_[a-z]+\$/g) || [];
    const tagCounts = new Map<string, number>();
    for (const t of tags) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    assert.equal(tagCounts.size > 0, true, 'Expected PostgreSQL dollar-quote tags');
    for (const [tag, count] of tagCounts.entries()) {
      assert.equal(count, 2, `Expected balanced pair for dollar-quote tag ${tag}, found ${count}`);
    }
    assert.equal(/^\s*commit;/im.test(sectionB), true, 'Expected explicit commit; at end of Section B');
    assert.equal(/^\s*(DELETE|DROP|TRUNCATE)\b/im.test(sectionB), false, 'Patch 005 must contain zero destructive DDL/DML statements');
  });
});

describe('Final Remediation: Consent Mode v2, Security Headers, Market Prose, Seed Articles & Patch 006', () => {
  it('initializes Google Consent Mode v2 before GTM in index.html and exposes Cookie Preferences in Layout & trust docs', () => {
    const indexHtml = readWorkspaceFile('index.html');
    const consentIdx = indexHtml.indexOf("gtag('consent', 'default'");
    const gtmIdx = indexHtml.indexOf('https://www.googletagmanager.com/gtm.js?id=GTM-TGGX2LR5');
    assert.equal(consentIdx > 0, true, 'Expected Consent Mode v2 default script in index.html');
    assert.equal(gtmIdx > consentIdx, true, 'Consent Mode default must execute before GTM loads');
    assert.equal(indexHtml.includes('ad_user_data'), true);
    assert.equal(indexHtml.includes('ad_personalization'), true);

    const layoutSrc = readWorkspaceFile('src/components/layout/Layout.tsx');
    assert.equal(layoutSrc.includes('CookieConsentBanner'), false);
    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, 'src/components/legal/CookieConsentBanner.tsx')),
      false,
      'Custom CookieConsentBanner.tsx must be deleted'
    );
    assert.equal(layoutSrc.includes('installClarityConsentGuard'), true);
    assert.equal(layoutSrc.includes('registerGoogleCmpConsentListener'), true);
    assert.equal(layoutSrc.includes('GOOGLE_CMP_STATE_EVENT'), true);
    assert.equal(layoutSrc.includes('openCookiePreferences'), true);

    const vercelJson = JSON.parse(readWorkspaceFile('vercel.json'));
    const catchAllHeaders = vercelJson.headers.find((h: any) => h.source === '/(.*)');
    assert.ok(catchAllHeaders, 'Missing catch-all security headers rule in vercel.json');
    const headerKeys = new Set(catchAllHeaders.headers.map((h: any) => h.key));
    for (const key of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy']) {
      assert.equal(headerKeys.has(key), true, `Missing ${key} in vercel.json`);
    }
  });

  it('renders clean HTML headings and bold emphasis via renderMarketProseBlocks without leaking raw markdown', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        renderMarketProseBlocks(
          '## Residential Market Overview\n\n**Price Movement:** Prices rose 2.4% year-on-year across urban corridors.\n\n- Strong prime demand\n- Tight rental vacancy'
        )
      )
    );
    assert.equal(/<h[23]\b/.test(html), true);
    assert.equal(html.includes('<strong'), true);
    assert.equal(html.includes('<ul'), true);
    assert.equal(html.includes('## '), false);
    assert.equal(html.includes('**'), false);
  });

  it('ensures all 25 seed articles pass reading_time, URL quality, unique internal link, and asset existence checks', () => {
    assert.equal(ALL_SEED_EDITORIAL_ARTICLES.length, 25, 'Expected 25 seed editorial articles');

    const backupRaw = readWorkspaceFile('supabase/backups/articles_live_backup_2026-12-15.json');
    const liveSlugs = new Set<string>(JSON.parse(backupRaw).map((a: any) => a.slug));
    liveSlugs.add('10-best-cheap-places-to-buy-a-house-in-the-us-for-2027');

    for (const article of ALL_SEED_EDITORIAL_ARTICLES) {
      assert.equal(typeof article.reading_time, 'number', `Missing reading_time on ${article.slug}`);
      assert.equal((article.reading_time || 0) >= 4, true, `Expected realistic reading_time on ${article.slug}`);
      assert.equal(/images\.openai\.com/i.test(article.content), false, `OpenAI URL in ${article.slug}`);
      assert.equal(/<h1\b/i.test(article.content), false, `<h1> tag in body of ${article.slug}`);
      assert.equal(/nrel\.gov|ctbuh\.org|planning-and-infrastructure-bill|dcrealtors\.org/i.test(article.content), false, `Stale external/broken link in ${article.slug}`);

      const imgDiskPath = path.join(ROOT_DIR, 'public', article.featured_image.replace(/^\//, ''));
      assert.equal(fs.existsSync(imgDiskPath), true, `Missing seed featured_image ${imgDiskPath}`);

      const internalLinks = [...article.content.matchAll(/href="\/articles\/([^"#?]+)"/g)].map((m) => m[1]);
      assert.equal(
        internalLinks.length,
        new Set(internalLinks).size,
        `Duplicate internal article link detected inside ${article.slug}`
      );
      for (const targetSlug of internalLinks) {
        const isKnown = liveSlugs.has(targetSlug) || Boolean(resolveLegacyArticleRedirectSlug(targetSlug));
        assert.equal(isKnown, true, `Unknown internal article target /articles/${targetSlug} inside ${article.slug}`);
      }
    }
  });

  it('ensures 006_batch3_remaining_articles_and_global_markets_pending_approval.sql covers all 4 markets, 5 comparisons, 10 cities, and 21 remaining articles cleanly', () => {
    const patchSql = readWorkspaceFile(
      'supabase/manual_patches/006_batch3_remaining_articles_and_global_markets_pending_approval.sql'
    );
    const sectionB = patchSql.split(/^begin;/m)[1] || '';
    assert.equal(sectionB.length > 0, true);
    assert.equal(/^\s*commit;/im.test(sectionB), true);
    assert.equal(/^\s*(DELETE|DROP|TRUNCATE)\b/im.test(sectionB), false);
    assert.equal(/images\.openai\.com/i.test(sectionB), false);
    assert.equal(/<h1\b/i.test(sectionB), false);
    assert.equal(/nrel\.gov|ctbuh\.org|planning-and-infrastructure-bill|dcrealtors\.org/i.test(sectionB), false);

    const tags = sectionB.match(/\$b3_[a-z0-9_]+\$/g) || [];
    const tagCounts = new Map<string, number>();
    for (const t of tags) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    assert.equal(tagCounts.size, 90, `Expected 90 balanced $b3_...$ value pairs, got ${tagCounts.size}`);
    for (const [tag, count] of tagCounts.entries()) {
      assert.equal(count, 2, `Unbalanced tag ${tag} (${count})`);
    }

    const gmUpdates = sectionB.match(/update public\.global_markets\b/g) || [];
    const cmpUpdates = sectionB.match(/update public\.global_market_comparisons\b/g) || [];
    const cityUpdates = sectionB.match(/update public\.global_market_comparison_cities\b/g) || [];
    const artUpdates = sectionB.match(/update public\.articles\b/g) || [];
    assert.equal(gmUpdates.length, 4);
    assert.equal(cmpUpdates.length, 5);
    assert.equal(cityUpdates.length, 10);
    assert.equal(artUpdates.length, 21);

    const localRefs = sectionB.match(/\/images\/(?:articles|charts|markets|properties)\/[a-z0-9._-]+\.(?:jpg|jpeg|png|webp)/gi) || [];
    assert.equal(localRefs.length >= 14, true);
    for (const relUrl of new Set(localRefs)) {
      const diskPath = path.join(ROOT_DIR, 'public', relUrl.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Missing Batch 3 asset on disk: ${diskPath}`);
    }
  });
});



