import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building,
  Building2,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  Mail,
  Newspaper,
  ShieldCheck,
} from 'lucide-react';
import { getCanonicalOrigin, useSEO } from '../hooks/useSEO';
import {
  buildBreadcrumbStructuredData,
  CANONICAL_SITE_ORIGIN,
  STATIC_ROUTE_SEO_META,
} from '../lib/seoUtils';
import { OFFICIAL_CONTACT_EMAIL } from '../lib/trustContent';
import { submitAdvertisingInquiry } from '../services/advertisingService';
import { AdvertisingInquiry, AdvertisingServiceType } from '../types';
import { toast } from 'sonner';

interface ServiceOffering {
  id: AdvertisingServiceType;
  title: string;
  startingPrice: string;
  description: string;
  icon: React.ReactNode;
  iconWellClass: string;
  topAccentClass: string;
  accentTextClass: string;
  cardHoverClass: string;
  cardSelectedClass: string;
}

const SERVICE_OFFERINGS: ServiceOffering[] = [
  {
    id: 'featured_business',
    title: 'Featured Business Promotion',
    startingPrice: '$50',
    description: 'Promote your company and services.',
    icon: <Building2 size={20} className="text-[#244C70]" aria-hidden="true" />,
    iconWellClass:
      'bg-[#244C70]/[0.08] border-[#244C70]/20 group-hover:bg-[#244C70]/[0.14] group-hover:border-[#244C70]/35',
    topAccentClass: 'bg-[#244C70]',
    accentTextClass: 'text-[#244C70]',
    cardHoverClass: 'hover:border-[#244C70]/45',
    cardSelectedClass: 'border-[#244C70]/60 ring-1 ring-[#244C70]/25',
  },
  {
    id: 'sponsored_article',
    title: 'Sponsored Articles',
    startingPrice: '$100',
    description: 'Showcase your expertise and projects.',
    icon: <Newspaper size={20} className="text-[#A47732]" aria-hidden="true" />,
    iconWellClass:
      'bg-[#A47732]/[0.09] border-[#A47732]/25 group-hover:bg-[#A47732]/[0.15] group-hover:border-[#A47732]/40',
    topAccentClass: 'bg-[#A47732]',
    accentTextClass: 'text-[#A47732]',
    cardHoverClass: 'hover:border-[#A47732]/45',
    cardSelectedClass: 'border-[#A47732]/60 ring-1 ring-[#A47732]/25',
  },
  {
    id: 'featured_property',
    title: 'Featured Property & Development Promotion',
    startingPrice: '$50',
    description: 'Highlight developments and property projects.',
    icon: <Building size={20} className="text-[#47765A]" aria-hidden="true" />,
    iconWellClass:
      'bg-[#47765A]/[0.08] border-[#47765A]/22 group-hover:bg-[#47765A]/[0.14] group-hover:border-[#47765A]/38',
    topAccentClass: 'bg-[#47765A]',
    accentTextClass: 'text-[#47765A]',
    cardHoverClass: 'hover:border-[#47765A]/45',
    cardSelectedClass: 'border-[#47765A]/60 ring-1 ring-[#47765A]/25',
  },
  {
    id: 'market_research',
    title: 'Market Research Partnerships',
    startingPrice: '$150',
    description: 'Collaborate on global property market research.',
    icon: <ChartNoAxesCombined size={20} className="text-[#79558A]" aria-hidden="true" />,
    iconWellClass:
      'bg-[#79558A]/[0.08] border-[#79558A]/22 group-hover:bg-[#79558A]/[0.14] group-hover:border-[#79558A]/38',
    topAccentClass: 'bg-[#79558A]',
    accentTextClass: 'text-[#79558A]',
    cardHoverClass: 'hover:border-[#79558A]/45',
    cardSelectedClass: 'border-[#79558A]/60 ring-1 ring-[#79558A]/25',
  },
];

const BUDGET_OPTIONS = [
  '$50 – $149 (Introductory Campaign)',
  '$150 – $499',
  '$500 – $1,499',
  '$1,500 – $4,999',
  '$5,000+',
  'Custom / To Be Scoped',
];

