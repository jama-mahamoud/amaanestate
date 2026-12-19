import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Check, Copy, Share2 } from 'lucide-react';
import { Article } from '../types';
import { getPublishedArticleBySlug, getRelatedArticles } from '../services/editorialService';
import { isEditorialDeskAuthor } from '../lib/authorAttribution';
import { resolveEditorialImage } from '../lib/editorialImages';
import { resolveImageAttribution } from '../lib/imageAttribution';
import { getCanonicalOrigin, useSEO } from '../hooks/useSEO';
import {
  countArticleBodyWords,
  detectContentLanguage,
  truncateAtWordBoundary,
} from '../lib/seoUtils';
import { resolveLegacyArticleRedirectSlug } from '../lib/legacyRedirects';
import ArticleCard, { formatPublicationDate } from '../components/editorial/ArticleCard';
import EditorialMarkdown from '../components/editorial/EditorialMarkdown';
import NewsletterBox from '../components/editorial/NewsletterBox';
import OptimizedImage from '../components/ui/OptimizedImage';
import NotFoundPage from './NotFoundPage';
import { toast } from 'sonner';

export default function ArticleDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [article, setArticle] = useState<Article | null>(null);
  const [related, setRelated] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!slug) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setArticle(null);
      setRelated([]);
      const data = await getPublishedArticleBySlug(slug);
      if (!active) return;

      if (!data) {
        const mappedSlug = resolveLegacyArticleRedirectSlug(slug);
        if (mappedSlug) {
          const replacement = await getPublishedArticleBySlug(mappedSlug);
          if (!active) return;
          if (replacement) {
            navigate(`/articles/${encodeURIComponent(replacement.slug)}`, { replace: true });
            return;
          }
        }
      }

      setArticle(data);
      if (data) {
        const rel = await getRelatedArticles(data, 3);
        if (active) setRelated(rel);
      } else {
        setRelated([]);
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [slug, navigate]);

  useEffect(() => {
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [alternateArticle, setAlternateArticle] = useState<Article | null>(null);

  useEffect(() => {
    let active = true;
    async function verifyAlternate() {
      if (article?.alternate_language && article?.alternate_article_slug) {
        const alt = await getPublishedArticleBySlug(article.alternate_article_slug);
        if (active) setAlternateArticle(alt);
      } else if (active) {
        setAlternateArticle(null);
      }
    }
    verifyAlternate();
    return () => {
      active = false;
    };
  }, [article?.alternate_language, article?.alternate_article_slug]);

  const selfArticleUrl = `${getCanonicalOrigin()}/articles/${encodeURIComponent(article?.slug || slug || '')}`;
  const articleUrl =
    article?.canonical_url && /^https?:\/\//i.test(article.canonical_url.trim())
      ? article.canonical_url.trim()
      : selfArticleUrl;

  const articleKeywords = useMemo(() => {
    if (!article) return undefined;
    if (article.keywords && article.keywords.length > 0) return article.keywords;
    if (article.tags && article.tags.length > 0) return article.tags.map((t) => t.name);
    return undefined;
  }, [article]);

  const articleLang = useMemo(() => {
    if (!article) return 'und';
    return detectContentLanguage({
      title: article.title,
      excerpt: article.excerpt,
      content: article.content,
      alternateLanguage: article.alternate_language,
    });
  }, [article]);

  const alternateLinks = useMemo(() => {
    if (!article || !alternateArticle || !article.alternate_language) return undefined;
    const altLang = article.alternate_language.trim().toLowerCase();
    const selfLang = articleLang !== altLang ? articleLang : altLang === 'en' ? 'so' : 'en';
    const altHref = `${getCanonicalOrigin()}/articles/${encodeURIComponent(alternateArticle.slug)}`;
    return [
      { hrefLang: selfLang, href: selfArticleUrl },
      { hrefLang: altLang, href: altHref },
      { hrefLang: 'x-default', href: selfLang === 'en' ? selfArticleUrl : altHref },
    ];
  }, [article, alternateArticle, selfArticleUrl, articleLang]);

  const structuredData = useMemo(() => {
    if (!article) return undefined;
    const rawImg = article.og_image || article.featured_image;
    const absoluteImg = rawImg
      ? /^https?:\/\//i.test(rawImg)
        ? rawImg
        : `${getCanonicalOrigin()}${rawImg.startsWith('/') ? '' : '/'}${rawImg}`
      : undefined;
    const wordCount = countArticleBodyWords(article.content);
    const schemaType =
      article.schema_type || (article.category?.slug === 'news' ? 'NewsArticle' : 'Article');
    const articleSchema: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': schemaType,
      headline: article.seo_title || article.title,
      description: truncateAtWordBoundary(article.seo_description || article.excerpt, 158),
      inLanguage: articleLang,
      datePublished: article.published_at || article.created_at,
      dateModified: article.updated_at || article.published_at || article.created_at,
      articleSection: article.category?.name || 'Editorial',
      wordCount,
      ...(absoluteImg ? { image: [absoluteImg] } : {}),
      ...(articleKeywords && articleKeywords.length > 0 ? { keywords: articleKeywords.join(', ') } : {}),
      author:
        article.author?.name && !isEditorialDeskAuthor(article.author)
          ? {
              '@type': 'Person',
              name: article.author.name,
            }
          : {
              '@type': 'Organization',
              '@id': 'https://www.amaanestate.com/#organization',
              name: article.author?.name || 'AmaanEstate',
              url: 'https://www.amaanestate.com/',
            },
      publisher: {
        '@type': 'Organization',
        '@id': 'https://www.amaanestate.com/#organization',
        name: 'AmaanEstate',
        alternateName: 'Amaan Estate',
        url: 'https://www.amaanestate.com/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://www.amaanestate.com/images/amaanestate-logo.png',
          width: 1672,
          height: 941,
        },
      },
      mainEntityOfPage: selfArticleUrl,
    };

    const breadcrumbSchema = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.amaanestate.com/' },
        ...(article.category
          ? [
              {
                '@type': 'ListItem',
                position: 2,
                name: article.category.name,
                item: `https://www.amaanestate.com/${article.category.slug}`,
              },
            ]
          : []),
        {
          '@type': 'ListItem',
          position: article.category ? 3 : 2,
          name: article.title,
          item: selfArticleUrl,
        },
      ],
    };

    return [articleSchema, breadcrumbSchema];
  }, [article, articleKeywords, selfArticleUrl, articleLang]);

  useSEO({
    title: article
      ? article.seo_title || article.title
      : loading
      ? 'Loading Article | AmaanEstate'
      : 'Article Not Found (404) | AmaanEstate',
    description: article
      ? article.seo_description || article.excerpt
      : 'Read international real estate news, housing research, and market analysis on AmaanEstate.',
    image: article?.og_image || article?.featured_image || undefined,
    imageAlt: article?.featured_image_alt || article?.title || undefined,
    url: article ? articleUrl : undefined,
    lang: article ? articleLang : 'und',
    noIndex: !loading && !article,
    robotsDirective: article
      ? article.robots_directive || 'index, follow'
      : !loading
      ? 'noindex, nofollow'
      : undefined,
    omitCanonical: !loading && !article,
    adSenseReady: !loading,
    type: article ? 'article' : 'website',
    keywords: articleKeywords,
    publishedTime: article?.published_at || article?.created_at || undefined,
    modifiedTime: article?.updated_at || article?.published_at || article?.created_at || undefined,
    alternateLinks,
    structuredData,
  });

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(articleUrl);
      setCopied(true);
      toast.success('Article link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy link.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-sm text-[#5C5A55]">
        Loading article...
      </div>
    );
  }

  if (!article) {
    return (
      <NotFoundPage
        title="Article Not Found (404) | AmaanEstate"
        heading="Article Not Available"
        message="The requested article could not be found, has not been published, or has been removed from the archive."
      />
    );
  }

  const featuredImageSrc = resolveEditorialImage(article.featured_image, 'hero-pavilion');
  const leadAttribution = resolveImageAttribution(article.featured_image || featuredImageSrc);
  const displayDate = formatPublicationDate(article.published_at || article.created_at);
  const isOrgAuthor = !article.author || isEditorialDeskAuthor(article.author);
  const hasHumanPortrait = !isOrgAuthor && Boolean(article.author?.avatar_url);
  const authorAvatar = hasHumanPortrait
    ? resolveEditorialImage(article.author?.avatar_url, 'author-portrait')
    : null;

  return (
    <div>
      {/* Thin Reading Progress Indicator */}
      <div className="fixed top-14 sm:top-[72px] left-0 right-0 h-0.5 bg-transparent z-30 pointer-events-none">
        <div
          className="h-full bg-[#1E3A5F] transition-transform duration-150 origin-left"
          style={{ transform: `scaleX(${scrollProgress / 100})` }}
        />
      </div>

      <article className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-7 sm:space-y-10">
        {/* Breadcrumb & Back */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <nav aria-label="Breadcrumb" className="text-xs text-[#5C5A55] flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <Link to="/" className="hover:text-[#141413]">Home</Link>
            <span aria-hidden="true">/</span>
            {article.category && (
              <>
                <Link to={`/${article.category.slug}`} className="hover:text-[#141413]">
                  {article.category.name}
                </Link>
                <span aria-hidden="true">/</span>
              </>
            )}
            <span className="text-[#141413] font-medium truncate max-w-[200px] sm:max-w-sm">
              {article.title}
            </span>
          </nav>

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-2 -mr-2 sm:mr-0 text-xs font-semibold text-[#5C5A55] hover:text-[#141413] cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
        </div>

        {/* Editorial Headline & Byline Header */}
        <header className="max-w-3xl mx-auto space-y-4 sm:space-y-5 text-left">
          <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-widest font-semibold text-[#5C5A55]">
            {article.category && (
              <Link to={`/${article.category.slug}`} className="text-[#8C4A27] hover:underline">
                {article.category.name}
              </Link>
            )}
            <span aria-hidden="true">·</span>
            <span>{displayDate}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.reading_time} min read</span>
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-serif font-semibold leading-[1.15] sm:leading-[1.12] text-[#141413] break-words [overflow-wrap:anywhere]">
            {article.title}
          </h1>

          <p className="text-base sm:text-lg text-[#4A4843] leading-relaxed font-normal">
            {article.excerpt}
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[#E5E0D8]">
            {article.author ? (
              <div className="flex items-center gap-3 min-w-0">
                {authorAvatar ? (
                  <OptimizedImage
                    src={authorAvatar}
                    alt={article.author.name}
                    widths={[96, 160]}
                    sizes="40px"
                    width={40}
                    height={40}
                    loading="lazy"
                    decoding="async"
                    pictureClassName="inline-block shrink-0"
                    className="w-10 h-10 rounded-full object-cover bg-[#EBE6DF] shrink-0"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-10 h-10 rounded-full bg-[#F4F1EC] border border-[#E5E0D8] flex items-center justify-center text-[#1E3A5F] shrink-0"
                  >
                    <Building2 size={18} strokeWidth={1.75} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#141413] truncate">
                    {article.author.name}
                  </div>
                  <div className="text-xs text-[#5C5A55] truncate">
                    {article.author.title}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 min-w-0">
                <div
                  aria-hidden="true"
                  className="w-10 h-10 rounded-full bg-[#F4F1EC] border border-[#E5E0D8] flex items-center justify-center text-[#1E3A5F] shrink-0"
                >
                  <Building2 size={18} strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#141413]">
                    AMAAN ESTATE Editorial Desk
                  </div>
                  <div className="text-xs text-[#5C5A55]">
                    Institutional Research &amp; Market Reporting
                  </div>
                </div>
              </div>
            )}

            {/* Social Sharing */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="text-[#5C5A55] inline-flex items-center gap-1 mr-1">
                <Share2 size={13} /> Share:
              </span>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(article.title)}&url=${encodeURIComponent(articleUrl)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center min-h-[40px] px-3 py-1.5 bg-white border border-[#E5E0D8] hover:border-[#1E3A5F] rounded text-[#141413]"
              >
                X
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(articleUrl)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center min-h-[40px] px-3 py-1.5 bg-white border border-[#E5E0D8] hover:border-[#1E3A5F] rounded text-[#141413]"
              >
                LinkedIn
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center min-h-[40px] px-3 py-1.5 bg-white border border-[#E5E0D8] hover:border-[#1E3A5F] rounded text-[#141413] gap-1.5 cursor-pointer"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Featured Lead Photograph */}
        <figure className="space-y-2">
          <div className="aspect-[16/9] w-full overflow-hidden rounded bg-[#EBE6DF]">
            <OptimizedImage
              src={featuredImageSrc}
              alt={article.featured_image_alt || article.title}
              widths={[480, 640, 960]}
              sizes="(max-width: 767px) calc(100vw - 2rem), 960px"
              width={960}
              height={540}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
          <figcaption className="text-xs font-serif italic text-[#5C5A55] max-w-3xl mx-auto">
            {leadAttribution ? (
              <span>
                {article.featured_image_caption || leadAttribution.subject}
                {' · Photo by '}
                <a
                  href={leadAttribution.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[#141413] not-italic"
                >
                  {leadAttribution.creator}
                </a>
                {' via Wikimedia Commons ('}
                <a
                  href={leadAttribution.licenseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[#141413] not-italic"
                >
                  {leadAttribution.license}
                </a>
                {')'}
                {leadAttribution.modificationNotice && (
                  <span className="not-italic">
                    {' · '}
                    {leadAttribution.modificationNotice}
                  </span>
                )}
              </span>
            ) : (
              article.featured_image_caption || `AMAAN ESTATE Editorial Photography · ${article.category?.name || 'Global Coverage'}`
            )}
          </figcaption>
        </figure>

        {/* Main Reading Column */}
        <div className="max-w-2xl mx-auto space-y-8">
          <EditorialMarkdown content={article.content} />

          {/* Image Gallery if present */}
          {article.gallery_images && article.gallery_images.length > 0 && (
            <section aria-label="Article gallery" className="pt-4 space-y-3 border-t border-[#E5E0D8]">
              <h2 className="text-sm font-sans uppercase tracking-widest font-semibold text-[#5C5A55]">
                Visual Plates
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {article.gallery_images.map((img, i) => {
                  const plateAttr = resolveImageAttribution(img);
                  return (
                    <figure key={i} className="space-y-1.5">
                      <div className="aspect-[16/9] overflow-hidden rounded bg-[#EBE6DF]">
                        <OptimizedImage
                          src={resolveEditorialImage(img)}
                          alt={plateAttr?.altText || `${article.title} plate ${i + 1}`}
                          widths={[320, 480, 640]}
                          sizes="(max-width: 639px) calc(100vw - 2rem), 380px"
                          width={960}
                          height={540}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      {plateAttr && (
                        <figcaption className="text-[11px] text-[#5C5A55] leading-snug">
                          {plateAttr.subject} · Photo:{' '}
                          <a
                            href={plateAttr.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-[#141413]"
                          >
                            {plateAttr.creator}
                          </a>{' '}
                          via {plateAttr.sourcePlatform} (
                          <a
                            href={plateAttr.licenseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-[#141413]"
                          >
                            {plateAttr.license}
                          </a>
                          )
                          {plateAttr.modificationNotice && (
                            <span> · {plateAttr.modificationNotice}</span>
                          )}
                        </figcaption>
                      )}
                    </figure>
                  );
                })}
              </div>
            </section>
          )}

          {/* Topic Tags (unboxed typographic links) */}
          {article.tags && article.tags.length > 0 && (
            <div className="pt-4 border-t border-[#E5E0D8] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#5C5A55]">
              <span className="uppercase tracking-widest font-semibold text-[#141413]">Topics:</span>
              {article.tags.map((tag) => (
                <Link
                  key={tag.id}
                  to={`/search?tag=${tag.slug}`}
                  className="hover:text-[#1E3A5F] underline"
                >
                  {tag.name}
                </Link>
              ))}
            </div>
          )}


          {/* Author / Editorial Desk Attribution Card */}
          {article.author &&
            (!isEditorialDeskAuthor(article.author) || Boolean(article.author.bio?.trim())) && (
            <section
              aria-label={isOrgAuthor ? 'About the Editorial Desk' : 'About the author'}
              className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-6 flex flex-col sm:flex-row gap-4 sm:gap-5 items-start"
            >
              {authorAvatar ? (
                <OptimizedImage
                  src={authorAvatar}
                  alt={article.author.name}
                  widths={[96, 160]}
                  sizes="64px"
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  pictureClassName="inline-block shrink-0"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover bg-[#EBE6DF] shrink-0"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#F4F1EC] border border-[#E5E0D8] flex items-center justify-center text-[#1E3A5F] shrink-0"
                >
                  <Building2 size={24} strokeWidth={1.65} />
                </div>
              )}
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">
                  {isOrgAuthor ? 'Editorial Attribution' : 'About the Author'}
                </p>
                <h2 className="text-lg font-serif font-semibold text-[#141413]">
                  {article.author.name}
                </h2>
                <p className="text-xs font-medium text-[#5C5A55]">{article.author.title}</p>
                <p className="text-sm text-[#4A4843] leading-relaxed pt-1">
                  {article.author.bio}
                </p>
              </div>
            </section>
          )}
        </div>

        {/* Recommended / Related Reading */}
        {related.length > 0 && (
          <section aria-labelledby="related-heading" className="pt-8 sm:pt-10 border-t border-[#E5E0D8] space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h2 id="related-heading" className="text-xl sm:text-2xl font-serif font-semibold text-[#141413]">
                Recommended Reading
              </h2>
              {article.category && (
                <Link
                  to={`/${article.category.slug}`}
                  className="inline-flex items-center min-h-[36px] text-xs font-semibold text-[#1E3A5F] hover:underline"
                >
                  More in {article.category.name} &rarr;
                </Link>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-8">
              {related.map((item) => (
                <ArticleCard key={item.id} article={item} />
              ))}
            </div>
          </section>
        )}

      </article>
    </div>
  );
}
