import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import sharp from 'sharp';
import {
  EDITORIAL_IMAGE_ATTRIBUTIONS,
  formatImageCreditLabel,
  requiresShareAlikeNotice,
  resolveImageAttribution,
} from '../src/lib/imageAttribution';

const ROOT_DIR = process.cwd();

function collectSourceFiles(dir: string, exts: RegExp): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full, exts));
    } else if (exts.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('Editorial & Global Markets Image Remediation', () => {
  it('contains zero temporary images.openai.com or DALL-E URLs in application source, server, public HTML, or executable patch SQL 002–007', () => {
    const filesToCheck = [
      ...collectSourceFiles(path.join(ROOT_DIR, 'src'), /\.(ts|tsx|css)$/i),
      ...collectSourceFiles(path.join(ROOT_DIR, 'server'), /\.(ts|js)$/i),
      path.join(ROOT_DIR, 'server.ts'),
      path.join(ROOT_DIR, 'index.html'),
    ];

    for (const filePath of filesToCheck) {
      const content = fs.readFileSync(filePath, 'utf8');
      assert.equal(
        /images\.openai\.com|oaidalleapi/i.test(content),
        false,
        `Found residual OpenAI temporary image URL in ${path.relative(ROOT_DIR, filePath)}`
      );
    }

    const patchDir = path.join(ROOT_DIR, 'supabase', 'manual_patches');
    const patches = fs
      .readdirSync(patchDir)
      .filter((f) => /^00[2-7]_.*\.sql$/i.test(f))
      .sort();
    assert.equal(patches.length, 6, 'Expected patches 002 through 007');

    for (const file of patches) {
      const sql = fs.readFileSync(path.join(patchDir, file), 'utf8');
      const nonCommentLines = sql
        .split(/\r?\n/)
        .filter((line) => !/^\s*--/.test(line))
        .join('\n');
      assert.equal(
        /images\.openai\.com|oaidalleapi/i.test(nonCommentLines),
        false,
        `Found executable OpenAI image reference in ${file}`
      );
    }
  });

  it('provides verified commercial-compatible licenses, creators, altText, modification notices, and Share-Alike flags for all 30 images', () => {
    assert.equal(EDITORIAL_IMAGE_ATTRIBUTIONS.length, 30);

    let shareAlikeCount = 0;
    let byCount = 0;
    let pdOrCc0Count = 0;

    for (const rec of EDITORIAL_IMAGE_ATTRIBUTIONS) {
      assert.equal(rec.sourcePlatform, 'Wikimedia Commons');
      assert.match(rec.sourceUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.match(rec.licenseUrl, /^https:\/\//);
      assert.equal(rec.creator.trim().length > 0, true, `Missing creator for ${rec.path}`);
      assert.equal(rec.subject.trim().length > 0, true, `Missing subject for ${rec.path}`);
      assert.equal(rec.altText.trim().length >= 20, true, `Missing descriptive altText for ${rec.path}`);
      assert.equal(
        /NC|ND|non-commercial|editorial[- ]only|fair use/i.test(rec.license),
        false,
        `Disallowed non-commercial/editorial license "${rec.license}" on ${rec.path}`
      );

      const isCopyleft = /BY-SA|Free Art License/i.test(rec.license);
      if (isCopyleft) {
        shareAlikeCount++;
        assert.equal(
          requiresShareAlikeNotice(rec),
          true,
          `Expected shareAlikeRequired=true for ${rec.path} (${rec.license})`
        );
        assert.equal(
          Boolean(rec.modificationNotice && /same license/i.test(rec.modificationNotice)),
          true,
          `Expected Share-Alike modification notice for ${rec.path}`
        );
        assert.equal(
          formatImageCreditLabel(rec).includes('same license'),
          true,
          `Credit label must disclose Share-Alike modification notice for ${rec.path}`
        );
      } else if (/^CC BY \d/i.test(rec.license)) {
        byCount++;
        assert.equal(requiresShareAlikeNotice(rec), false);
        assert.equal(Boolean(rec.modificationNotice && /cropped/i.test(rec.modificationNotice)), true);
      } else {
        pdOrCc0Count++;
        assert.equal(requiresShareAlikeNotice(rec), false);
      }

      assert.equal(resolveImageAttribution(rec.path)?.sourceUrl, rec.sourceUrl);
      assert.equal(resolveImageAttribution(rec.webpPath)?.sourceUrl, rec.sourceUrl);
      assert.equal(
        resolveImageAttribution(`https://www.amaanestate.com${rec.path}`)?.creator,
        rec.creator
      );
      assert.equal(formatImageCreditLabel(rec).includes(rec.creator), true);
      assert.equal(formatImageCreditLabel(rec).includes(rec.license), true);
    }

    assert.equal(shareAlikeCount, 21, 'Expected 21 CC BY-SA / Free Art License 1.3 images');
    assert.equal(byCount, 6, 'Expected 6 CC BY images');
    assert.equal(pdOrCc0Count, 3, 'Expected 3 Public domain / CC0 images');
  });

  it('stores optimized 16:9 JPEG, WebP, and responsive 480/640/960 AVIF+WebP variants on disk and registers all 30 in imageOptimizer', async () => {
    const optimizerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/lib/imageOptimizer.ts'), 'utf8');
    assert.equal(optimizerSrc.includes('REMEDIATED_ARTICLE_IMAGE_SLUGS'), true);
    assert.equal(optimizerSrc.includes('MARKET_IMAGE_SLUGS'), true);
    assert.equal(optimizerSrc.includes('/images/opt/markets/${slug}'), true);
    assert.equal(optimizerSrc.includes('/images/opt/articles/${slug}'), true);

    for (const rec of EDITORIAL_IMAGE_ATTRIBUTIONS) {
      const jpgDisk = path.join(ROOT_DIR, 'public', rec.path.replace(/^\//, ''));
      const webpDisk = path.join(ROOT_DIR, 'public', rec.webpPath.replace(/^\//, ''));

      assert.equal(fs.existsSync(jpgDisk), true, `Missing JPEG ${jpgDisk}`);
      assert.equal(fs.existsSync(webpDisk), true, `Missing WebP ${webpDisk}`);

      const meta = await sharp(jpgDisk).metadata();
      assert.equal(meta.width, 1200, `Expected 1200px width for ${rec.path}, got ${meta.width}`);
      assert.equal(meta.height, 675, `Expected 675px height for ${rec.path}, got ${meta.height}`);

      const relParts = rec.path.replace(/^\/images\//, '').replace(/\.jpg$/, '');
      const slug = path.basename(relParts);
      assert.equal(
        optimizerSrc.includes(`'${slug}'`),
        true,
        `Expected imageOptimizer.ts to register slug "${slug}"`
      );

      for (const w of [480, 640, 960]) {
        const optAvif = path.join(ROOT_DIR, 'public', 'images', 'opt', `${relParts}-${w}.avif`);
        const optWebp = path.join(ROOT_DIR, 'public', 'images', 'opt', `${relParts}-${w}.webp`);
        assert.equal(fs.existsSync(optAvif), true, `Missing AVIF variant ${optAvif}`);
        assert.equal(fs.existsSync(optWebp), true, `Missing WebP variant ${optWebp}`);
      }
    }
  });

  it('wires attribution, modification notices, gallery alt text, and non-nested directory card credits across templates', () => {
    const articleDetails = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/ArticleDetailsPage.tsx'), 'utf8');
    const marketPage = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/GlobalMarketPage.tsx'), 'utf8');
    const comparisonPage = fs.readFileSync(
      path.join(ROOT_DIR, 'src/pages/GlobalMarketComparisonPage.tsx'),
      'utf8'
    );

    assert.equal(articleDetails.includes('resolveImageAttribution'), true);
    assert.equal(articleDetails.includes('<figcaption'), true);
    assert.equal(articleDetails.includes('modificationNotice'), true);
    assert.equal(articleDetails.includes('plateAttr?.altText'), true);
    assert.equal(/<h3\b/i.test(articleDetails), false, 'ArticleDetailsPage must contain zero <h3> tags');

    assert.equal(marketPage.includes('resolveImageAttribution'), true);
    assert.equal((marketPage.match(/<figcaption/g) || []).length >= 2, true, 'Expected figcaption on both directory cards and full report view');
    assert.equal((marketPage.match(/modificationNotice/g) || []).length >= 2, true);
    assert.equal(marketPage.includes('subAttr = resolveImageAttribution(sub.cover_image)'), true);
    assert.equal(marketPage.includes('aria-label={`Read ${sub.title}`}'), true, 'Directory card image link must wrap image only, not attribution anchors');

    assert.equal(comparisonPage.includes('resolveImageAttribution'), true);
    assert.equal(comparisonPage.includes('<figcaption'), true);
    assert.equal(comparisonPage.includes('modificationNotice'), true);
  });

  it('replaces all 6 gallery images in patches 004/005, fixes 6 market mappings in 006, and aligns alt text', () => {
    const p004 = fs.readFileSync(
      path.join(ROOT_DIR, 'supabase/manual_patches/004_batch1_editorial_transformation_pending_approval.sql'),
      'utf8'
    );
    const p005 = fs.readFileSync(
      path.join(ROOT_DIR, 'supabase/manual_patches/005_batch2_editorial_transformation_pending_approval.sql'),
      'utf8'
    );
    const p006 = fs.readFileSync(
      path.join(ROOT_DIR, 'supabase/manual_patches/006_batch3_remaining_articles_and_global_markets_pending_approval.sql'),
      'utf8'
    );

    // 6 new gallery images wired into 004 and 005
    assert.equal(p004.includes('"/images/articles/us-cheapest-states-gallery-west-virginia.jpg"'), true);
    assert.equal(p004.includes('"/images/articles/us-cheapest-states-gallery-arkansas.jpg"'), true);
    assert.equal(p005.includes('"/images/articles/london-luxury-flats-gallery-vauxhall.jpg"'), true);
    assert.equal(p005.includes('"/images/articles/london-luxury-flats-gallery-south-quay.jpg"'), true);
    assert.equal(p005.includes('"/images/articles/toronto-dc-gallery-cabbagetown-toronto.jpg"'), true);
    assert.equal(p005.includes('"/images/articles/toronto-dc-gallery-washington-dc.jpg"'), true);

    // Fixed alt texts in 004 and 005
    assert.equal(p004.includes('Overholser Mansion residence in the Heritage Hills neighborhood of Oklahoma City'), true);
    assert.equal(p004.includes('Scotland, South Dakota'), true);
    assert.equal(p005.includes('Jigjiga, Deegaanka Soomaalida'), true);
    assert.equal(p005.includes('jigjia-Deegaanka'), false);
    assert.equal(p005.includes('Singapore Marina Bay waterfront and commercial skyline'), true);

    // Fixed 6 market / comparison mappings in 006
    const p006B = p006.split(/^begin;/m)[1] || '';
    const gmBlock = p006B.split('-- B3. Remediate Remaining 21 Published Articles')[0] || '';
    assert.equal(gmBlock.includes('/images/markets/addis-ababa-urban-skyline.jpg'), true);
    assert.equal(gmBlock.includes('/images/markets/uk-residential-housing.jpg'), true);
    assert.equal(gmBlock.includes('/images/markets/london-residential-streets.jpg'), true);
    assert.equal(gmBlock.includes('/images/markets/berlin-residential-quarter.jpg'), true);
    assert.equal(gmBlock.includes('/images/markets/toledo-ohio-residential.jpg'), true);
    assert.equal(gmBlock.includes('/images/markets/cleveland-ohio-residential.jpg'), true);
    assert.equal(gmBlock.includes('/images/articles/ethiopia-regional-rental-cities-2026.jpg'), false);
    assert.equal(gmBlock.includes('/images/articles/uk-planning-infrastructure-act-housing-reform.jpg'), false);
    assert.equal(gmBlock.includes('/images/properties/london-kensington-townhouse.jpg'), false);
    assert.equal(gmBlock.includes('/images/articles/brown-discount-commercial-retrofit-yields.jpg'), false);
    assert.equal(gmBlock.includes('/images/articles/us-affordable-places-to-buy-2027.jpg'), false);
    assert.equal(gmBlock.includes('/images/articles/us-cheapest-states-to-live-2026.jpg'), false);

    // Landmark-accurate alt text in 006
    assert.equal(/CN Tower/i.test(gmBlock), false, 'Toronto Harbourfront photo does not depict CN Tower');
    assert.equal(/Margalla Hills/i.test(gmBlock), false, 'Centaurus photo alt should describe Centaurus towers');
    assert.equal(/light rail tramway/i.test(gmBlock), false, 'Prenzlauer Berg photo alt should not mention light rail tramway');
  });
});
