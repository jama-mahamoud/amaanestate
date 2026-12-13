import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Facebook,
  Image as ImageIcon,
  Link2,
  Linkedin,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  MediaItem,
  SocialPlatform,
  SocialPostRecord,
  SocialSourceItem,
  SocialSourceType,
} from '../../../types';
import {
  buildManualShareUrl,
  createBlankVariantsFromSource,
  FACEBOOK_DESTINATION_URL,
  formatSocialVariantForClipboard,
  GeneratedSocialVariantDraft,
  generateSocialDraftWithGemini,
  LINKEDIN_DESTINATION_URL,
  markVariantManualShared,
  saveSocialPost,
} from '../../../services/socialStudioService';
import MediaPickerModal from '../MediaPickerModal';
import { resolveEditorialImage } from '../../../lib/editorialImages';
import { toast } from 'sonner';

interface SocialContentCreatorWorkspaceProps {
  sources: SocialSourceItem[];
  media: MediaItem[];
  geminiConfigured: boolean;
  editingPost: SocialPostRecord | null;
  onMediaAdded: (item: MediaItem) => void;
  onPostSaved: (post: SocialPostRecord, openQueue?: boolean) => void;
  onClearEditing: () => void;
}

const PLATFORM_TABS: Array<{
  id: 'facebook' | 'linkedin';
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'facebook', label: 'Facebook', icon: <Facebook size={14} className="text-[#1877F2]" /> },
  { id: 'linkedin', label: 'LinkedIn', icon: <Linkedin size={14} className="text-[#0A66C2]" /> },
];

