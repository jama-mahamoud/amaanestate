import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ALL_SEED_EDITORIAL_ARTICLES } from '../src/data/allArticles';
import { isEditorialDeskAuthor } from '../src/lib/authorAttribution';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/i.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('Editorial Trust Remediation: Priority 1 — Organizational Author Attribution', () => {
  it('removes all fictional author persona slugs and names from src/', () => {
    const bannedPatterns = [
      /kenji-takahashi/i,
      /eleanor-vance/i,
      /marcus-thorne/i,
      /nadia-al-mansoor/i,
      /Kenji Takahashi/i,
      /Eleanor Vance/i,
      /Marcus Thorne/i,
      /Nadia Al-Mansoor/i,
    ];

    for (const filePath of collectSourceFiles(path.join(ROOT_DIR, 'src'))) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const pattern of bannedPatterns) {
        assert.equal(
          pattern.test(content),
          false,
          `Found banned fictional author pattern ${pattern} in ${path.relative(ROOT_DIR, filePath)}`
        );
      }
    }
  });

  it('assigns all 25 seed editorial articles and demo fallback records to AMAAN ESTATE Editorial Desk', () => {
    assert.equal(ALL_SEED_EDITORIAL_ARTICLES.length, 25);
    for (const article of ALL_SEED_EDITORIAL_ARTICLES) {
      assert.equal(
        article.author_slug,
        'amaan-estate-editorial-desk',
        `Expected editorial desk attribution on seed article ${article.slug}`
      );
    }

    const demoSrc = readWorkspaceFile('src/services/demoContent.ts');
    assert.equal(demoSrc.includes("slug: 'amaan-estate-editorial-desk'"), true);
    assert.equal(demoSrc.includes("name: 'AMAAN ESTATE Editorial Desk'"), true);
    assert.equal(demoSrc.includes('auth-editorial-desk'), true);

    assert.equal(
      isEditorialDeskAuthor({
        slug: 'amaan-estate-editorial-desk',
        name: 'AMAAN ESTATE Editorial Desk',
      }),
      true
    );

    const detailsSrc = readWorkspaceFile('src/pages/ArticleDetailsPage.tsx');
    assert.equal(detailsSrc.includes('isEditorialDeskAuthor'), true);
    assert.equal(detailsSrc.includes('Editorial Attribution'), true);

    const previewSrc = readWorkspaceFile('src/components/admin/ArticlePreviewModal.tsx');
    assert.equal(previewSrc.includes('AMAAN ESTATE Editorial Desk'), true);
  });
});

