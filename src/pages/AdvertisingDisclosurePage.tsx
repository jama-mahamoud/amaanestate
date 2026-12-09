import React from 'react';
import { getCanonicalOrigin, useSEO } from '../hooks/useSEO';
import {
  buildBreadcrumbStructuredData,
  CANONICAL_SITE_ORIGIN,
  STATIC_ROUTE_SEO_META,
} from '../lib/seoUtils';
import { TRUST_DOCUMENTS } from '../lib/trustContent';
import TrustDocumentSections from '../components/legal/TrustDocumentSections';

export default function AdvertisingDisclosurePage() {
  const origin = getCanonicalOrigin();
  const seoMeta = STATIC_ROUTE_SEO_META['/advertising-disclosure'];
  const doc = TRUST_DOCUMENTS['/advertising-disclosure'];
  useSEO({
    title: seoMeta.title,
    description: seoMeta.description,
    url: `${origin}/advertising-disclosure`,
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: seoMeta.pageName,
        description: seoMeta.description,
        url: `${CANONICAL_SITE_ORIGIN}/advertising-disclosure`,
        inLanguage: 'en',
      },
      buildBreadcrumbStructuredData([
        { name: 'Home', item: `${CANONICAL_SITE_ORIGIN}/` },
        { name: seoMeta.pageName, item: `${CANONICAL_SITE_ORIGIN}/advertising-disclosure` },
      ]),
    ],
  });

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-8 sm:space-y-10 break-words [overflow-wrap:anywhere]">
      <header className="space-y-3 border-b border-[#E5E0D8] pb-6 sm:pb-8">
        <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">
          {doc.eyebrow}
        </p>
        <h1 className="text-2xl sm:text-4xl font-serif font-semibold text-[#141413]">
          {doc.title}
        </h1>
        {doc.lastUpdated && <p className="text-sm text-[#5C5A55]">{doc.lastUpdated}</p>}
      </header>

      <TrustDocumentSections sections={doc.sections} />
    </article>
  );
}
