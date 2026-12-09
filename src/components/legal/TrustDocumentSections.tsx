import React from 'react';
import { Link } from 'react-router-dom';
import { TrustInlinePart, TrustSection } from '../../lib/trustContent';

function renderInlineParts(parts: TrustInlinePart[]): React.ReactNode {
  return parts.map((part, idx) => {
    if (typeof part === 'string') {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    if ('strong' in part) {
      return (
        <strong key={idx} className="text-[#141413]">
          {part.strong}
        </strong>
      );
    }
    if ('code' in part) {
      return (
        <code
          key={idx}
          className="font-mono text-xs sm:text-sm bg-[#FAF8F5] px-1.5 py-0.5 rounded border border-[#E5E0D8]"
        >
          {part.code}
        </code>
      );
    }

    const { href, label, external } = part.link;
    if (href.startsWith('mailto:') || external) {
      return (
        <a
          key={idx}
          href={href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
          className="text-[#1E3A5F] underline font-medium hover:text-[#141413]"
        >
          {label}
        </a>
      );
    }

    return (
      <Link key={idx} to={href} className="text-[#1E3A5F] underline font-medium hover:text-[#141413]">
        {label}
      </Link>
    );
  });
}

export default function TrustDocumentSections({
  sections,
}: {
  sections: TrustSection[];
}) {
  return (
    <div className="space-y-7 sm:space-y-8 text-[15px] sm:text-base text-[#292825] leading-relaxed">
      {sections.map((section, idx) => (
        <section
          key={idx}
          className={`space-y-3 ${section.topBorder ? 'border-t border-[#E5E0D8] pt-6' : ''}`}
        >
          <h2 className="text-xl sm:text-2xl font-serif font-semibold text-[#141413]">
            {section.heading}
          </h2>
          {section.blocks.map((block, bIdx) => {
            if (block.type === 'p') {
              return <p key={bIdx}>{renderInlineParts(block.parts)}</p>;
            }
            if (block.type === 'ul') {
              return (
                <ul key={bIdx} className="list-disc pl-5 space-y-2 text-[#3F3D39]">
                  {block.items.map((item, iIdx) => (
                    <li key={iIdx}>{renderInlineParts(item)}</li>
                  ))}
                </ul>
              );
            }
            return (
              <div key={bIdx} className="space-y-1.5 pt-1">
                <h3 className="text-base font-sans font-semibold text-[#141413]">
                  {block.heading}
                </h3>
                {block.paragraphs.map((para, pIdx) => (
                  <p key={pIdx} className="text-[#3F3D39]">
                    {renderInlineParts(para)}
                  </p>
                ))}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