describe('Editorial Trust Remediation: Priority 2 — Evergreen Primary Sources & Methodology', () => {
  const evergreenAndBatch3Slugs = [
    'travertine-climate-responsive-civic-pavilions',
    'hybrid-mass-timber-high-rise-seismic-standards',
    'reit-debt-maturities-refinancing-cycles',
    'passive-cooling-travertine-courtyard-residences',
    'build-to-rent-multifamily-underwriting-global-cities',
    'geopolymer-low-carbon-concrete-site-trials',
    'data-center-real-estate-power-land-underwriting',
    'adaptive-reuse-industrial-silos-cultural-commons',
    'volumetric-modular-prefabrication-economics',
    'smart-grid-home-batteries-residential-roi',
    'brown-discount-commercial-office-retrofit-yields',
    'biophilic-high-rise-sky-gardens-urban-microclimate',
    'small-space-urban-apartment-joinery-solutions',
    'prefabricated-facade-overcladding-occupied-retrofits',
    'singapore-ura-master-plan-2025-housing-supply',
    'rammed-earth-thermal-mass-arid-architecture',
    'circadian-lighting-acoustic-residential-interior-design',
    'digital-twin-lidar-robotics-construction-productivity',
    'eu-construction-products-regulation-2024-digital-product-passports',
    'sponge-city-coastal-urban-design-resilience',
    'deep-energy-heritage-townhouse-retrofit-guide',
  ];

  it('replaces all bare institutional homepages with specific primary research links across the 21 Batch 3 / evergreen articles', () => {
    const bySlug = new Map(ALL_SEED_EDITORIAL_ARTICLES.map((a) => [a.slug, a]));

    for (const slug of evergreenAndBatch3Slugs) {
      const article = bySlug.get(slug);
      assert.ok(article, `Missing seed article ${slug}`);

      const externalUrls = [...article.content.matchAll(/href="(https?:\/\/[^"]+)"/g)].map(
        (m) => m[1]
      );
      assert.equal(externalUrls.length >= 3, true, `Expected >=3 references in ${slug}`);

      const bareHomepages = externalUrls.filter((u) => /^https?:\/\/[^/]+\/?$/.test(u));
      assert.deepEqual(
        bareHomepages,
        [],
        `Found bare homepage URL(s) in ${slug}: ${bareHomepages.join(', ')}`
      );

      for (const relImg of [article.featured_image, ...article.gallery_images]) {
        const diskPath = path.join(ROOT_DIR, 'public', relImg.replace(/^\//, ''));
        assert.equal(fs.existsSync(diskPath), true, `Missing asset ${diskPath} for ${slug}`);
      }
    }
  });

  it('includes explicit methodology notes, scenario labels, cleaned excerpts, and verified URA/CPR primary URLs', () => {
    const bySlug = new Map(ALL_SEED_EDITORIAL_ARTICLES.map((a) => [a.slug, a]));

    const timber = bySlug.get('hybrid-mass-timber-high-rise-seismic-standards')!;
    assert.equal(timber.excerpt.includes('32%'), false);

    const overclad = bySlug.get('prefabricated-facade-overcladding-occupied-retrofits')!;
    assert.equal(overclad.excerpt.includes('70%'), false);

    const joinery = bySlug.get('small-space-urban-apartment-joinery-solutions')!;
    assert.equal(joinery.excerpt.includes('$10,000+'), false);

    const singapore = bySlug.get('singapore-ura-master-plan-2025-housing-supply')!;
    assert.equal(singapore.content.includes('https://www.ura.gov.sg/news/media/pr25-64/'), true);
    assert.equal(singapore.content.includes('Planning Scope Note'), true);

    const cpr = bySlug.get('eu-construction-products-regulation-2024-digital-product-passports')!;
    assert.equal(
      cpr.content.includes('https://www.environdec.com/pcr-library/pcr_6b99d07c-4b75-4763-4485-08dd775d2e49'),
      true
    );

    const rammedEarth = bySlug.get('rammed-earth-thermal-mass-arid-architecture')!;
    assert.equal(rammedEarth.content.includes('https://www.materialspalette.org/concrete/'), true);

    const reit = bySlug.get('reit-debt-maturities-refinancing-cycles')!;
    assert.equal(
      reit.content.includes('https://www.reit.com/data-research/reit-market-data/report/nareit-reit-industry-tracker'),
      true
    );
    assert.equal(reit.content.includes('https://www.bis.org/publications/qr-202603.pdf'), true);
  });
});

describe('Editorial Trust Remediation: Patch 007 Structural & FK Safety', () => {
  it('validates 007_editorial_desk_and_evergreen_primary_sources_pending_approval.sql integrity and exact article parity', () => {
    const patchSql = readWorkspaceFile(
      'supabase/manual_patches/007_editorial_desk_and_evergreen_primary_sources_pending_approval.sql'
    );
    const backup: Array<{ id: string; slug: string }> = JSON.parse(
      readWorkspaceFile('supabase/backups/articles_live_backup_2026-12-15.json')
    );
    assert.equal(backup.length, 35);

    const sectionB = patchSql.split(/^begin;/m)[1] || '';
    assert.equal(sectionB.length > 0, true, 'Missing begin; in Patch 007');
    assert.equal(/^\s*commit;/im.test(sectionB), true, 'Missing commit; in Patch 007');

    // Never allow deleting articles or dropping/truncating tables
    assert.equal(/\bdelete\s+from\s+public\.articles\b/i.test(sectionB), false);
    assert.equal(/^\s*(DROP|TRUNCATE)\b/im.test(sectionB), false);

    // Must upsert AMAAN ESTATE Editorial Desk before reassigning or deleting fictional authors
    const upsertIdx = sectionB.indexOf("insert into public.authors");
    const reassignIdx = sectionB.indexOf("update public.articles");
    const guardIdx = sectionB.indexOf("v_remaining_fictional > 0");
    const deleteIdx = sectionB.indexOf("delete from public.authors");
    assert.equal(upsertIdx >= 0, true);
    assert.equal(reassignIdx > upsertIdx, true);
    assert.equal(guardIdx > reassignIdx, true);
    assert.equal(deleteIdx > guardIdx, true);

    // All 35 live article UUIDs are included in the reassignment statement
    for (const row of backup) {
      assert.equal(
        sectionB.includes(row.id),
        true,
        `Patch 007 missing live article UUID ${row.id} (${row.slug})`
      );
    }

    // Balanced dollar-quote tags for 21 bodies + 3 excerpts
    const tags = sectionB.match(/\$p7_art_\d+_(?:body|excerpt)\$/g) || [];
    const tagCounts = new Map<string, number>();
    for (const t of tags) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    assert.equal(tagCounts.size, 24, `Expected 24 dollar-quote pairs (21 bodies + 3 excerpts), got ${tagCounts.size}`);
    for (const [tag, count] of tagCounts.entries()) {
      assert.equal(count, 2, `Unbalanced dollar-quote tag ${tag} (${count})`);
    }

    // Zero bare root homepages, zero <h1> tags, zero images.openai.com in updated article bodies
    assert.equal(/<h1\b/i.test(sectionB), false);
    assert.equal(/images\.openai\.com/i.test(sectionB), false);

    const bodyMatches = [...sectionB.matchAll(/\$p7_art_\d+_body\$([\s\S]*?)\$p7_art_\d+_body\$/g)];
    assert.equal(bodyMatches.length, 21);
    const seedContents = new Set(ALL_SEED_EDITORIAL_ARTICLES.map((a) => a.content));
    for (const match of bodyMatches) {
      const sqlBody = match[1];
      assert.equal(seedContents.has(sqlBody), true, 'Patch 007 HTML body must match src/data seed exactly');
      const externalUrls = [...sqlBody.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
      const bare = externalUrls.filter((u) => /^https?:\/\/[^/]+\/?$/.test(u));
      assert.deepEqual(bare, [], `Bare homepage URL found in Patch 007 body: ${bare.join(', ')}`);
    }
  });
});