const SERVICE_SELECT_OPTIONS: Array<{ value: AdvertisingServiceType; label: string }> = [
  { value: 'featured_business', label: 'Featured Business Promotion (Starting at $50)' },
  { value: 'sponsored_article', label: 'Sponsored Articles (Starting at $100)' },
  {
    value: 'featured_property',
    label: 'Featured Property & Development Promotion (Starting at $50)',
  },
  { value: 'market_research', label: 'Market Research Partnerships (Starting at $150)' },
  { value: 'custom_partnership', label: 'Multi-Service Campaign / Custom Partnership' },
];

export default function AdvertisePage() {
  const origin = getCanonicalOrigin();
  const seoMeta = STATIC_ROUTE_SEO_META['/advertise'];

  useSEO({
    title: seoMeta.title,
    description: seoMeta.description,
    url: `${origin}/advertise`,
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: seoMeta.pageName,
        description: seoMeta.description,
        url: `${CANONICAL_SITE_ORIGIN}/advertise`,
        inLanguage: 'en',
      },
      buildBreadcrumbStructuredData([
        { name: 'Home', item: `${CANONICAL_SITE_ORIGIN}/` },
        { name: seoMeta.pageName, item: `${CANONICAL_SITE_ORIGIN}/advertise` },
      ]),
    ],
  });

  const servicesSectionRef = useRef<HTMLElement>(null);
  const partnershipSectionRef = useRef<HTMLElement>(null);
  const formSectionRef = useRef<HTMLDivElement>(null);
  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [country, setCountry] = useState('');
  const [serviceInterest, setServiceInterest] =
    useState<AdvertisingServiceType>('featured_business');
  const [estimatedBudget, setEstimatedBudget] = useState(BUDGET_OPTIONS[0]);
  const [campaignDetails, setCampaignDetails] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<AdvertisingInquiry | null>(null);
  const [disclosureOpen, setDisclosureOpen] = useState(false);

  const scrollToServices = () => {
    servicesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToInquiryForm = (focusNameInput = true) => {
    const target = formSectionRef.current || partnershipSectionRef.current;
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusNameInput) {
      setTimeout(() => fullNameInputRef.current?.focus(), 350);
    }
  };

  const handleExploreService = (serviceId: AdvertisingServiceType) => {
    setServiceInterest(serviceId);
    if (serviceId === 'market_research' && estimatedBudget === BUDGET_OPTIONS[0]) {
      setEstimatedBudget(BUDGET_OPTIONS[1]);
    }
    setSubmittedRecord(null);
    setFormError(null);
    scrollToInquiryForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setFormError(null);

    const trimmedName = fullName.trim();
    const trimmedCompany = companyName.trim();
    const trimmedEmail = businessEmail.trim().toLowerCase();
    const trimmedCountry = country.trim();
    const trimmedDetails = campaignDetails.trim();
    const trimmedWebsite = websiteUrl.trim();

    if (trimmedName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (trimmedCompany.length < 2) {
      setFormError('Please enter your company or organization name.');
      return;
    }
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmedEmail)) {
      setFormError('Please enter a valid business email address.');
      return;
    }
    if (trimmedCountry.length < 2) {
      setFormError('Please specify your country or target region.');
      return;
    }
    if (trimmedDetails.length < 10) {
      setFormError('Please provide campaign details (at least 10 characters).');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    const res = await submitAdvertisingInquiry({
      fullName: trimmedName,
      companyName: trimmedCompany,
      businessEmail: trimmedEmail,
      websiteUrl: trimmedWebsite || undefined,
      country: trimmedCountry,
      serviceInterest,
      estimatedBudget,
      campaignDetails: trimmedDetails,
      sourcePath: '/advertise',
    });

    submittingRef.current = false;
    setSubmitting(false);

    if (res.success && res.inquiry) {
      setSubmittedRecord(res.inquiry);
      setFullName('');
      setCompanyName('');
      setBusinessEmail('');
      setWebsiteUrl('');
      setCountry('');
      setCampaignDetails('');
      toast.success('Your advertising inquiry has been submitted to AmaanEstate.');
    } else {
      const msg =
        res.error || 'Unable to submit your inquiry right now. Please check your details.';
      setFormError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="pb-14 sm:pb-20">
      {/* A. Compact Hero Section */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-10 sm:pb-12 border-b border-[#E5E0D8]">
        <div className="max-w-3xl space-y-5">
          <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#8C4A27]">
            AMAAN ESTATE · COMMERCIAL PARTNERSHIPS
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif font-semibold leading-[1.08] text-[#141413] tracking-tight text-balance">
            Grow Your Brand. Reach Global Markets.
          </h1>
          <p className="text-base sm:text-lg text-[#4A4843] leading-relaxed max-w-2xl">
            Partner with AmaanEstate to position your brand, developments, and market research before an international real estate audience.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={scrollToServices}
              className="btn-advertise-gradient inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 text-white text-sm font-semibold rounded-[4px] cursor-pointer whitespace-nowrap"
            >
              <span>Explore Services</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollToInquiryForm(true)}
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#141413] text-sm font-semibold rounded-[4px] transition-colors cursor-pointer whitespace-nowrap"
            >
              Contact Partnerships
            </button>
          </div>
        </div>
      </section>

      {/* B. Four Commercial Service Cards */}
      <section
        id="commercial-services"
        ref={servicesSectionRef}
        aria-labelledby="commercial-services-heading"
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-7">
          <h2
            id="commercial-services-heading"
            className="text-2xl sm:text-3xl font-serif font-semibold text-[#141413]"
          >
            Commercial Services
          </h2>
          <p className="text-xs text-[#5C5A55]">
            Introductory starting proposals · Final quotes depend on scope
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {SERVICE_OFFERINGS.map((service) => {
            const isSelected = serviceInterest === service.id;
            return (
              <article
                key={service.id}
                className={`group relative overflow-hidden bg-white border rounded-md p-6 sm:p-7 shadow-[0_1px_3px_rgba(20,20,19,0.04)] hover:shadow-[0_10px_24px_-10px_rgba(20,20,19,0.1)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-6 ${
                  isSelected
                    ? service.cardSelectedClass
                    : `border-[#E5E0D8] ${service.cardHoverClass}`
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-[2px] opacity-80 group-hover:opacity-100 transition-opacity ${service.topAccentClass}`}
                />

                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className={`w-11 h-11 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-200 ${service.iconWellClass}`}
                    >
                      {service.icon}
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wider block ${service.accentTextClass}`}
                      >
                        Starting at
                      </span>
                      <span className="text-xl font-serif font-semibold text-[#141413] tabular-nums">
                        {service.startingPrice}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-lg sm:text-xl font-serif font-semibold text-[#141413] leading-snug">
                      {service.title}
                    </h3>
                    <p className="text-sm text-[#4A4843] leading-relaxed">
                      {service.description}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E5E0D8] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#5C5A55]">Scoped to requirements</span>
                  <button
                    type="button"
                    onClick={() => handleExploreService(service.id)}
                    aria-label={`Explore ${service.title}`}
                    className="group/btn inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-[#1E3A5F] hover:bg-[#142944] text-white text-xs font-semibold rounded-[4px] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Explore</span>
                    <ArrowRight
                      size={14}
                      aria-hidden="true"
                      className="transition-transform duration-200 group-hover/btn:translate-x-0.5"
                    />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* C. Simple Partnership Inquiry Section + Preserved Form */}
      <section
        id="start-partnership"
        ref={partnershipSectionRef}
        aria-labelledby="start-partnership-heading"
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-10 space-y-6 scroll-mt-20"
      >
        <div className="bg-white border border-[#E5E0D8] rounded-md p-6 sm:p-8 shadow-[0_1px_3px_rgba(20,20,19,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2
              id="start-partnership-heading"
              className="text-2xl sm:text-3xl font-serif font-semibold text-[#141413]"
            >
              Start a Partnership
            </h2>
            <p className="text-sm text-[#4A4843] leading-relaxed">
              Submit your inquiry below or contact our commercial desk directly for campaign scoping.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row sm:items-center gap-3 sm:gap-4 shrink-0">
            <a
              href={`mailto:${OFFICIAL_CONTACT_EMAIL}?subject=${encodeURIComponent(
                'AmaanEstate Commercial Partnership Inquiry'
              )}`}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#1E3A5F] hover:text-[#141413] underline underline-offset-4 break-all"
            >
              <Mail size={15} className="shrink-0" aria-hidden="true" />
              <span>{OFFICIAL_CONTACT_EMAIL}</span>
            </a>
            <button
              type="button"
              onClick={() => scrollToInquiryForm(true)}
              className="inline-flex items-center justify-center min-h-[42px] px-5 py-2 bg-[#1E3A5F] hover:bg-[#142944] text-white text-sm font-semibold rounded-[4px] transition-colors cursor-pointer whitespace-nowrap"
            >
              Submit an Inquiry
            </button>
          </div>
        </div>

        {/* Preserved Validated Inquiry Form */}
        <div
          id="advertising-inquiry-form"
          ref={formSectionRef}
          className="bg-white border border-[#E5E0D8] rounded-md p-6 sm:p-8 shadow-[0_1px_3px_rgba(20,20,19,0.04)] scroll-mt-24"
        >
          {submittedRecord ? (
            <div className="py-4 sm:py-6 space-y-5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  size={24}
                  className="text-[#14532D] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h3 className="text-2xl font-serif font-semibold text-[#141413]">
                    Advertising Inquiry Received
                  </h3>
                  <p className="text-sm text-[#4A4843] leading-relaxed">
                    Thank you, <strong>{submittedRecord.full_name}</strong>. Your inquiry for{' '}
                    <strong>{submittedRecord.company_name}</strong> has been recorded and routed to the AmaanEstate commercial team.
                  </p>
                </div>
              </div>

              <dl className="bg-[#FAF8F5] border border-[#E5E0D8] rounded p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[#5C5A55] font-semibold uppercase tracking-wider">
                    Reference ID
                  </dt>
                  <dd className="font-mono text-[#141413] mt-0.5 break-all">
                    {submittedRecord.id}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#5C5A55] font-semibold uppercase tracking-wider">
                    Selected Service
                  </dt>
                  <dd className="text-[#141413] font-medium mt-0.5">
                    {SERVICE_SELECT_OPTIONS.find(
                      (s) => s.value === submittedRecord.service_interest
                    )?.label || submittedRecord.service_interest}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#5C5A55] font-semibold uppercase tracking-wider">
                    Business Email
                  </dt>
                  <dd className="text-[#141413] mt-0.5 break-all">
                    {submittedRecord.business_email}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#5C5A55] font-semibold uppercase tracking-wider">
                    Estimated Budget
                  </dt>
                  <dd className="text-[#141413] mt-0.5">{submittedRecord.estimated_budget}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSubmittedRecord(null)}
                  className="min-h-[44px] px-5 py-2.5 bg-[#1E3A5F] hover:bg-[#142944] text-white text-sm font-semibold rounded-[4px] transition-colors cursor-pointer"
                >
                  Submit Another Inquiry
                </button>
                <a
                  href={`mailto:${OFFICIAL_CONTACT_EMAIL}`}
                  className="min-h-[44px] px-5 py-2.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#141413] text-sm font-semibold rounded-[4px] inline-flex items-center"
                >
                  Email {OFFICIAL_CONTACT_EMAIL}
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div className="border-b border-[#E5E0D8] pb-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <h3 className="text-xl font-serif font-semibold text-[#141413]">
                  Partnership Inquiry Form
                </h3>
                <p className="text-xs text-[#5C5A55]">
                  Fields marked * are required.
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded p-3.5 text-xs sm:text-sm flex items-start gap-2.5"
                >
                  <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="adv-full-name"
                    className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                  >
                    Full Name *
                  </label>
                  <input
                    ref={fullNameInputRef}
                    id="adv-full-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="adv-company-name"
                    className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                  >
                    Company / Organization *
                  </label>
                  <input
                    id="adv-company-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={160}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Company, developer, studio, or agency"
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="adv-business-email"
                    className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                  >
                    Business Email *
                  </label>
                  <input
                    id="adv-business-email"
                    type="email"
                    required
                    maxLength={254}
                    value={businessEmail}
                    onChange={(e) => setBusinessEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="adv-website-url"
                    className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                  >
                    Website URL <span className="normal-case font-normal">(Optional)</span>
                  </label>
                  <input
                    id="adv-website-url"
                    type="url"
                    maxLength={300}
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yourcompany.com"
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="adv-country"
                    className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                  >
                    Country *
                  </label>
                  <input
                    id="adv-country"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. United Arab Emirates, United Kingdom, USA"
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="adv-budget"
                    className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                  >
                    Estimated Budget *
                  </label>
                  <select
                    id="adv-budget"
                    required
                    value={estimatedBudget}
                    onChange={(e) => setEstimatedBudget(e.target.value)}
                    className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {BUDGET_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="adv-service"
                  className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                >
                  Advertising Service Interested In *
                </label>
                <select
                  id="adv-service"
                  required
                  value={serviceInterest}
                  onChange={(e) => setServiceInterest(e.target.value as AdvertisingServiceType)}
                  className="w-full min-w-0 h-11 px-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F]"
                >
                  {SERVICE_SELECT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="adv-campaign-details"
                  className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] block"
                >
                  Campaign Details / Message *
                </label>
                <textarea
                  id="adv-campaign-details"
                  rows={4}
                  required
                  minLength={10}
                  maxLength={4000}
                  value={campaignDetails}
                  onChange={(e) => setCampaignDetails(e.target.value)}
                  placeholder="Describe your company, project, target markets, and timeline..."
                  className="w-full min-w-0 p-3.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm text-[#141413] focus:outline-none focus:border-[#1E3A5F] resize-y"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto min-h-[44px] px-7 py-2.5 bg-[#1E3A5F] hover:bg-[#142944] disabled:opacity-60 text-white text-sm font-semibold rounded-[4px] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {submitting ? 'Submitting Inquiry...' : 'Submit Advertising Inquiry'}
                </button>
                <span className="text-[11px] text-[#5C5A55]">
                  Inquiries are reviewed individually before quoting.
                </span>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* D. Minimal Trust & Disclosure Links + Compact Expandable Section */}
      <section
        aria-label="Commercial disclosures and policies"
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-2"
      >
        <div className="border-t border-[#E5E0D8] pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              aria-expanded={disclosureOpen}
              onClick={() => setDisclosureOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] hover:text-[#1E3A5F] cursor-pointer"
            >
              <ShieldCheck size={15} className="text-[#1E3A5F] shrink-0" aria-hidden="true" />
              <span>Pricing Terms, Editorial Independence &amp; Disclosure</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform ${disclosureOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#5C5A55]">
              <Link
                to="/advertising-disclosure"
                className="text-[#1E3A5F] hover:text-[#141413] underline underline-offset-4"
              >
                Advertising Disclosure
              </Link>
              <Link
                to="/editorial-policy"
                className="text-[#1E3A5F] hover:text-[#141413] underline underline-offset-4"
              >
                Editorial Policy
              </Link>
              <Link
                to="/contact"
                className="text-[#1E3A5F] hover:text-[#141413] underline underline-offset-4"
              >
                Contact
              </Link>
            </div>
          </div>

          {disclosureOpen && (
            <div className="bg-white border border-[#E5E0D8] rounded-md p-5 text-xs text-[#4A4843] leading-relaxed grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <p className="font-semibold text-[#141413]">Introductory Pricing Scope</p>
                <p>
                  Listed starting prices ($50 for Featured Business Promotion or Featured Property Promotion, $100 for Sponsored Articles, and $150 for Market Research Partnerships) are introductory proposals rather than fixed rates. Final pricing depends on campaign scope, deliverables, editorial effort, and placement duration.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-[#141413]">Editorial Independence &amp; Disclosure</p>
                <p>
                  All sponsored articles and commercial placements are clearly labeled as Sponsored Content in accordance with our{' '}
                  <Link to="/advertising-disclosure" className="text-[#1E3A5F] underline">
                    Advertising Disclosure
                  </Link>
                  . AmaanEstate maintains strict editorial independence and does not promise guaranteed leads, sales, search rankings, or traffic impressions.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
