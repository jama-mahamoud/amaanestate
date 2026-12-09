import React from 'react';
import { getCanonicalOrigin, useSEO } from '../hooks/useSEO';
import { STATIC_ROUTE_SEO_META } from '../lib/seoUtils';
import { TRUST_DOCUMENTS } from '../lib/trustContent';
import TrustDocumentSections from '../components/legal/TrustDocumentSections';

export default function EditorialPolicyPage() {
  const origin = getCanonicalOrigin();
  const meta = STATIC_ROUTE_SEO_META['/editorial-policy'];
  const doc = TRUST_DOCUMENTS['/editorial-policy'];

  useSEO({
    title: meta.title,
    description: meta.description,
    url: `${origin}/editorial-policy`,
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: meta.pageName,
        description: meta.description,
        url: `${origin}/editorial-policy`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Editorial Policy & Standards',
            item: `${origin}/editorial-policy`,
          },
        ],
      },
    ],
  });

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6 sm:space-y-8 break-words [overflow-wrap:anywhere]">
      <header className="space-y-3 border-b border-[#E5E0D8] pb-6 sm:pb-8">
        <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">{doc.eyebrow}</p>
        <h1 className="text-2xl sm:text-4xl font-serif font-semibold text-[#141413]">
          {doc.title}
        </h1>
        {doc.lastUpdated && <p className="text-sm text-[#5C5A55]">{doc.lastUpdated}</p>}
      </header>

      <TrustDocumentSections sections={doc.sections} />
    </article>
  );
}
