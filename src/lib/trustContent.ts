export const OFFICIAL_CONTACT_EMAIL = 'info@amaanestate.com';

export interface TrustInlineLink {
  label: string;
  href: string;
  external?: boolean;
}

export type TrustInlinePart =
  | string
  | { strong: string }
  | { code: string }
  | { link: TrustInlineLink };

export type TrustBlock =
  | { type: 'p'; parts: TrustInlinePart[] }
  | { type: 'ul'; items: TrustInlinePart[][] }
  | {
      type: 'subsection';
      heading: string;
      paragraphs: TrustInlinePart[][];
    };

export interface TrustSection {
  heading: string;
  blocks: TrustBlock[];
  topBorder?: boolean;
}

export interface TrustDocument {
  path: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  lastUpdated?: string;
  sections: TrustSection[];
}

export const ABOUT_CORE_MISSION_SECTIONS: TrustSection[] = [
  {
    heading: 'Our Editorial & Market Research Mission',
    blocks: [
      {
        type: 'p',
        parts: [
          'The global property industry spans trillions of dollars in infrastructure, residential housing, commercial architecture, and building technology—yet public discourse is often fragmented between brokerage marketing and short-lived headlines.',
        ],
      },
      {
        type: 'p',
        parts: [
          'AmaanEstate bridges that gap by uniting financial rigor, housing market research, architectural criticism, construction reporting, and global market intelligence under a single English-first international platform.',
        ],
      },
    ],
  },
  {
    heading: 'Who Reads AMAAN ESTATE',
    blocks: [
      {
        type: 'ul',
        items: [
          ['Institutional and private real estate investors evaluating market fundamentals.'],
          ['Architects, urban designers, and spatial planners exploring climate-responsive craft.'],
          ['Structural engineers, contractors, and material scientists advancing low-carbon construction.'],
          ['Homeowners seeking durable architectural renovations and smart energy systems.'],
          ['Policy researchers and industry analysts tracking global zoning and regulatory shifts.'],
        ],
      },
    ],
  },
  {
    heading: 'Editorial Governance & Public Accountability',
    blocks: [
      {
        type: 'p',
        parts: [
          'Every research briefing and feature adheres to our published standards for source verification, conflict-of-interest disclosure, and factual corrections. Explore our ',
          { link: { label: 'Editorial Policy', href: '/editorial-policy' } },
          ', ',
          { link: { label: 'Corrections & Fact-Checking Policy', href: '/corrections-policy' } },
          ', ',
          { link: { label: 'Advertising Disclosure', href: '/advertising-disclosure' } },
          ', or reach the desk directly at ',
          { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
          ' and via our ',
          { link: { label: 'Contact Page', href: '/contact' } },
          '.',
        ],
      },
    ],
  },
];

export const TRUST_DOCUMENTS: Record<string, TrustDocument> = {
  '/about': {
    path: '/about',
    eyebrow: 'About AmaanEstate',
    title: 'Global Real Estate Media, Research & Market Intelligence',
    subtitle:
      'AmaanEstate (amaanestate.com) is an independent global real estate platform providing property market news, housing research, real estate investment insights, market analysis, industry developments, and international market intelligence.',
    sections: ABOUT_CORE_MISSION_SECTIONS,
  },
  '/contact': {
    path: '/contact',
    eyebrow: 'Contact & Inquiries',
    title: 'Reach the AMAAN ESTATE Desk',
    subtitle:
      'For editorial pitches, architectural press kits, research inquiries, corrections, or sponsorship partnerships, contact AMAAN ESTATE directly.',
    sections: [
      {
        heading: 'Direct Official Contact Desk',
        blocks: [
          {
            type: 'p',
            parts: [
              'Official public contact email: ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              '. Write to this address for editorial inquiries, housing research collaborations, advertising partnerships, privacy requests, and reader corrections.',
            ],
          },
          {
            type: 'p',
            parts: [
              'Before pitching an article or submitting factual evidence, please review our ',
              { link: { label: 'Editorial Policy', href: '/editorial-policy' } },
              ' and ',
              { link: { label: 'Corrections Policy', href: '/corrections-policy' } },
              '.',
            ],
          },
        ],
      },
    ],
  },
  '/editorial-policy': {
    path: '/editorial-policy',
    eyebrow: 'Governance',
    title: 'Editorial Policy & Standards',
    lastUpdated: 'Last updated: November 2026',
    sections: [
      {
        heading: '1. Editorial Independence',
        blocks: [
          {
            type: 'p',
            parts: [
              'AMAAN ESTATE maintains strict separation between editorial reporting and commercial partnerships. Coverage decisions in Investment, Architecture, Construction, Home & Living, and Global News are made solely by our editorial desk based on reader value, analytical rigor, and industry significance.',
            ],
          },
        ],
      },
      {
        heading: '2. Verification & Sourcing',
        blocks: [
          {
            type: 'p',
            parts: [
              'Market statistics, engineering specifications, and regulatory analyses are checked against primary filings, municipal codes, peer-reviewed research, or named institutional sources. Anonymous attribution is used only when verifiable information cannot otherwise be placed on the public record.',
            ],
          },
        ],
      },
      {
        heading: '3. Corrections & Updates',
        blocks: [
          {
            type: 'p',
            parts: [
              'When factual errors are identified, AMAAN ESTATE corrects the article promptly and transparently under our ',
              { link: { label: 'Corrections & Fact-Checking Policy', href: '/corrections-policy' } },
              '. Readers may submit correction requests at any time through our ',
              { link: { label: 'Contact page', href: '/contact' } },
              ' or via ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              '.',
            ],
          },
        ],
      },
      {
        heading: '4. Advertising & Sponsored Content',
        blocks: [
          {
            type: 'p',
            parts: [
              'Display advertisements (including programmatic advertising such as Google AdSense on eligible supported-language pages) are clearly labeled "Advertisement" and visually separated from editorial prose. Any future sponsored briefings are explicitly disclosed in accordance with our ',
              { link: { label: 'Advertising Disclosure', href: '/advertising-disclosure' } },
              '.',
            ],
          },
        ],
      },
      {
        heading: '5. No Personalized Financial Advice',
        blocks: [
          {
            type: 'p',
            parts: [
              'Content published on AMAAN ESTATE is provided for informational, research, and educational purposes only and does not constitute personalized investment, legal, architectural, or structural engineering advice.',
            ],
          },
        ],
      },
    ],
  },
  '/corrections-policy': {
    path: '/corrections-policy',
    eyebrow: 'Editorial Standards & Accountability',
    title: 'Corrections & Fact-Checking Policy',
    lastUpdated: 'Last updated: December 2026 · AmaanEstate (amaanestate.com)',
    sections: [
      {
        heading: '1. Commitment to Factual Accuracy',
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate is committed to rigorous accuracy, precision, and intellectual honesty across all published content—including global real estate news, housing market research, investment insights, architectural reporting, and construction analysis. Because investors, industry professionals, and homebuyers rely on reliable data, we treat verification as a core editorial obligation before publication and maintain transparent procedures for correcting errors afterward.',
            ],
          },
        ],
      },
      {
        heading: '2. Pre-Publication Fact-Checking Standards',
        blocks: [
          {
            type: 'p',
            parts: [
              'Prior to publication, contributors and editors review factual claims against verifiable documentation. Fact-checking encompasses names, corporate titles, dates, geographic locations, property specifications, statutory citations, engineering tolerances, currency figures, and quoted statements. When an analysis relies on projections, estimates, or assumptions, AmaanEstate endeavors to identify them explicitly as estimates or commentary rather than settled historical fact.',
            ],
          },
        ],
      },
      {
        heading: '3. Primary and Secondary Sources',
        blocks: [
          {
            type: 'p',
            parts: ['AmaanEstate prioritizes authoritative primary sources wherever accessible, including:'],
          },
          {
            type: 'ul',
            items: [
              [
                'Official government housing ministries, central bank releases, census bureaus, land registries, and municipal planning or building-code filings.',
              ],
              [
                'Publicly filed corporate financial disclosures, REIT reports, statutory legislation, and institutional research publications.',
              ],
              [
                'Peer-reviewed architectural, structural engineering, and urban-planning studies, alongside direct on-the-record interviews with named practitioners and analysts.',
              ],
            ],
          },
          {
            type: 'p',
            parts: [
              'Secondary reporting from established news organizations or industry associations may be referenced when primary filings are unavailable, and is attributed clearly to the originating source. Unverified rumors or anonymous assertions lacking corroboration are not published as established fact.',
            ],
          },
        ],
      },
      {
        heading: '4. Verification of Market Statistics & Financial Information',
        blocks: [
          {
            type: 'p',
            parts: [
              'Real estate markets frequently involve differing methodologies—such as median versus average pricing, nominal versus inflation-adjusted returns, gross versus net yields, and local currency versus US dollar conversions. Where financial or housing statistics are cited, AmaanEstate aims to specify the reporting period, geographic scope, currency unit, and issuing institution so figures can be evaluated in proper context without misleading comparisons.',
            ],
          },
        ],
      },
      {
        heading: '5. Significant Factual Corrections',
        blocks: [
          {
            type: 'p',
            parts: [
              "When a material factual error is confirmed—such as an incorrect statistic, misstated regulatory provision, misattributed quotation, wrong geographic or corporate name, or a flawed calculation that alters a reader's understanding—AmaanEstate updates the article promptly with verified facts and appends a formal correction notice explaining what was wrong and how it has been corrected.",
            ],
          },
        ],
      },
      {
        heading: '6. Clarifications & Editorial Updates',
        blocks: [
          {
            type: 'p',
            parts: [
              'Not every post-publication edit arises from an error. Where an article is factually accurate as written but benefits from clearer context, additional data released after publication, or updated regulatory developments, AmaanEstate may issue a ',
              { strong: 'Clarification' },
              ' or ',
              { strong: "Editor's Note / Update" },
              ' explaining the new context or subsequent developments while distinguishing them from corrections of past inaccuracies.',
            ],
          },
        ],
      },
      {
        heading: '7. Minor Corrections',
        blocks: [
          {
            type: 'p',
            parts: [
              'Typographical errors, punctuation, spelling mistakes, broken hyperlinks, and minor formatting adjustments that do not alter factual meaning, numerical accuracy, or editorial interpretation are corrected directly without adding a formal correction notice.',
            ],
          },
        ],
      },
      {
        heading: '8. Placement & Transparency of Correction Notices',
        blocks: [
          {
            type: 'p',
            parts: [
              'For significant factual corrections, a clear notice is placed prominently within the article (typically at the bottom of the piece or at the point of revision) identifying:',
            ],
          },
          {
            type: 'ul',
            items: [
              ['The date the correction was issued.'],
              ['What the original article inaccurately stated.'],
              ['The verified factual information now reflected in the text.'],
            ],
          },
          {
            type: 'p',
            parts: [
              'AmaanEstate does not silently rewrite substantive factual errors in order to conceal a mistake.',
            ],
          },
        ],
      },
      {
        heading: '9. How Readers Can Report Errors',
        blocks: [
          {
            type: 'p',
            parts: [
              'We welcome factual feedback from readers, economists, architects, engineers, property owners, and public institutions. To report a potential inaccuracy or broken source citation, please submit a request through the ',
              { link: { label: 'AmaanEstate Contact Page', href: '/contact' } },
              ' (selecting "Reader Correction" as the subject) or email ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' and include:',
            ],
          },
          {
            type: 'ul',
            items: [
              ['The full title and URL of the article or research report.'],
              ['The specific statement, figure, image caption, or statistic in question.'],
              [
                'Supporting primary documentation, official filings, or verifiable evidence substantiating the requested change.',
              ],
              ['Your name and contact details in case clarification is needed.'],
            ],
          },
        ],
      },
      {
        heading: '10. Editorial Review of Correction Requests',
        blocks: [
          {
            type: 'p',
            parts: [
              'Every correction request is reviewed by editorial staff against primary records and the supporting evidence provided. Submission of a complaint does not automatically guarantee an edit if existing published figures match authoritative sources or reflect documented commentary; however, where a genuine inaccuracy or material omission is confirmed, corrective updates are prioritized promptly.',
            ],
          },
        ],
      },
      {
        heading: '11. Real Estate Market Data & Ongoing Research Updates',
        blocks: [
          {
            type: 'p',
            parts: [
              'Housing indices, central bank rate decisions, construction cost benchmarks, and urban policy statistics are periodically revised by statistical agencies themselves (for example, preliminary quarterly GDP or housing-starts estimates revised in subsequent quarters). When an authoritative issuing body revises historical data, AmaanEstate may note the revision in updated coverage rather than treating accurate reporting of earlier official releases as an editorial error.',
            ],
          },
        ],
      },
      {
        heading: '12. Images, Charts, Captions & Supporting Materials',
        blocks: [
          {
            type: 'p',
            parts: [
              'Photographs, architectural visualizations, charts, and captions must accurately depict the building, location, data series, or engineering subject referenced. Misidentified locations, inaccurate chart axes, missing unit labels, or erroneous photo credits are treated as factual errors and corrected promptly with appropriate attribution or replacement visuals.',
            ],
          },
        ],
      },
      {
        heading: '13. Editorial Independence in Corrections',
        blocks: [
          {
            type: 'p',
            parts: [
              'Decisions to issue, decline, or phrase a correction are made strictly on journalistic merit and verifiable evidence. Commercial partners, advertisers, political actors, and external organizations may submit factual evidence like any reader, but cannot pressure AmaanEstate into altering accurate reporting or deleting inconvenient verified facts. For more on commercial separation, see our ',
              { link: { label: 'Advertising Disclosure', href: '/advertising-disclosure' } },
              '.',
            ],
          },
        ],
      },
      {
        heading: '14. Requests to Remove Published Content',
        blocks: [
          {
            type: 'p',
            parts: [
              'As a matter of journalistic integrity and historical accuracy, AmaanEstate generally does not unpublish or delete accurate editorial articles simply because a subject later wishes coverage were unavailable, unless removal is warranted due to legal obligations, verified copyright infringement, severe privacy harms, or demonstrably irreparable factual defects. Where inaccuracies exist in otherwise valid reporting, our standard remedy is transparent correction rather than silent deletion.',
            ],
          },
        ],
      },
      {
        heading: '15. Contact & Further Editorial Information',
        topBorder: true,
        blocks: [
          {
            type: 'p',
            parts: [
              'To submit a correction notice, flag inaccurate property data, or inquire about our verification standards, please email ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or contact our editorial desk via the ',
              { link: { label: 'AmaanEstate Contact Page', href: '/contact' } },
              '. You can also review our broader publishing principles in our ',
              { link: { label: 'Editorial Policy & Standards', href: '/editorial-policy' } },
              '.',
            ],
          },
        ],
      },
    ],
  },
  '/privacy-policy': {
    path: '/privacy-policy',
    eyebrow: 'Legal & Data Governance',
    title: 'Privacy Policy',
    lastUpdated: 'Last updated: December 2026 · AmaanEstate (amaanestate.com)',
    sections: [
      {
        heading: '1. Introduction & Scope',
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate ("AmaanEstate," "we," "our," or "us") operates ',
              { strong: 'www.amaanestate.com' },
              ' as a Global Real Estate Media, Research & Market Intelligence platform covering global real estate news, housing market research, real estate investment insights, residential and commercial markets, architecture, construction, and urban development.',
            ],
          },
          {
            type: 'p',
            parts: [
              'This Privacy Policy describes the types of information collected when you browse amaanestate.com or use its features, how that information is used and stored, when it may be disclosed to service providers or third parties, and the options available to you. Please review this document alongside our ',
              { link: { label: 'Terms of Use', href: '/terms' } },
              ' and ',
              { link: { label: 'Cookie Policy', href: '/cookie-policy' } },
              '.',
            ],
          },
        ],
      },
      {
        heading: '2. Information You Voluntarily Provide',
        blocks: [
          {
            type: 'p',
            parts: [
              'You can read articles and search market intelligence on AmaanEstate without registering an account. When you choose to interact with specific features, we collect only the information submitted through those forms:',
            ],
          },
          {
            type: 'ul',
            items: [
              [
                { strong: 'Account Registration & Profile Details: ' },
                'If you create a reader or staff account via our registration page, we collect your full name, email address, and password (processed through our authentication provider), along with optional profile details you choose to add on your ',
                { link: { label: 'Account page', href: '/account' } },
                ', such as a short biography or real estate areas of interest.',
              ],
              [
                { strong: 'Newsletter Subscriptions: ' },
                'When you subscribe via the site footer, editorial briefing forms, or the ',
                { link: { label: 'Newsletter Management page', href: '/newsletter' } },
                ', we collect your email address, your subscription status (subscribed or unsubscribed), and the page source from which you subscribed.',
              ],
              [
                { strong: 'Contact Form Submissions & Direct Email: ' },
                'When you send an editorial pitch, research question, correction report, partnership request, or privacy inquiry via our ',
                { link: { label: 'Contact Page', href: '/contact' } },
                ' or email ',
                { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
                ', we collect your name, email address, selected subject, and message content.',
              ],
            ],
          },
        ],
      },
      {
        heading: '3. Technical & Usage Information Collected Automatically',
        blocks: [
          {
            type: 'p',
            parts: [
              'When you visit amaanestate.com, certain technical data is processed automatically by web servers, content delivery infrastructure, and integrated third-party scripts:',
            ],
          },
          {
            type: 'ul',
            items: [
              [
                { strong: 'Server & Network Request Metadata: ' },
                'Standard HTTP request information—including IP address, browser type, device or operating system metadata, referring URL, requested path, and timestamps—may be logged transiently by hosting infrastructure and API endpoints to protect service availability and prevent automated abuse.',
              ],
              [
                { strong: 'Aggregated Article View Metrics: ' },
                'When an article is opened, AmaanEstate increments an aggregate view counter on that article. This counter records total article readership and does not store personal reading histories tied to individual visitor identities in our database.',
              ],
              [
                { strong: 'Cookies, Browser Storage & Tagging: ' },
                'Browser storage (',
                { code: 'localStorage' },
                ') is used for essential session persistence when signed in and for storing Google Privacy & messaging consent-state indicators (without storing personal profiles). Site pages also load Google Tag Manager to manage Google Analytics 4 and—where analytics consent is granted—Microsoft Clarity behavioral usability diagnostics, while eligible supported-language editorial pages load Google AdSense and its Privacy & messaging consent platform as detailed in our ',
                { link: { label: 'Cookie Policy', href: '/cookie-policy' } },
                '.',
              ],
            ],
          },
        ],
      },
      {
        heading: '4. How We Use Information',
        blocks: [
          {
            type: 'p',
            parts: ['AmaanEstate uses collected information strictly for operating and improving the platform:'],
          },
          {
            type: 'ul',
            items: [
              ['To deliver requested editorial briefings and manage newsletter opt-in/opt-out status.'],
              [
                'To authenticate registered users, maintain account sessions, and authorize editorial or administrative workflows.',
              ],
              [
                'To receive, log, and respond to reader inquiries, correction requests, and press communications.',
              ],
              ['To protect forms and API endpoints against abuse, spam, or excessive automated requests.'],
              ['To evaluate overall readership trends across categories, search queries, and published research topics.'],
              ['To support programmatic display advertising where active on eligible public pages.'],
            ],
          },
          {
            type: 'p',
            parts: ['AmaanEstate does not sell personal email lists or subscriber databases to third-party data brokers.'],
          },
        ],
      },
      {
        heading: '5. How Information May Be Shared',
        blocks: [
          {
            type: 'p',
            parts: ['Information submitted to AmaanEstate is accessed and processed only where necessary for platform operations:'],
          },
          {
            type: 'ul',
            items: [
              [
                { strong: 'Authorized Platform Personnel: ' },
                'Contact submissions and newsletter records are accessible only to authorized editors and administrators inside the AmaanEstate workspace for review and response.',
              ],
              [
                { strong: 'Infrastructure & Service Providers: ' },
                "Platform data is hosted and processed using cloud application hosting and Supabase (PostgreSQL database, authentication, and media storage) infrastructure, subject to those providers' operational terms.",
              ],
              [
                { strong: 'Advertising & Measurement Services: ' },
                'Third-party analytics, usability, and advertising services—including Google Tag Manager, Google Analytics 4, Microsoft Clarity (loaded only when analytics consent is granted), and, on eligible supported-language content pages, Google AdSense—operate between your browser and those providers in accordance with your consent preference and each provider’s privacy terms.',
              ],
              [
                { strong: 'Legal Obligations: ' },
                'We may disclose information if required to do so by applicable law, valid legal process, or to protect the security and integrity of the website and its users.',
              ],
            ],
          },
        ],
      },
      {
        heading: '6. Data Storage, Security & Retention',
        blocks: [
          {
            type: 'p',
            parts: [
              'User profiles, newsletter subscriptions, and contact messages are stored in PostgreSQL database infrastructure managed through Supabase, where Row Level Security (RLS) policies restrict administrative and personal submission tables to authenticated authorized staff roles and permitted user-owned actions. Account authentication is managed through Supabase Authentication.',
            ],
          },
          {
            type: 'p',
            parts: [
              'While we apply role-based access controls and standard web transport security (HTTPS in production), no internet transmission or electronic storage system can be guaranteed to be completely immune from unauthorized access or technical failure.',
            ],
          },
          {
            type: 'p',
            parts: [
              'We retain submitted contact messages and newsletter subscription records for as long as needed to handle inquiries, maintain unsubscribe suppression lists, support editorial administration, or comply with applicable legal obligations, unless a verified deletion request is processed.',
            ],
          },
        ],
      },
      {
        heading: '7. Newsletter Subscriptions & Account Preferences',
        blocks: [
          {
            type: 'p',
            parts: [
              'You may subscribe or unsubscribe from AmaanEstate editorial newsletters at any time using the ',
              { link: { label: 'Newsletter Management page', href: '/newsletter' } },
              '. Unsubscribing updates your subscription status in our database so your address is excluded from future editorial mailings.',
            ],
          },
          {
            type: 'p',
            parts: [
              'Registered users signed into an account can update their display name, biography, and password directly from the ',
              { link: { label: 'My Account page', href: '/account' } },
              '.',
            ],
          },
        ],
      },
      {
        heading: '8. User Rights, US State Privacy Rights & Global Privacy Control',
        blocks: [
          {
            type: 'p',
            parts: [
              'Depending on your country or US state of residence (including Alabama, California, Colorado, Connecticut, Delaware, Florida, Indiana, Iowa, Kentucky, Louisiana, Maryland, Minnesota, Montana, Nebraska, New Hampshire, New Jersey, Oklahoma, Oregon, Rhode Island, Tennessee, Texas, Utah, Vermont, Virginia, and other applicable jurisdictions), you may have legal rights regarding personal information—such as requesting access, correction, portability, or deletion of submitted records, opting out of newsletter communications, or opting out of the “sale” or “sharing” of personal information and targeted advertising.',
            ],
          },
          {
            type: 'p',
            parts: [
              { strong: 'Global Privacy Control (GPC) & US State Opt-Outs: ' },
              'AmaanEstate honors the browser-based Global Privacy Control (',
              { code: 'navigator.globalPrivacyControl' },
              ') signal client-side across both AdSense-eligible and non-AdSense pages by defaulting advertising storage signals (',
              { code: 'ad_storage' },
              ', ',
              { code: 'ad_user_data' },
              ', and ',
              { code: 'ad_personalization' },
              ') to denied with ',
              { code: 'ads_data_redaction' },
              ' enabled, and blocking Microsoft Clarity from loading unless an affirmative consent override applies. On eligible AdSense pages, Google AdSense also processes applicable GPC signals and—when enabled in our AdSense account—displays Google’s official US state regulations message and “Do Not Sell or Share My Personal Information” link using the IAB Global Privacy Platform (',
              { code: '__gpp' },
              '). We do not discriminate against visitors who exercise privacy rights.',
            ],
          },
          {
            type: 'p',
            parts: [
              'You can submit any request for data access, correction, export, or deletion by emailing ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or through our ',
              { link: { label: 'Contact Page', href: '/contact' } },
              '. We may ask you to confirm control of the email address associated with the record before fulfilling a privacy request.',
            ],
          },
        ],
      },
      {
        heading: '9. Third-Party Websites & External Links',
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate articles and research references frequently include links to external websites—such as institutional research bodies, municipal planning registries, and social media channels. Once you leave amaanestate.com, those external websites operate under their own privacy policies and practices, for which AmaanEstate is not responsible.',
            ],
          },
        ],
      },
      {
        heading: '10. International Visitors & Cross-Border Data Considerations',
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate serves an international audience across multiple regions. Cloud hosting, database, analytics, and advertising infrastructure used to operate the website may process or store data in jurisdictions outside your own country of residence, where data protection laws may differ from local rules. By using amaanestate.com and submitting information through our forms, you acknowledge that your information may be transferred to and processed on servers supporting our global platform.',
            ],
          },
        ],
      },
      {
        heading: "11. Children's Privacy",
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate is intended for general adult, professional, and investor audiences and is not directed at children under the age of 16 (or the applicable age of digital consent in your jurisdiction). We do not knowingly collect personal information from children. If you believe a child has submitted personal data through our forms, please notify us via ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or our ',
              { link: { label: 'Contact Page', href: '/contact' } },
              ' so we can review and remove the record.',
            ],
          },
        ],
      },
      {
        heading: '12. Changes to This Privacy Policy',
        blocks: [
          {
            type: 'p',
            parts: [
              'We may revise this Privacy Policy periodically to reflect updates to our website features, third-party integrations, or legal practices. Whenever changes are made, we update the "Last updated" date at the top of this page. Continued use of amaanestate.com after an update indicates acknowledgment of the revised policy.',
            ],
          },
        ],
      },
      {
        heading: '13. Contact Information',
        topBorder: true,
        blocks: [
          {
            type: 'p',
            parts: [
              'If you have questions about this Privacy Policy, wish to exercise a privacy request, or need assistance regarding submitted data, please email ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or reach our team through the ',
              { link: { label: 'AmaanEstate Contact Page', href: '/contact' } },
              '.',
            ],
          },
        ],
      },
    ],
  },
  '/cookie-policy': {
    path: '/cookie-policy',
    eyebrow: 'Privacy & Transparency',
    title: 'Cookie Policy & Tracking Technologies',
    lastUpdated: 'Last updated: December 2026 · AmaanEstate (amaanestate.com)',
    sections: [
      {
        heading: '1. What Cookies & Browser Storage Are',
        blocks: [
          {
            type: 'p',
            parts: [
              'Cookies are small text files placed on your computer, tablet, or mobile device by websites or third-party scripts when you browse online. Alongside HTTP cookies, modern web applications also use browser storage mechanisms such as ',
              { code: 'localStorage' },
              ' to keep you signed in, remember interface state, and maintain session security.',
            ],
          },
          {
            type: 'p',
            parts: [
              'This Cookie Policy explains accurately how cookies and similar browser technologies are currently used on AmaanEstate (',
              { strong: 'amaanestate.com' },
              ') and how you can manage or restrict them.',
            ],
          },
        ],
      },
      {
        heading: '2. Technologies Currently Used on AmaanEstate',
        blocks: [
          {
            type: 'p',
            parts: [
              'Based on our current technical implementation, AmaanEstate uses or integrates the following categories of storage and cookies:',
            ],
          },
          {
            type: 'subsection',
            heading: 'A. Essential Authentication & Core Functionality Storage',
            paragraphs: [
              [
                'When you sign in to a reader, editor, or administrator account, our authentication provider (Supabase Auth) stores session tokens and refresh credentials in browser storage (',
                { code: 'localStorage' },
                ') so that you remain signed in across page navigation and can access protected pages such as your ',
                { link: { label: 'My Account page', href: '/account' } },
                '. AmaanEstate’s own client application primarily relies on browser storage rather than setting custom first-party tracking cookies.',
              ],
            ],
          },
          {
            type: 'subsection',
            heading: 'B. Preference & Local Application State',
            paragraphs: [
              [
                'Local browser storage may hold temporary interface or navigation state inside your browser so site components function reliably. Search filters on our ',
                { link: { label: 'Search', href: '/search' } },
                ' and ',
                { link: { label: 'Global Markets', href: '/global-markets' } },
                ' pages are stored in URL query parameters rather than tracking cookies.',
              ],
            ],
          },
          {
            type: 'subsection',
            heading: 'C. Analytics, Tag Management & Usability Measurement (GTM, GA4 & Microsoft Clarity)',
            paragraphs: [
              [
                'AmaanEstate loads Google Tag Manager (',
                { code: 'GTM-TGGX2LR5' },
                ') to manage site measurement tags, including ',
                { strong: 'Google Analytics 4' },
                ' (traffic, category readership, and referral measurement) and ',
                { strong: 'Microsoft Clarity' },
                ' (aggregated interaction heatmaps, scroll depth, and session usability diagnostics used to spot broken layouts or reading friction).',
              ],
              [
                'Google Tag Manager loads with Google Consent Mode v2 signals initialized before tag execution. Under Consent Mode v2, when analytics storage is denied, Google Analytics 4 adjusts tag behavior to avoid setting optional analytics cookies, and AmaanEstate blocks Microsoft Clarity from loading whenever ',
                { code: 'analytics_storage' },
                ' is denied (including unconsented visitors and users who decline storage in the EEA, the UK, and Switzerland, as well as any browser where an existing prior denial is stored).',
              ],
            ],
          },
          {
            type: 'subsection',
            heading: 'D. Programmatic Advertising Cookies (Google AdSense)',
            paragraphs: [
              [
                'On eligible public content pages published in Google AdSense-supported languages, AmaanEstate loads Google AdSense scripts. Pages published in languages outside Google AdSense’s supported language set, as well as policy, contact, newsletter, advertising, market-directory, authentication, account, search, administrative, and error pages, are excluded from AdSense script execution. Where AdSense is active, Google and its partners process advertising signals in accordance with applicable regional consent requirements and your preferences. Our client code is integrated to interoperate with Google AdSense Privacy & messaging (',
                { code: 'googlefc' },
                ' / ',
                { code: '__tcfapi' },
                ') when enabled in our AdSense account for visitors in the EEA, the UK, and Switzerland.',
              ],
            ],
          },
        ],
      },
      {
        heading: '3. Cookie Duration & Session Lifecycle',
        blocks: [
          {
            type: 'p',
            parts: ['Cookies and browser storage entries vary in lifespan depending on their purpose:'],
          },
          {
            type: 'ul',
            items: [
              [
                { strong: 'Session & Consent State Storage: ' },
                'Temporary browser states clear when your session ends, while Google’s Privacy & messaging CMP stores regional consent records according to Google’s retention practices and a local flag (',
                { code: 'amaan_google_cmp_active_v1' },
                ') ensures reload requests fail closed in the EEA, the UK, and Switzerland until Google’s CMP delivers the current consent decision. Any previously stored legacy opt-out preference (',
                { code: 'amaan_cookie_consent_v1' },
                ') continues to be respected if present.',
              ],
              [
                { strong: 'Persistent Authentication Storage: ' },
                'Supabase Auth tokens persist across browser restarts until you explicitly sign out or clear browser site data.',
              ],
              [
                { strong: 'Third-Party Analytics, Usability & Ad Cookies: ' },
                'Where enabled by your consent preference, cookies and identifiers set by Google Analytics 4, Microsoft Clarity (such as ',
                { code: '_clck' },
                ' and ',
                { code: '_clsk' },
                '), or Google AdSense are governed by Google’s and Microsoft’s retention documentation.',
              ],
            ],
          },
        ],
      },
      {
        heading: '4. How You Can Manage or Disable Cookies',
        blocks: [
          {
            type: 'p',
            parts: [
              'You can inspect, block, or delete cookies and browser storage directly through your browser or via third-party advertising opt-out controls:',
            ],
          },
          {
            type: 'ul',
            items: [
              [
                { strong: 'Google Privacy & Messaging Consent Control: ' },
                'On eligible AdSense pages for visitors in the EEA, the UK, and Switzerland, consent collection and withdrawal are managed by Google AdSense Privacy & messaging (',
                { code: 'googlefc' },
                ' / ',
                { code: '__tcfapi' },
                '). Where active, selecting "Cookie Preferences" in the site footer re-opens Google’s official consent dialog so you can review, change, or withdraw your choices at any time. AmaanEstate does not display a duplicate custom cookie banner.',
              ],
              [
                { strong: 'Browser Privacy Controls: ' },
                'Modern browsers (such as Chrome, Safari, Firefox, and Edge) allow you to view stored site data, block third-party cookies, block all cookies, or clear cookies and ',
                { code: 'localStorage' },
                ' upon exit. Consult your browser’s privacy settings documentation for exact steps.',
              ],
              [
                { strong: 'Google Advertising Controls: ' },
                'To manage or opt out of personalized advertising served by Google, visit ',
                { link: { label: 'Google Ads Settings', href: 'https://www.google.com/settings/ads', external: true } },
                '.',
              ],
              [
                { strong: 'Microsoft Privacy Information: ' },
                'Learn how Microsoft Clarity processes telemetry and privacy signals in the ',
                { link: { label: 'Microsoft Privacy Statement', href: 'https://www.microsoft.com/privacy/privacystatement', external: true } },
                '.',
              ],
              [
                { strong: 'Industry Advertising Opt-Outs: ' },
                'Visitors in supported regions can also review cross-network ad choices via the ',
                {
                  link: {
                    label: 'Digital Advertising Alliance (YourAdChoices)',
                    href: 'https://www.aboutads.info/choices/',
                    external: true,
                  },
                },
                ' or ',
                {
                  link: {
                    label: 'Network Advertising Initiative opt-out tool',
                    href: 'https://optout.networkadvertising.org/',
                    external: true,
                  },
                },
                '.',
              ],
            ],
          },
        ],
      },
      {
        heading: '5. Effects of Disabling Cookies or Browser Storage',
        blocks: [
          {
            type: 'p',
            parts: [
              'Public reading of articles and browsing market intelligence reports do not require cookies. However, disabling essential browser storage (',
              { code: 'localStorage' },
              ') or blocking all site data will prevent account sign-in sessions from persisting and may limit access to the ',
              { link: { label: 'My Account', href: '/account' } },
              ' or administrative publishing tools. Declining optional or advertising cookies does not prevent public pages from loading.',
            ],
          },
        ],
      },
      {
        heading: '6. Regional Privacy & Consent Controls',
        blocks: [
          {
            type: 'p',
            parts: [
              { strong: 'EEA, UK & Switzerland: ' },
              'Visitors in the European Economic Area (EEA), the United Kingdom, and Switzerland have Consent Mode v2 signals (',
              { code: 'ad_storage' },
              ', ',
              { code: 'ad_user_data' },
              ', ',
              { code: 'ad_personalization' },
              ', and ',
              { code: 'analytics_storage' },
              ') defaulted to denied—and Microsoft Clarity blocked from loading—until explicit consent is granted through Google AdSense Privacy & messaging on eligible AdSense pages (synced to IAB TCF Purpose 1 device-storage consent).',
            ],
          },
          {
            type: 'p',
            parts: [
              { strong: 'Regulated US States & Global Privacy Control (GPC): ' },
              'When a browser transmits a Global Privacy Control signal (',
              { code: 'navigator.globalPrivacyControl' },
              '), AmaanEstate defaults ',
              { code: 'ad_storage' },
              ', ',
              { code: 'ad_user_data' },
              ', and ',
              { code: 'ad_personalization' },
              ' to denied with ',
              { code: 'ads_data_redaction' },
              ' enabled and blocks Microsoft Clarity across the site. On eligible AdSense pages, Google’s US state regulations message and IAB Global Privacy Platform (',
              { code: '__gpp' },
              ') opt-out link interoperate with our client-side Clarity guard when enabled in our AdSense account.',
            ],
          },
          {
            type: 'p',
            parts: [
              { strong: 'Non-AdSense Pages & Rest of World: ' },
              'Non-AdSense pages (including policy, contact, newsletter, advertising, market-directory, account, search, admin, and Somali-language pages) do not load AdSense or Google’s ad-tech CMP dialog and remain failed-closed in EEA/UK/CH and under GPC with Microsoft Clarity blocked. To review or change Google’s regional consent dialog, visit an eligible content page such as the ',
              { link: { label: 'AmaanEstate Homepage', href: '/' } },
              ' and use the footer “Cookie Preferences” control (EEA/UK/CH) or Google’s US privacy choices link (when active). Outside EEA/UK/CH and supported US states, visitors can manage tracking via browser privacy controls, Google Ads Settings, or the industry opt-out links above. Note that Google Tag Manager loads to apply Consent Mode signals across Google tags; when analytics or advertising storage is denied, Google Consent Mode v2 instructs Google tags not to use analytics/ad storage cookies rather than blocking every cookieless GTM network signal.',
            ],
          },
        ],
      },
      {
        heading: '7. Changes to This Cookie Policy',
        blocks: [
          {
            type: 'p',
            parts: [
              'We may update this Cookie Policy whenever our analytics, consent tools, or advertising integrations change. Any revisions will be posted here with an updated "Last updated" date.',
            ],
          },
        ],
      },
      {
        heading: '8. Contact Information',
        topBorder: true,
        blocks: [
          {
            type: 'p',
            parts: [
              'For additional details about how data is handled across the platform, please read our ',
              { link: { label: 'Privacy Policy', href: '/privacy-policy' } },
              ' or ',
              { link: { label: 'Advertising Disclosure', href: '/advertising-disclosure' } },
              ', email ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ', or contact us through the ',
              { link: { label: 'AmaanEstate Contact Page', href: '/contact' } },
              '.',
            ],
          },
        ],
      },
    ],
  },
  '/advertising-disclosure': {
    path: '/advertising-disclosure',
    eyebrow: 'Commercial Transparency',
    title: 'Advertising & Commercial Disclosure',
    lastUpdated: 'Last updated: December 2026 · AmaanEstate (amaanestate.com)',
    sections: [
      {
        heading: '1. Commitment to Editorial Independence',
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate operates as a Global Real Estate Media, Research & Market Intelligence platform serving investors, property professionals, architects, builders, homeowners, and researchers worldwide. Reader trust depends on clear boundaries between independent journalism and commercial placements.',
            ],
          },
          {
            type: 'p',
            parts: [
              'Editorial decisions regarding news coverage, housing market research, investment insights, architectural reporting, and urban development commentary are made independently by our editorial desk. Advertisers, commercial sponsors, and developers do not control, edit, or dictate our editorial conclusions.',
            ],
          },
        ],
      },
      {
        heading: '2. Clear Distinction Between Content & Commercial Categories',
        blocks: [
          {
            type: 'p',
            parts: [
              'To avoid ambiguity, AmaanEstate separates editorial journalism from commercial or promotional material across four distinct categories:',
            ],
          },
          {
            type: 'subsection',
            heading: '1. Independent Editorial Content',
            paragraphs: [
              [
                'Articles, market analyses, and briefings published across Investment, Architecture, Construction, Home & Living, and Global News represent independent reporting and research governed by our ',
                { link: { label: 'Editorial Policy', href: '/editorial-policy' } },
                ' and ',
                { link: { label: 'Corrections & Fact-Checking Policy', href: '/corrections-policy' } },
                '. No external company pays to influence or secure positive coverage in independent editorial articles.',
              ],
            ],
          },
          {
            type: 'subsection',
            heading: '2. Sponsored Content & Paid Partnerships',
            paragraphs: [
              [
                'If AmaanEstate publishes articles, market briefings, or partnership features produced in collaboration with or funded by a commercial sponsor—such as a real estate developer, brokerage, building-materials company, or financial institution—any such item is required under our policy to be explicitly labeled at the top of the page (for example, "Sponsored Briefing" or "Partner Content") so readers can distinguish it immediately from independent journalism.',
              ],
            ],
          },
          {
            type: 'subsection',
            heading: '3. Display & Programmatic Advertising Placements',
            paragraphs: [
              [
                'AmaanEstate uses Google AdSense programmatic advertising on eligible public pages whose primary editorial language is supported by Google publisher policies. Where display ad containers appear, they are rendered inside an explicit ',
                { strong: '"Advertisement"' },
                ' label and visually separated from article prose. Programmatic display advertisements are served automatically by the ad network and do not represent an endorsement by AmaanEstate of any advertised product, project, or service.',
              ],
            ],
          },
          {
            type: 'subsection',
            heading: '4. Affiliate & Referral Links',
            paragraphs: [
              [
                'AmaanEstate does ',
                { strong: 'not' },
                ' currently operate an affiliate marketing program or embed affiliate commission tags across editorial articles or research references. Should AmaanEstate introduce affiliate or paid referral relationships in the future, any qualifying links or pages will display a clear, prominent disclosure prior to the link explaining the referral arrangement.',
              ],
            ],
          },
        ],
      },
      {
        heading: '3. Separation Between Editorial & Commercial Interests',
        blocks: [
          {
            type: 'p',
            parts: [
              'Commercial inquiries—including programmatic display sponsorships or developer spotlights—are handled separately from editorial reporting. Entering into an advertising or partnership discussion with AmaanEstate does not grant any advertiser pre-publication approval rights over independent articles, alter research methodologies, or exempt any claim from factual verification.',
            ],
          },
        ],
      },
      {
        heading: '4. Third-Party Advertising & External Websites',
        blocks: [
          {
            type: 'p',
            parts: [
              'Clicking on a display advertisement or external partner link takes you outside amaanestate.com to third-party websites governed by their own terms, privacy policies, and commercial offers. AmaanEstate does not guarantee claims made by third-party advertisers and encourages visitors to conduct independent due diligence before engaging with any external vendor or real estate service provider. For details on how third-party ad cookies operate, please review our ',
              { link: { label: 'Cookie Policy', href: '/cookie-policy' } },
              '.',
            ],
          },
        ],
      },
      {
        heading: '5. How Readers Can Identify Promotional Material',
        blocks: [
          {
            type: 'ul',
            items: [
              [
                'Display ad units appear in separated containers marked ',
                { strong: '"Advertisement"' },
                '.',
              ],
              [
                'Any paid partner or sponsored editorial briefing will carry an explicit top-of-page disclosure such as ',
                { strong: '"Sponsored Briefing"' },
                ' or ',
                { strong: '"Partner Content"' },
                '.',
              ],
            ],
          },
        ],
      },
      {
        heading: '6. Contact Information',
        topBorder: true,
        blocks: [
          {
            type: 'p',
            parts: [
              'For questions regarding commercial partnerships, advertising labeling, or concerns about potential conflicts of interest, please email ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or reach our team through the ',
              { link: { label: 'AmaanEstate Contact Page', href: '/contact' } },
              '.',
            ],
          },
        ],
      },
    ],
  },
  '/terms': {
    path: '/terms',
    eyebrow: 'Legal & Platform Rules',
    title: 'Terms of Use',
    lastUpdated: 'Last updated: December 2026 · AmaanEstate (amaanestate.com)',
    sections: [
      {
        heading: '1. Acceptance of Terms',
        blocks: [
          {
            type: 'p',
            parts: [
              'Welcome to AmaanEstate (',
              { strong: 'www.amaanestate.com' },
              '), a Global Real Estate Media, Research & Market Intelligence platform providing real estate news, housing market research, real estate investment insights, residential and commercial property market commentary, and architecture and construction coverage.',
            ],
          },
          {
            type: 'p',
            parts: [
              'By accessing, browsing, registering an account, or otherwise using any part of amaanestate.com, you agree to be bound by these Terms of Use and our related policies, including our ',
              { link: { label: 'Privacy Policy', href: '/privacy-policy' } },
              ' and ',
              { link: { label: 'Cookie Policy', href: '/cookie-policy' } },
              '. If you do not agree to these Terms, please discontinue use of the website.',
            ],
          },
        ],
      },
      {
        heading: '2. Eligibility & Permitted Use',
        blocks: [
          {
            type: 'p',
            parts: [
              'You may use AmaanEstate only if you have the legal capacity to enter into binding terms under the laws applicable to you, and you agree to use the website strictly for lawful personal, research, or informational purposes. You may not use the platform in any manner that violates local, national, or international laws or regulations.',
            ],
          },
        ],
      },
      {
        heading: '3. Platform Role: Media & Research Information Only',
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate operates strictly as an independent real estate media publication and market research platform. ',
              {
                strong:
                  'AmaanEstate is not a licensed real estate broker, real estate agent, property manager, escrow service, payment processor, mortgage lender, fiduciary, financial adviser, legal counsel, or structural engineering inspector.',
              },
            ],
          },
          {
            type: 'p',
            parts: [
              'AmaanEstate does not represent buyers, sellers, landlords, or tenants in real estate transactions, does not negotiate contracts, does not hold client funds or deposits, and does not facilitate property purchases or lease executions.',
            ],
          },
        ],
      },
      {
        heading: '4. Editorial Content & Real Estate Research Disclaimers',
        blocks: [
          {
            type: 'p',
            parts: [
              'Articles, housing market reports, investment commentary, architectural case studies, and construction analyses published on AmaanEstate are provided strictly for general informational, journalistic, and educational purposes. Although our editorial desk follows rigorous sourcing practices outlined in our ',
              { link: { label: 'Editorial Policy', href: '/editorial-policy' } },
              ' and ',
              { link: { label: 'Corrections & Fact-Checking Policy', href: '/corrections-policy' } },
              ', real estate markets, interest rates, zoning regulations, and construction costs change rapidly.',
            ],
          },
          {
            type: 'p',
            parts: [
              'Nothing published on AmaanEstate constitutes personalized financial, investment, tax, legal, valuation, or engineering advice. Readers should perform independent due diligence and consult qualified licensed professionals before making property, capital, or development commitments.',
            ],
          },
        ],
      },
      {
        heading: '5. User Accounts & Account Responsibilities',
        blocks: [
          {
            type: 'p',
            parts: [
              'If you create an account on AmaanEstate, you are responsible for providing accurate registration details, safeguarding your password, and all activity occurring under your credentials. Account privileges are personal and may not be shared or transferred without authorization. Please notify us promptly via ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or our ',
              { link: { label: 'Contact Page', href: '/contact' } },
              ' if you suspect unauthorized access to your account.',
            ],
          },
        ],
      },
      {
        heading: '6. Intellectual Property & Copyright',
        blocks: [
          {
            type: 'p',
            parts: [
              'All original articles, research analyses, editorial prose, site branding, logos, layout design, and original media created or licensed by AmaanEstate are protected by copyright, trademark, and related intellectual property laws.',
            ],
          },
          {
            type: 'p',
            parts: [
              'You may read, share links to, and quote brief attributed excerpts of AmaanEstate articles with a clear canonical link back to the original page. Reproducing full articles, republishing research datasets commercially, or using AmaanEstate trademarks without prior written authorization is prohibited.',
            ],
          },
        ],
      },
      {
        heading: '7. User-Submitted Information & Inquiries',
        blocks: [
          {
            type: 'p',
            parts: [
              'When you submit contact messages, editorial tips, or correction evidence, you represent that the information you provide is accurate, lawful, and does not infringe the rights of any third party. You grant AmaanEstate a non-exclusive right to review, store, process, and act upon such submissions for editorial evaluation, correction verification, inquiry response, or platform administration.',
            ],
          },
        ],
      },
      {
        heading: '8. Prohibited Activities & Misuse',
        blocks: [
          {
            type: 'p',
            parts: ['You agree not to engage in any of the following while using amaanestate.com:'],
          },
          {
            type: 'ul',
            items: [
              [
                'Automated scraping, excessive harvesting beyond standard search engine indexing, harvesting email data, or bypassing API rate limits.',
              ],
              ['Submitting false, misleading, defamatory, fraudulent, or spam submissions through contact forms.'],
              [
                'Attempting unauthorized access to administrative panels, databases, user accounts, or server infrastructure.',
              ],
              [
                'Interfering with website performance, injecting malicious code, or misrepresenting your affiliation with AmaanEstate.',
              ],
            ],
          },
        ],
      },
      {
        heading: '9. External Links & Third-Party Services',
        blocks: [
          {
            type: 'p',
            parts: [
              'The platform includes links to third-party websites, institutional sources, and external services, as well as third-party tag and advertising services. AmaanEstate does not control or endorse the content, availability, or practices of external websites and assumes no responsibility for your interactions with them.',
            ],
          },
        ],
      },
      {
        heading: '10. Service Availability, Warranties & Limitation of Liability',
        blocks: [
          {
            type: 'p',
            parts: [
              'AmaanEstate provides the website and its content on an "as is" and "as available" basis. We may modify, suspend, update, or remove features or articles at any time without prior notice.',
            ],
          },
          {
            type: 'p',
            parts: [
              'To the fullest extent permitted by applicable law, AmaanEstate and its contributors, editors, and operators disclaim all implied warranties (including merchantability, fitness for a particular purpose, accuracy, or non-infringement) and shall not be liable for any indirect, incidental, consequential, special, or financial damages arising from your use of—or inability to use—the website or reliance on editorial or market data. Certain jurisdictions do not allow the exclusion of specific warranties or liabilities, so parts of this limitation may not apply to you to the extent prohibited by mandatory local law.',
            ],
          },
        ],
      },
      {
        heading: '11. Indemnification & Access Termination',
        blocks: [
          {
            type: 'p',
            parts: [
              'Where permitted by applicable law, you agree to indemnify and hold harmless AmaanEstate and its operators from claims, losses, or expenses arising out of your unlawful use of the platform, breach of these Terms of Use, or violation of any third-party rights.',
            ],
          },
          {
            type: 'p',
            parts: [
              'We reserve the right to restrict, suspend, or terminate access to accounts or platform features if we reasonably believe a user has violated these Terms or engaged in abusive or fraudulent activity.',
            ],
          },
        ],
      },
      {
        heading: '12. Governing Law & Changes to Terms',
        blocks: [
          {
            type: 'p',
            parts: [
              'These Terms of Use are governed by applicable law in a manner consistent with mandatory consumer protections in your jurisdiction of residence. Any disputes should first be raised with AmaanEstate for good-faith resolution via ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or our ',
              { link: { label: 'Contact Page', href: '/contact' } },
              '.',
            ],
          },
          {
            type: 'p',
            parts: [
              'We may update these Terms of Use periodically and will update the "Last updated" date above when changes take effect. Continued use of amaanestate.com constitutes acceptance of the updated Terms.',
            ],
          },
        ],
      },
      {
        heading: '13. Contact & Copyright Inquiries',
        topBorder: true,
        blocks: [
          {
            type: 'p',
            parts: [
              'Questions regarding these Terms of Use, content attribution, or copyright permissions can be sent to ',
              { link: { label: OFFICIAL_CONTACT_EMAIL, href: `mailto:${OFFICIAL_CONTACT_EMAIL}` } },
              ' or submitted via the ',
              { link: { label: 'AmaanEstate Contact Page', href: '/contact' } },
              '.',
            ],
          },
        ],
      },
    ],
  },
};

function escapeTrustHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlinePartsHtml(parts: TrustInlinePart[]): string {
  return parts
    .map((part) => {
      if (typeof part === 'string') return escapeTrustHtml(part);
      if ('strong' in part) return `<strong>${escapeTrustHtml(part.strong)}</strong>`;
      if ('code' in part) return `<code>${escapeTrustHtml(part.code)}</code>`;
      const rel = part.link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeTrustHtml(part.link.href)}"${rel}>${escapeTrustHtml(part.link.label)}</a>`;
    })
    .join('');
}

export function renderTrustSectionsHtml(sections: TrustSection[]): string {
  return sections
    .map((section) => {
      const blocksHtml = section.blocks
        .map((block) => {
          if (block.type === 'p') {
            return `<p>${renderInlinePartsHtml(block.parts)}</p>`;
          }
          if (block.type === 'ul') {
            return `<ul>${block.items.map((item) => `<li>${renderInlinePartsHtml(item)}</li>`).join('')}</ul>`;
          }
          return `<div><h3>${escapeTrustHtml(block.heading)}</h3>${block.paragraphs
            .map((p) => `<p>${renderInlinePartsHtml(p)}</p>`)
            .join('')}</div>`;
        })
        .join('');
      return `<section><h2>${escapeTrustHtml(section.heading)}</h2>${blocksHtml}</section>`;
    })
    .join('');
}

export function renderTrustPageSsrHtml(routePath: string): string | null {
  const doc = TRUST_DOCUMENTS[routePath];
  if (!doc) return null;
  return `<article>
    <header>
      <p>${escapeTrustHtml(doc.eyebrow)}</p>
      <h1>${escapeTrustHtml(doc.title)}</h1>
      ${doc.lastUpdated ? `<p>${escapeTrustHtml(doc.lastUpdated)}</p>` : ''}
      ${doc.subtitle ? `<p>${escapeTrustHtml(doc.subtitle)}</p>` : ''}
    </header>
    <div>
      ${renderTrustSectionsHtml(doc.sections)}
    </div>
  </article>`;
}
