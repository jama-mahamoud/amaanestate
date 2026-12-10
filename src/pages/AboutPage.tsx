import React from 'react';
import { Link } from 'react-router-dom';
import { getCanonicalOrigin, useSEO } from '../hooks/useSEO';
import { STATIC_ROUTE_SEO_META } from '../lib/seoUtils';
import { resolveEditorialImage } from '../lib/editorialImages';
import { ABOUT_CORE_MISSION_SECTIONS, TRUST_DOCUMENTS } from '../lib/trustContent';
import TrustDocumentSections from '../components/legal/TrustDocumentSections';
import NewsletterBox from '../components/editorial/NewsletterBox';
import OptimizedImage from '../components/ui/OptimizedImage';

export default function AboutPage() {
  const origin = getCanonicalOrigin();
  const aboutMeta = STATIC_ROUTE_SEO_META['/about'];
  const doc = TRUST_DOCUMENTS['/about'];

  useSEO({
    title: aboutMeta.title,
    description: aboutMeta.description,
    url: `${origin}/about`,
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: aboutMeta.pageName,
        description: aboutMeta.description,
        url: `${origin}/about`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'About', item: `${origin}/about` },
        ],
      },
    ],
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10 sm:space-y-14">
      <header className="space-y-3 sm:space-y-4 border-b border-[#E5E0D8] pb-7 sm:pb-10">
        <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">
          {doc.eyebrow}
        </p>
        <h1 className="text-2xl sm:text-4xl lg:text-5xl font-serif font-semibold text-[#141413] max-w-3xl leading-tight">
          {doc.title}
        </h1>
        {doc.subtitle && (
          <p className="text-sm sm:text-lg text-[#4A4843] leading-relaxed max-w-2xl">
            {doc.subtitle}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-start">
        <div className="lg:col-span-7 min-w-0">
          <TrustDocumentSections sections={ABOUT_CORE_MISSION_SECTIONS} />
        </div>

        <aside className="lg:col-span-5 min-w-0 space-y-5 sm:space-y-6">
          <div className="aspect-[4/3] overflow-hidden rounded bg-[#EBE6DF]">
            <OptimizedImage
              src={resolveEditorialImage('architecture-pavilion')}
              alt="Minimalist contemporary architectural residence"
              widths={[480, 640]}
              sizes="(max-width: 1023px) calc(100vw - 2rem), 420px"
              width={640}
              height={480}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-6 space-y-3">
            <h3 className="text-lg font-serif font-semibold text-[#141413]">Editorial Governance</h3>
            <p className="text-sm text-[#5C5A55] leading-relaxed">
              Every research briefing and feature adheres to our published standards for source verification, conflict-of-interest disclosure, and factual corrections.
            </p>
            <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-[#1E3A5F]">
              <Link to="/editorial-policy" className="inline-flex items-center min-h-[36px] hover:underline">Editorial Policy &rarr;</Link>
              <Link to="/contact" className="inline-flex items-center min-h-[36px] hover:underline">Contact Editorial Desk &rarr;</Link>
            </div>
          </div>
        </aside>
      </div>

      <NewsletterBox source="about" />
    </div>
  );
}