export default function SocialContentCreatorWorkspace({
  sources,
  media,
  geminiConfigured,
  editingPost,
  onMediaAdded,
  onPostSaved,
  onClearEditing,
}: SocialContentCreatorWorkspaceProps) {
  const [sourceFilterType, setSourceFilterType] = useState<'all' | SocialSourceType>('all');
  const [sourceSearch, setSourceSearch] = useState('');
  const [selectedSourceKey, setSelectedSourceKey] = useState<string>(() =>
    editingPost ? `${editingPost.source_type}:${editingPost.source_id}` : ''
  );

  const [activePlatform, setActivePlatform] = useState<'facebook' | 'linkedin'>('facebook');
  const [variants, setVariants] = useState<GeneratedSocialVariantDraft[]>(() => {
    if (editingPost?.variants?.length) {
      const fbAndLi = editingPost.variants.filter(
        (v) => v.platform === 'facebook' || v.platform === 'linkedin'
      );
      const list = fbAndLi.length > 0 ? fbAndLi : editingPost.variants;
      return list.map((v) => ({
        platform: v.platform,
        enabled: v.enabled,
        headline: v.headline,
        body: v.body,
        shortDescription: v.short_description,
        verifiedFacts: v.verified_facts || [],
        hashtags: v.hashtags || [],
        cta: v.cta,
        suggestedImageDescription: v.suggestedImageDescription,
        canonicalUrl: editingPost.source_url,
        targetUrl: v.target_url,
        imageUrl: v.image_url,
        imageAlt: v.image_alt || '',
      }));
    }
    return [];
  });

  const [chosenImageUrl, setChosenImageUrl] = useState<string | null>(
    editingPost?.image_url || null
  );
  const [chosenImageAlt, setChosenImageAlt] = useState<string>(editingPost?.image_alt || '');
  const [utmCampaign, setUtmCampaign] = useState<string>(editingPost?.utm_campaign || '');
  const [utmContent, setUtmContent] = useState<string>(editingPost?.utm_content || '');
  const [newFindingInput, setNewFindingInput] = useState('');
  const [workflowStatus, setWorkflowStatus] = useState<SocialPostRecord['status']>(
    editingPost?.status &&
      ['draft', 'ready_for_review', 'approved'].includes(editingPost.status)
      ? editingPost.status
      : 'draft'
  );

  const [pickerOpen, setPickerOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedState, setCopiedState] = useState<'post' | 'link' | null>(null);
  const [manualUrlInput, setManualUrlInput] = useState('');
  const [manualSharedDate, setManualSharedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [recordingManualShare, setRecordingManualShare] = useState(false);

  const selectedSource = useMemo(
    () =>
      sources.find((s) => `${s.sourceType}:${s.id}` === selectedSourceKey) || null,
    [sources, selectedSourceKey]
  );

  const filteredSources = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    return sources.filter((s) => {
      if (sourceFilterType !== 'all' && s.sourceType !== sourceFilterType) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.categoryOrRegion.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q)
      );
    });
  }, [sources, sourceFilterType, sourceSearch]);

  const handleSelectSource = (src: SocialSourceItem) => {
    const key = `${src.sourceType}:${src.id}`;
    setSelectedSourceKey(key);
    onClearEditing();
    const blank = createBlankVariantsFromSource(src);
    setVariants(blank);
    setChosenImageUrl(src.imageUrl);
    setChosenImageAlt(src.imageAlt);
    setUtmCampaign(src.slug.slice(0, 48));
    setUtmContent(`${src.sourceType}_${src.slug.slice(0, 36)}`);
    setWorkflowStatus('draft');
  };

  const handleGenerateWithGemini = async () => {
    if (!selectedSource) {
      toast.error('Select an Article, Country Market Report, or Two-City Comparison first.');
      return;
    }
    setGenerating(true);
    try {
      const res = await generateSocialDraftWithGemini({
        sourceType: selectedSource.sourceType,
        sourceId: selectedSource.id,
        platforms: ['facebook', 'linkedin'],
        sourceSnapshot: selectedSource,
      });

      setVariants((prev) =>
        res.variants.map((gen) => {
          const existing = prev.find((p) => p.platform === gen.platform);
          return {
            ...gen,
            enabled: existing ? existing.enabled : true,
            canonicalUrl: selectedSource.canonicalUrl,
            imageUrl: chosenImageUrl ?? gen.imageUrl,
            imageAlt: chosenImageAlt || gen.imageAlt,
          };
        })
      );
      setUtmCampaign(res.campaign.utm_campaign);
      setUtmContent(res.campaign.utm_content);
      toast.success('Facebook & LinkedIn drafts generated from verified CMS data.');
    } catch (err: any) {
      toast.error(err?.message || 'Gemini drafting is unavailable right now. You can edit all fields manually.');
    } finally {
      setGenerating(false);
    }
  };

  const activeVariant =
    variants.find((v) => v.platform === activePlatform) || variants[0] || null;

  const updateActiveVariant = (patch: Partial<GeneratedSocialVariantDraft>) => {
    setVariants((prev) =>
      prev.map((v) => (v.platform === activePlatform ? { ...v, ...patch } : v))
    );
  };

  const handleApplyImageChoice = (url: string | null, alt: string) => {
    setChosenImageUrl(url);
    setChosenImageAlt(alt);
    setVariants((prev) =>
      prev.map((v) => ({
        ...v,
        imageUrl: url,
        imageAlt: alt,
      }))
    );
  };

  const handleCopyPost = async () => {
    if (!activeVariant) return;
    const text = formatSocialVariantForClipboard(activeVariant);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState('post');
      toast.success(`Copied ${activePlatform} post, key findings, hashtags, and UTM link.`);
      setTimeout(() => setCopiedState(null), 1800);
    } catch {
      toast.error('Clipboard permission unavailable in browser.');
    }
  };

  const handleCopyLink = async () => {
    if (!activeVariant) return;
    try {
      await navigator.clipboard.writeText(activeVariant.targetUrl);
      setCopiedState('link');
      toast.success(`Copied ${activePlatform} UTM tracking link.`);
      setTimeout(() => setCopiedState(null), 1800);
    } catch {
      toast.error('Clipboard permission unavailable in browser.');
    }
  };

  const handleSaveCampaign = async (
    nextStatus: SocialPostRecord['status'] = workflowStatus,
    openQueue = false
  ) => {
    if (!selectedSource && !editingPost) {
      toast.error('Select a source article, market report, or comparison first.');
      return;
    }
    if (variants.length === 0) {
      toast.error('No platform drafts to save.');
      return;
    }
    const sourceObj = selectedSource || {
      sourceType: editingPost!.source_type,
      id: editingPost!.source_id,
      slug: editingPost!.source_slug,
      title: editingPost!.source_title,
      canonicalUrl: editingPost!.source_url,
      updatedAt: editingPost!.source_updated_at,
      contentHash: editingPost!.source_content_hash,
    };

    setSaving(true);
    try {
      const res = await saveSocialPost({
        id: editingPost?.id,
        sourceType: sourceObj.sourceType,
        sourceId: sourceObj.id,
        sourceSlug: sourceObj.slug,
        sourceTitle: sourceObj.title,
        sourceUrl: sourceObj.canonicalUrl,
        sourceUpdatedAt: sourceObj.updatedAt,
        sourceContentHash: sourceObj.contentHash,
        utmSource: 'social',
        utmMedium: 'social',
        utmCampaign: utmCampaign || sourceObj.slug,
        utmContent: utmContent || `${sourceObj.sourceType}_${sourceObj.slug}`,
        imageUrl: chosenImageUrl,
        imageAlt: chosenImageAlt,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        approved: nextStatus === 'approved',
        status: nextStatus,
        variants: variants.map((v) => ({
          platform: v.platform,
          enabled: v.enabled,
          headline: v.headline,
          body: v.body,
          shortDescription: v.shortDescription,
          verifiedFacts: v.verifiedFacts,
          hashtags: v.hashtags,
          cta: v.cta,
          targetUrl: v.targetUrl,
          imageUrl: chosenImageUrl ?? v.imageUrl,
          imageAlt: chosenImageAlt || v.imageAlt,
        })),
      });
      toast.success(
        openQueue
          ? 'Saved and opened Publishing Manager.'
          : `Saved post (${nextStatus.replace(/_/g, ' ')}).`
      );
      onPostSaved(res.post, openQueue);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save social post.');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkSharedFromCreator = async (
    variantStatus: 'shared_manually' | 'published_manually'
  ) => {
    if (!editingPost) {
      toast.info('Save your draft first, then record your manual share.');
      return;
    }
    setRecordingManualShare(true);
    try {
      const res = await markVariantManualShared(editingPost.id, {
        platform: activePlatform,
        externalPostUrl: manualUrlInput.trim() || undefined,
        sharedDate: manualSharedDate || undefined,
        variantStatus,
      });
      toast.success(
        `Marked ${activePlatform} as ${variantStatus === 'published_manually' ? 'published manually' : 'shared manually'}.`
      );
      setManualUrlInput('');
      onPostSaved(res.post, false);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to record manual share.');
    } finally {
      setRecordingManualShare(false);
    }
  };

  const canonicalUrl =
    selectedSource?.canonicalUrl || editingPost?.source_url || activeVariant?.canonicalUrl || '';

  return (
    <div className="space-y-5">
      {editingPost?.sourceUpdatedAfterDraft && (
        <div className="bg-[#FEF3C7] border border-[#FCD34D] rounded-md p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
          <div className="flex items-start gap-2.5 max-w-2xl">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <div>
              <strong>Source Updated in CMS:</strong> The underlying article or market report changed after this draft was saved. Click Refresh Suggestions if you want updated Gemini text.
            </div>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateWithGemini}
            className="px-3 py-1.5 bg-[#92400E] text-white rounded text-xs font-semibold cursor-pointer"
          >
            Refresh Suggestions
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Step 1 Source Selection + Step 4 Image Selection */}
        <div className="xl:col-span-4 space-y-5">
          <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-3">
            <div>
              <h2 className="text-sm font-serif font-semibold text-[#10243A]">
                1. Choose CMS Content
              </h2>
              <p className="text-[11px] text-[#5C5A55]">
                Select any Article, Country Market Report, or Two-City Comparison (published or draft).
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'article', label: 'Articles' },
                  { id: 'market_report', label: 'Countries' },
                  { id: 'comparison', label: 'Comparisons' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSourceFilterType(f.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    sourceFilterType === f.id
                      ? 'bg-[#10243A] text-white'
                      : 'bg-[#FAF8F5] border border-[#E5E0D8] text-[#4A4843]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7A7770]" />
              <input
                type="search"
                value={sourceSearch}
                onChange={(e) => setSourceSearch(e.target.value)}
                placeholder="Search title, city, or country..."
                className="w-full h-9 pl-9 pr-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
              />
            </div>

            <div className="max-h-[320px] overflow-y-auto divide-y divide-[#F0ECE4] border border-[#E5E0D8] rounded">
              {filteredSources.length === 0 ? (
                <div className="p-4 text-xs text-[#7A7770] text-center">No matching CMS records.</div>
              ) : (
                filteredSources.map((src) => {
                  const key = `${src.sourceType}:${src.id}`;
                  const active = selectedSourceKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectSource(src)}
                      className={`w-full text-left p-2.5 transition-colors cursor-pointer ${
                        active ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#244C70]' : 'hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider font-semibold">
                        <span className="text-[#8C4A27] truncate">
                          {src.sourceType.replace('_', ' ')} · {src.categoryOrRegion}
                        </span>
                        <span
                          className={
                            src.status === 'published' ? 'text-[#14532D]' : 'text-[#92400E]'
                          }
                        >
                          {src.status}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#141413] mt-0.5 line-clamp-2">
                        {src.title}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Step 4: Manual Image Selection */}
          {(selectedSource || editingPost) && (
            <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-3">
              <div>
                <h3 className="text-sm font-serif font-semibold text-[#10243A] inline-flex items-center gap-1.5">
                  <ImageIcon size={15} className="text-[#244C70]" />
                  4. Post Visual (Manual Choice)
                </h3>
                <p className="text-[11px] text-[#5C5A55] mt-0.5">
                  Pick from Media Library, upload manually, use the source cover image, or omit an image.
                </p>
              </div>

              {chosenImageUrl ? (
                <div className="border border-[#E5E0D8] rounded overflow-hidden bg-[#FAF8F5]">
                  <div className="aspect-[1200/630] bg-[#EBE6DF]">
                    <img
                      src={resolveEditorialImage(chosenImageUrl)}
                      alt={chosenImageAlt || 'Selected social post visual'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              ) : (
                <div className="py-6 px-3 text-center border border-dashed border-[#D6CEBE] rounded bg-[#FAF8F5] text-xs text-[#7A7770]">
                  No custom image selected (platforms will use article link preview or text-only).
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5C5A55] block">
                  Image Alt Text
                </label>
                <input
                  type="text"
                  value={chosenImageAlt}
                  onChange={(e) => {
                    const val = e.target.value;
                    setChosenImageAlt(val);
                    setVariants((prev) => prev.map((v) => ({ ...v, imageAlt: val })));
                  }}
                  placeholder="Describe the visual accurately..."
                  className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="min-h-[34px] px-3 py-1.5 bg-[#10243A] hover:bg-[#244C70] text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Choose / Upload Image
                </button>
                {selectedSource?.imageUrl && chosenImageUrl !== selectedSource.imageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyImageChoice(selectedSource.imageUrl, selectedSource.imageAlt)
                    }
                    className="min-h-[34px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-xs font-semibold cursor-pointer"
                  >
                    Use Source Image
                  </button>
                )}
                {chosenImageUrl && (
                  <button
                    type="button"
                    onClick={() => handleApplyImageChoice(null, '')}
                    className="min-h-[34px] px-3 py-1.5 bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={12} /> Remove
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Step 2 Gemini Draft -> Step 3 Edit Every Field -> Preview -> Copy & Manual Share */}
        <div className="xl:col-span-8 space-y-5">
          {!selectedSource && !editingPost ? (
            <div className="bg-white border border-[#E5E0D8] rounded-md p-10 text-center space-y-3">
              <Sparkles size={26} className="mx-auto text-[#C9A45C]" />
              <h3 className="text-base font-serif font-semibold text-[#10243A]">
                Select an Article, Country Report, or Comparison
              </h3>
              <p className="text-xs text-[#5C5A55] max-w-md mx-auto">
                Choose any record on the left to load its real metrics and canonical URL, generate tailored Facebook and LinkedIn drafts with Gemini, customize every field, and share manually.
              </p>
            </div>
          ) : (
            <>
              {/* Step 2: Verified Source + Gemini Trigger */}
              <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 max-w-2xl">
                    <div className="text-[11px] uppercase tracking-wider font-semibold text-[#8C4A27]">
                      2. Source Summary · {selectedSource?.categoryOrRegion || editingPost?.source_type}
                    </div>
                    <h3 className="text-base font-serif font-semibold text-[#10243A]">
                      {selectedSource?.title || editingPost?.source_title}
                    </h3>
                    {canonicalUrl && (
                      <a
                        href={canonicalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-mono text-[#244C70] hover:underline inline-flex items-center gap-1 break-all"
                      >
                        {canonicalUrl}
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={generating || !geminiConfigured}
                    onClick={handleGenerateWithGemini}
                    className="min-h-[38px] px-4 py-2 bg-[#C9A45C] hover:bg-[#B89249] disabled:opacity-50 text-[#10243A] rounded text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {generating ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    {generating
                      ? 'Drafting Facebook & LinkedIn...'
                      : 'Generate Facebook & LinkedIn Drafts'}
                  </button>
                </div>

                {!geminiConfigured && (
                  <div className="p-2.5 rounded bg-[#FAF8F5] border border-[#E5E0D8] text-[11px] text-[#5C5A55]">
                    <strong>Gemini AI drafting is unavailable:</strong> Server{' '}
                    <code className="font-mono">GEMINI_API_KEY</code> is not configured. Manual editing, Media Library image selection, UTM link building, and manual sharing work normally below.
                  </div>
                )}

                {selectedSource && selectedSource.verifiedMetrics.length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 border-t border-[#F0ECE4] text-[11px] font-mono text-[#10243A]">
                    {selectedSource.verifiedMetrics.map((m, idx) => (
                      <span key={idx}>{m}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 3: Facebook & LinkedIn Editor + Live Preview */}
              <div className="bg-white border border-[#E5E0D8] rounded-md overflow-hidden">
                <div className="bg-[#FAF8F5] border-b border-[#E5E0D8] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {PLATFORM_TABS.map((tab) => {
                      const variant = variants.find((v) => v.platform === tab.id);
                      const isActive = activePlatform === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActivePlatform(tab.id)}
                          className={`min-h-[34px] px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            isActive
                              ? 'bg-[#10243A] text-white'
                              : 'bg-white border border-[#E5E0D8] text-[#141413]'
                          }`}
                        >
                          {tab.icon}
                          <span>{tab.label}</span>
                          <span className="text-[10px] opacity-75">
                            {variant?.enabled !== false ? 'On' : 'Off'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {activeVariant && (
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeVariant.enabled}
                        onChange={(e) => updateActiveVariant({ enabled: e.target.checked })}
                        className="rounded border-[#D6CEBE]"
                      />
                      Include {activePlatform === 'facebook' ? 'Facebook' : 'LinkedIn'}
                    </label>
                  )}
                </div>

                {activeVariant && (
                  <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Editable Fields */}
                    <div className="space-y-3.5">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#5C5A55] block">
                          Post Headline
                        </label>
                        <input
                          type="text"
                          value={activeVariant.headline}
                          onChange={(e) => updateActiveVariant({ headline: e.target.value })}
                          className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#5C5A55] block">
                          Main Post Text ({activeVariant.body.length} chars)
                        </label>
                        <textarea
                          rows={5}
                          value={activeVariant.body}
                          onChange={(e) => updateActiveVariant({ body: e.target.value })}
                          className="w-full p-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs leading-relaxed"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#5C5A55] block">
                          Short Description
                        </label>
                        <input
                          type="text"
                          value={activeVariant.shortDescription}
                          onChange={(e) =>
                            updateActiveVariant({ shortDescription: e.target.value })
                          }
                          className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
                        />
                      </div>

                      {/* Editable Key Findings */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-[#5C5A55] block">
                          Key Findings
                        </label>
                        <div className="space-y-1.5">
                          {activeVariant.verifiedFacts.map((fact, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={fact}
                                onChange={(e) => {
                                  const next = [...activeVariant.verifiedFacts];
                                  next[idx] = e.target.value;
                                  updateActiveVariant({ verifiedFacts: next });
                                }}
                                className="flex-1 h-8 px-2.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveVariant({
                                    verifiedFacts: activeVariant.verifiedFacts.filter(
                                      (_, i) => i !== idx
                                    ),
                                  })
                                }
                                className="h-8 w-8 flex items-center justify-center rounded border border-[#E5E0D8] text-[#7A7770] hover:text-[#991B1B] cursor-pointer"
                                aria-label="Remove finding"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ))}
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={newFindingInput}
                              onChange={(e) => setNewFindingInput(e.target.value)}
                              placeholder="Add key finding..."
                              className="flex-1 h-8 px-2.5 bg-white border border-[#D6CEBE] rounded text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const val = newFindingInput.trim();
                                if (!val) return;
                                updateActiveVariant({
                                  verifiedFacts: [...activeVariant.verifiedFacts, val],
                                });
                                setNewFindingInput('');
                              }}
                              className="h-8 px-2.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus size={12} /> Add
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-[#5C5A55] block">
                            Call to Action
                          </label>
                          <input
                            type="text"
                            value={activeVariant.cta}
                            onChange={(e) => updateActiveVariant({ cta: e.target.value })}
                            className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-[#5C5A55] block">
                            Hashtags (comma separated)
                          </label>
                          <input
                            type="text"
                            value={activeVariant.hashtags.join(', ')}
                            onChange={(e) =>
                              updateActiveVariant({
                                hashtags: e.target.value
                                  .split(',')
                                  .map((h) => h.trim())
                                  .filter(Boolean),
                              })
                            }
                            className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#5C5A55] block">
                          Canonical URL
                        </label>
                        <input
                          type="url"
                          readOnly
                          value={canonicalUrl}
                          className="w-full h-8 px-3 bg-[#F3F1EC] border border-[#E5E0D8] rounded text-[11px] font-mono text-[#5C5A55]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#5C5A55] block">
                          UTM Tracking URL (GA4)
                        </label>
                        <input
                          type="url"
                          value={activeVariant.targetUrl}
                          onChange={(e) => updateActiveVariant({ targetUrl: e.target.value })}
                          className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-[11px] font-mono text-[#244C70]"
                        />
                      </div>
                    </div>

                    {/* Preview + Direct Manual Publishing Actions */}
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <div className="text-[11px] uppercase tracking-wider font-semibold text-[#5C5A55]">
                          5. Final {activePlatform === 'facebook' ? 'Facebook' : 'LinkedIn'} Preview
                        </div>
                        <div className="border border-[#D6CEBE] rounded-md bg-white overflow-hidden">
                          <div className="p-3.5 border-b border-[#F0ECE4] flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded bg-[#10243A] text-[#C9A45C] font-serif font-bold flex items-center justify-center text-xs shrink-0">
                              AE
                            </div>
                            <div>
                              <div className="text-xs font-bold text-[#141413]">
                                {activePlatform === 'linkedin' ? 'Jama Abdulahi' : 'AMAAN ESTATE'}
                              </div>
                              <div className="text-[10px] text-[#7A7770]">
                                {activePlatform === 'linkedin'
                                  ? 'LinkedIn Profile · Manual Share'
                                  : 'Facebook Page · Manual Share'}
                              </div>
                            </div>
                          </div>

                          <div className="p-3.5 space-y-2.5 text-xs text-[#141413]">
                            <p className="font-semibold text-[#10243A]">{activeVariant.headline}</p>
                            <p className="whitespace-pre-line leading-relaxed text-[#2C2B28]">
                              {activeVariant.body}
                            </p>
                            {activeVariant.verifiedFacts.length > 0 && (
                              <ul className="list-disc pl-4 text-[11px] text-[#4A4843] space-y-0.5">
                                {activeVariant.verifiedFacts.map((fact, idx) => (
                                  <li key={idx}>{fact}</li>
                                ))}
                              </ul>
                            )}
                            {activeVariant.cta && (
                              <p className="font-semibold text-[#244C70]">{activeVariant.cta}</p>
                            )}
                            {activeVariant.hashtags.length > 0 && (
                              <p className="text-[#0A66C2] font-medium">
                                {activeVariant.hashtags.join(' ')}
                              </p>
                            )}
                          </div>

                          {chosenImageUrl && (
                            <div className="border-t border-[#E5E0D8] bg-[#FAF8F5]">
                              <div className="aspect-[1200/630] overflow-hidden bg-[#EBE6DF]">
                                <img
                                  src={resolveEditorialImage(chosenImageUrl)}
                                  alt={chosenImageAlt || activeVariant.headline}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            </div>
                          )}

                          <div className="p-3 bg-[#FAF8F5] border-t border-[#E5E0D8] space-y-0.5">
                            <div className="text-[10px] uppercase tracking-wider text-[#7A7770]">
                              amaanestate.com
                            </div>
                            <div className="text-xs font-semibold text-[#10243A] line-clamp-1">
                              {activeVariant.headline}
                            </div>
                            <div className="text-[11px] text-[#5C5A55] line-clamp-2">
                              {activeVariant.shortDescription}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Manual Share Actions right in Creator */}
                      <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-md p-3.5 space-y-3">
                        <div className="text-xs font-semibold text-[#10243A]">
                          6. Copy &amp; Share Manually ({activePlatform === 'facebook' ? 'Facebook' : 'LinkedIn'})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={handleCopyPost}
                            className="min-h-[34px] px-3 py-1.5 bg-[#10243A] hover:bg-[#244C70] text-white rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            {copiedState === 'post' ? <Check size={13} /> : <ClipboardCopy size={13} />}
                            {copiedState === 'post' ? 'Copied Post' : 'Copy Post'}
                          </button>

                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="min-h-[34px] px-3 py-1.5 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#141413] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            {copiedState === 'link' ? <Check size={13} /> : <Link2 size={13} />}
                            {copiedState === 'link' ? 'Copied Link' : 'Copy Link'}
                          </button>

                          <a
                            href={buildManualShareUrl(
                              activePlatform,
                              activeVariant.targetUrl,
                              activeVariant.headline,
                              activeVariant.body
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-3 py-1.5 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#244C70] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            {activePlatform === 'facebook' ? 'Open Facebook Share' : 'Open LinkedIn Share'}
                            <ExternalLink size={12} />
                          </a>

                          <a
                            href={
                              activePlatform === 'facebook'
                                ? FACEBOOK_DESTINATION_URL
                                : LINKEDIN_DESTINATION_URL
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-3 py-1.5 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#5C5A55] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            Open {activePlatform === 'facebook' ? 'Page' : 'Profile'}
                            <ExternalLink size={12} />
                          </a>
                        </div>

                        {editingPost && (
                          <div className="pt-2.5 border-t border-[#E5E0D8] space-y-2">
                            <div className="text-[11px] text-[#5C5A55]">
                              Copying or opening {activePlatform === 'facebook' ? 'Facebook' : 'LinkedIn'} does not publish automatically. Confirm below once shared manually:
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="url"
                                value={manualUrlInput}
                                onChange={(e) => setManualUrlInput(e.target.value)}
                                placeholder="Optional live post URL..."
                                className="h-8 px-2.5 bg-white border border-[#D6CEBE] rounded text-[11px] font-mono"
                              />
                              <input
                                type="date"
                                value={manualSharedDate}
                                onChange={(e) => setManualSharedDate(e.target.value)}
                                className="h-8 px-2.5 bg-white border border-[#D6CEBE] rounded text-[11px] font-mono tabular-nums"
                              />
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={recordingManualShare}
                                onClick={() => handleMarkSharedFromCreator('shared_manually')}
                                className="min-h-[32px] px-3 py-1 bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#14532D] rounded text-xs font-semibold cursor-pointer"
                              >
                                Mark as Shared Manually
                              </button>
                              <button
                                type="button"
                                disabled={recordingManualShare}
                                onClick={() => handleMarkSharedFromCreator('published_manually')}
                                className="min-h-[32px] px-3 py-1 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#10243A] rounded text-xs font-semibold cursor-pointer"
                              >
                                Mark Published Manually
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Save & Workflow Status Bar */}
              <div className="bg-white border border-[#E5E0D8] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#10243A] inline-flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-[#244C70]" />
                    Workflow status:
                  </span>
                  <select
                    value={workflowStatus}
                    onChange={(e) =>
                      setWorkflowStatus(e.target.value as SocialPostRecord['status'])
                    }
                    className="h-9 px-2.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-semibold text-[#10243A]"
                  >
                    <option value="draft">Draft</option>
                    <option value="ready_for_review">Ready for review</option>
                    <option value="approved">Approved</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveCampaign(workflowStatus, false)}
                    className="min-h-[38px] px-4 py-2 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#141413] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Save size={14} /> {saving ? 'Saving...' : 'Save Post'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveCampaign(workflowStatus, true)}
                    className="min-h-[38px] px-4 py-2 bg-[#10243A] hover:bg-[#244C70] text-white rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Send size={14} /> Save &amp; Open Publishing Manager
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        title="Select or Upload Social Media Image"
        media={media}
        onClose={() => setPickerOpen(false)}
        onMediaAdded={onMediaAdded}
        onSelect={({ url, altText }) => handleApplyImageChoice(url, altText)}
      />
    </div>
  );
}
