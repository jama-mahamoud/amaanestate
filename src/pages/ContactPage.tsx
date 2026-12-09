import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { getCanonicalOrigin, useSEO } from '../hooks/useSEO';
import {
  buildBreadcrumbStructuredData,
  CANONICAL_SITE_ORIGIN,
  STATIC_ROUTE_SEO_META,
} from '../lib/seoUtils';
import { submitContactMessage } from '../services/editorialService';
import { OFFICIAL_CONTACT_EMAIL, TRUST_DOCUMENTS } from '../lib/trustContent';
import { toast } from 'sonner';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Editorial Tip / Press Inquiry');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const origin = getCanonicalOrigin();
  const seoMeta = STATIC_ROUTE_SEO_META['/contact'];
  const doc = TRUST_DOCUMENTS['/contact'];
  useSEO({
    title: seoMeta.title,
    description: seoMeta.description,
    url: `${origin}/contact`,
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: seoMeta.pageName,
        description: seoMeta.description,
        url: `${CANONICAL_SITE_ORIGIN}/contact`,
        inLanguage: 'en',
      },
      buildBreadcrumbStructuredData([
        { name: 'Home', item: `${CANONICAL_SITE_ORIGIN}/` },
        { name: seoMeta.pageName, item: `${CANONICAL_SITE_ORIGIN}/contact` },
      ]),
    ],
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await submitContactMessage({ name, email, subject, message });
    setSubmitting(false);

    if (res.success) {
      setName('');
      setEmail('');
      setMessage('');
      setSent(true);
      toast.success('Your message has been delivered to the AMAAN ESTATE desk.');
    } else {
      toast.error(res.error || 'Unable to send message. Please verify your details.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8 sm:space-y-12">
      <header className="space-y-3 sm:space-y-4 border-b border-[#E5E0D8] pb-6 sm:pb-8">
        <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">
          {doc.eyebrow}
        </p>
        <h1 className="text-2xl sm:text-4xl lg:text-5xl font-serif font-semibold text-[#141413]">
          {doc.title}
        </h1>
        {doc.subtitle && (
          <p className="text-sm sm:text-base text-[#4A4843] max-w-2xl leading-relaxed">
            {doc.subtitle}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-start">
        <div className="lg:col-span-5 min-w-0 space-y-6">
          <div className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-6 space-y-5">
            <h2 className="text-xl font-serif font-semibold text-[#141413]">
              Direct Official Contact Desk
            </h2>
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-widest text-[#5C5A55] font-semibold">
                  Official Contact Desk
                </dt>
                <dd className="mt-1.5">
                  <a
                    href={`mailto:${OFFICIAL_CONTACT_EMAIL}`}
                    className="inline-flex items-center min-h-[36px] text-[#1E3A5F] hover:text-[#141413] font-medium underline underline-offset-4 transition-colors break-all"
                  >
                    {OFFICIAL_CONTACT_EMAIL}
                  </a>
                </dd>
                <p className="text-xs text-[#5C5A55] mt-2 leading-relaxed">
                  For editorial inquiries, housing research collaborations, advertising partnerships, privacy requests, and reader corrections.
                </p>
              </div>
            </dl>
            <p className="text-xs text-[#5C5A55] leading-relaxed border-t border-[#E5E0D8] pt-4">
              Before pitching an article or submitting factual evidence, please review our{' '}
              <Link to="/editorial-policy" className="text-[#1E3A5F] underline">
                Editorial Policy
              </Link>{' '}
              and{' '}
              <Link to="/corrections-policy" className="text-[#1E3A5F] underline">
                Corrections Policy
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 min-w-0 bg-white border border-[#E5E0D8] rounded p-4 sm:p-8">
          {sent ? (
            <div className="py-6 sm:py-8 space-y-4">
              <h2 className="text-2xl font-serif font-semibold text-[#141413]">Message Received</h2>
              <p className="text-sm text-[#4A4843] leading-relaxed">
                Thank you for contacting AMAAN ESTATE. Our editorial or partnerships coordinator will review your submission and respond promptly.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 bg-[#1E3A5F] text-white text-sm font-semibold rounded cursor-pointer"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <h2 className="text-xl font-serif font-semibold text-[#141413]">Send a Message</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 min-w-0">
                  <label htmlFor="contact-name" className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label htmlFor="contact-email" className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@organization.com"
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-subject" className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block">
                  Subject
                </label>
                <select
                  id="contact-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                >
                  <option value="Editorial Tip / Press Inquiry">Editorial Tip / Press Inquiry</option>
                  <option value="Architecture Submission">Architecture Submission</option>
                  <option value="Research & Data Collaboration">Research &amp; Data Collaboration</option>
                  <option value="Advertising & Sponsorship">Advertising &amp; Sponsorship</option>
                  <option value="Reader Correction">Reader Correction</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-message" className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  minLength={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your inquiry, architectural project notes, or research topic..."
                  className="w-full min-w-0 p-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F] resize-y"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto h-11 px-6 bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 text-white text-sm font-semibold rounded transition-colors cursor-pointer"
              >
                {submitting ? 'Delivering...' : 'Submit Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
