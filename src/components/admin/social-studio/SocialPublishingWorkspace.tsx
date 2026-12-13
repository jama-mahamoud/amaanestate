import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ClipboardCopy,
  Edit3,
  ExternalLink,
  Link2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  SocialPlatform,
  SocialPostRecord,
  SocialPostVariant,
  SocialPublishLog,
} from '../../../types';
import {
  buildManualShareUrl,
  cancelScheduledSocialPost,
  deleteSocialPost,
  FACEBOOK_DESTINATION_URL,
  formatSocialStatusLabel,
  formatSocialVariantForClipboard,
  LINKEDIN_DESTINATION_URL,
  markVariantManualShared,
  scheduleSocialPost,
  updateSocialPostStatus,
} from '../../../services/socialStudioService';
import { resolveEditorialImage } from '../../../lib/editorialImages';
import { toast } from 'sonner';

interface SocialPublishingWorkspaceProps {
  posts: SocialPostRecord[];
  logs: SocialPublishLog[];
  onEditInCreator: (post: SocialPostRecord) => void;
  onRefresh: () => void;
}

const STATUS_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'ready_for_review', label: 'Ready for review' },
  { id: 'approved', label: 'Approved' },
  { id: 'scheduled_manually', label: 'Scheduled manually' },
  { id: 'shared_manually', label: 'Shared manually' },
  { id: 'published_manually', label: 'Published manually' },
  { id: 'cancelled', label: 'Cancelled' },
];

function isPostMatchingFilter(post: SocialPostRecord, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'scheduled_manually') {
    return post.status === 'scheduled_manually' || post.status === 'scheduled';
  }
  if (filter === 'shared_manually') {
    return post.status === 'shared_manually' || post.status === 'partially_published';
  }
  if (filter === 'published_manually') {
    return post.status === 'published_manually' || post.status === 'published';
  }
  return post.status === filter;
}

function isVariantShared(v: SocialPostVariant): boolean {
  return (
    v.platform_status === 'shared_manually' ||
    v.platform_status === 'published_manually' ||
    v.platform_status === 'manual_shared' ||
    v.platform_status === 'published'
  );
}

export default function SocialPublishingWorkspace({
  posts,
  logs,
  onEditInCreator,
  onRefresh,
}: SocialPublishingWorkspaceProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [scheduleInputs, setScheduleInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [manualUrlInputs, setManualUrlInputs] = useState<Record<string, string>>({});
  const [manualDateInputs, setManualDateInputs] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const filteredPosts = posts.filter((p) => isPostMatchingFilter(p, statusFilter));

  const handleStatusChange = async (
    postId: string,
    status: SocialPostRecord['status']
  ) => {
    setBusyId(postId);
    try {
      await updateSocialPostStatus(postId, status);
      toast.success(`Status updated to ${formatSocialStatusLabel(status)}.`);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleScheduleManually = async (post: SocialPostRecord) => {
    const rawDt = scheduleInputs[post.id];
    if (!rawDt) {
      toast.error('Select a planned date and time first.');
      return;
    }
    setBusyId(post.id);
    try {
      await scheduleSocialPost(post.id, {
        approved: true,
        scheduledFor: new Date(rawDt).toISOString(),
        timezone: tz,
      });
      toast.success('Planned manual share date saved (reminder only — no auto-posting).');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to save planned share date.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (postId: string) => {
    setBusyId(postId);
    try {
      await cancelScheduledSocialPost(postId);
      toast.success('Post marked cancelled.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to cancel post.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPost = async (postId: string, variant: SocialPostVariant) => {
    const text = formatSocialVariantForClipboard({
      headline: variant.headline,
      body: variant.body,
      verifiedFacts: variant.verified_facts,
      cta: variant.cta,
      hashtags: variant.hashtags,
      targetUrl: variant.target_url,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(`${postId}:${variant.platform}:post`);
      toast.success(`Copied ${variant.platform} post text + UTM link.`);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      toast.error('Clipboard permission unavailable.');
    }
  };

  const handleCopyLink = async (postId: string, variant: SocialPostVariant) => {
    try {
      await navigator.clipboard.writeText(variant.target_url);
      setCopiedKey(`${postId}:${variant.platform}:link`);
      toast.success(`Copied ${variant.platform} UTM link.`);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      toast.error('Clipboard permission unavailable.');
    }
  };

  const handleMarkManualShared = async (
    postId: string,
    platform: SocialPlatform,
    variantStatus: 'shared_manually' | 'published_manually'
  ) => {
    const key = `${postId}:${platform}`;
    setBusyId(postId);
    try {
      await markVariantManualShared(postId, {
        platform,
        externalPostUrl: manualUrlInputs[key]?.trim() || undefined,
        sharedDate: manualDateInputs[key]?.trim() || undefined,
        variantStatus,
      });
      toast.success(
        `Recorded "${variantStatus === 'published_manually' ? 'Published manually' : 'Shared manually'}" for ${platform}.`
      );
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record manual share.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (postId: string) => {
    setBusyId(postId);
    try {
      await deleteSocialPost(postId);
      toast.success('Social post deleted.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Manual Status Filters */}
      <div className="bg-white border border-[#E5E0D8] rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-[#10243A] text-white'
                  : 'bg-[#FAF8F5] border border-[#E5E0D8] text-[#4A4843]'
              }`}
            >
              {f.label}
              {f.id === 'all' ? ` (${posts.length})` : ''}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="min-h-[34px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {showLogs ? 'Hide Activity' : `Activity (${logs.length})`}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[34px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {showLogs && (
        <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-2 max-h-[280px] overflow-y-auto">
          <h3 className="text-sm font-serif font-semibold text-[#10243A]">
            Editorial Social Activity Log
          </h3>
          {logs.length === 0 ? (
            <p className="text-xs text-[#7A7770]">No activity logged yet.</p>
          ) : (
            <div className="divide-y divide-[#F0ECE4] text-xs">
              {logs.map((l) => (
                <div key={l.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[#141413]">
                    <span className="font-semibold capitalize">{l.platform}</span> ·{' '}
                    <span className="text-[#5C5A55]">{l.action.replace(/_/g, ' ')}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#7A7770] tabular-nums">
                    {new Date(l.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Campaign List */}
      {filteredPosts.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded-md p-10 text-center text-xs text-[#5C5A55]">
          No posts match this status filter. Draft a Facebook or LinkedIn post in Content Creator.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const enabledVariants = post.variants.filter((v) => v.enabled);
            const activeManualVariants =
              enabledVariants.filter((v) => v.platform === 'facebook' || v.platform === 'linkedin')
                .length > 0
                ? enabledVariants.filter((v) => v.platform === 'facebook' || v.platform === 'linkedin')
                : enabledVariants;

            return (
              <div
                key={post.id}
                className="bg-white border border-[#E5E0D8] rounded-md p-4 sm:p-5 space-y-4"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {post.image_url && (
                      <img
                        src={resolveEditorialImage(post.image_url)}
                        alt={post.image_alt || post.source_title}
                        referrerPolicy="no-referrer"
                        className="w-24 h-14 object-cover rounded border border-[#E5E0D8] shrink-0 bg-[#EBE6DF]"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="uppercase tracking-wider font-semibold text-[#8C4A27]">
                          {post.source_type.replace('_', ' ')}
                        </span>
                        <span className="px-2 py-0.5 rounded font-semibold bg-[#FAF8F5] border border-[#E5E0D8] text-[#10243A]">
                          {formatSocialStatusLabel(post.status)}
                        </span>
                        {post.scheduled_for &&
                          (post.status === 'scheduled_manually' || post.status === 'scheduled') && (
                            <span className="font-mono text-[#244C70] inline-flex items-center gap-1 tabular-nums">
                              <CalendarClock size={12} />
                              Planned: {new Date(post.scheduled_for).toLocaleString()} ({post.timezone})
                            </span>
                          )}
                        {post.manual_shared_at && (
                          <span className="font-mono text-[#14532D] tabular-nums">
                            Shared: {new Date(post.manual_shared_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-serif font-semibold text-[#10243A]">
                        {post.source_title}
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditInCreator(post)}
                      className="min-h-[34px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 size={12} /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => handleDelete(post.id)}
                      className="min-h-[34px] px-2.5 py-1.5 bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] rounded text-xs font-semibold cursor-pointer"
                      aria-label="Delete campaign"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {post.sourceUpdatedAfterDraft && (
                  <div className="p-2.5 rounded bg-[#FEF3C7] border border-[#FCD34D] text-[11px] text-[#92400E] flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    Source content changed in CMS after this draft was saved. Click Edit to review before sharing.
                  </div>
                )}

                {/* Per-Platform Manual Share Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {activeManualVariants.map((v) => {
                    const manualKey = `${post.id}:${v.platform}`;
                    const sharedDone = isVariantShared(v);
                    const defaultDate =
                      manualDateInputs[manualKey] ||
                      (v.manual_shared_at || v.published_at || new Date().toISOString()).slice(0, 10);

                    return (
                      <div
                        key={v.id}
                        className="border border-[#E5E0D8] rounded p-3.5 bg-[#FAF8F5] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold capitalize text-[#10243A]">
                            {v.platform}
                          </span>
                          <span className="text-[11px] font-semibold text-[#244C70]">
                            {formatSocialStatusLabel(v.platform_status)}
                          </span>
                        </div>

                        <p className="text-xs font-semibold text-[#141413] line-clamp-1">
                          {v.headline}
                        </p>
                        <p className="text-[11px] text-[#5C5A55] line-clamp-2">{v.body}</p>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopyPost(post.id, v)}
                            className="min-h-[30px] px-2.5 py-1 bg-[#10243A] hover:bg-[#244C70] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            {copiedKey === `${manualKey}:post` ? (
                              <Check size={11} />
                            ) : (
                              <ClipboardCopy size={11} />
                            )}
                            {copiedKey === `${manualKey}:post` ? 'Copied' : 'Copy Post'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopyLink(post.id, v)}
                            className="min-h-[30px] px-2.5 py-1 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#141413] rounded text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            {copiedKey === `${manualKey}:link` ? (
                              <Check size={11} />
                            ) : (
                              <Link2 size={11} />
                            )}
                            Copy Link
                          </button>

                          <a
                            href={buildManualShareUrl(v.platform, v.target_url, v.headline, v.body)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[30px] px-2.5 py-1 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#244C70] rounded text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            {v.platform === 'facebook' ? 'Open Facebook' : 'Open LinkedIn'}
                            <ExternalLink size={10} />
                          </a>

                          <a
                            href={
                              v.platform === 'facebook'
                                ? FACEBOOK_DESTINATION_URL
                                : LINKEDIN_DESTINATION_URL
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[30px] px-2 py-1 text-[11px] font-semibold text-[#5C5A55] hover:underline inline-flex items-center gap-1"
                          >
                            Destination <ExternalLink size={10} />
                          </a>
                        </div>

                        {v.external_post_url && (
                          <div className="text-[11px] pt-1">
                            <a
                              href={v.external_post_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1 break-all"
                            >
                              Live Post: {v.external_post_url} <ExternalLink size={11} />
                            </a>
                          </div>
                        )}

                        {!sharedDone && (
                          <div className="pt-2 border-t border-[#E5E0D8] space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <input
                                type="url"
                                value={manualUrlInputs[manualKey] || ''}
                                onChange={(e) =>
                                  setManualUrlInputs((prev) => ({
                                    ...prev,
                                    [manualKey]: e.target.value,
                                  }))
                                }
                                placeholder="Optional live post URL..."
                                className="h-7 px-2 bg-white border border-[#D6CEBE] rounded text-[11px] font-mono"
                              />
                              <input
                                type="date"
                                value={defaultDate}
                                onChange={(e) =>
                                  setManualDateInputs((prev) => ({
                                    ...prev,
                                    [manualKey]: e.target.value,
                                  }))
                                }
                                className="h-7 px-2 bg-white border border-[#D6CEBE] rounded text-[11px] font-mono tabular-nums"
                              />
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === post.id}
                                onClick={() =>
                                  handleMarkManualShared(post.id, v.platform, 'shared_manually')
                                }
                                className="h-7 px-2.5 bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#14532D] rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Mark as Shared Manually
                              </button>
                              <button
                                type="button"
                                disabled={busyId === post.id}
                                onClick={() =>
                                  handleMarkManualShared(post.id, v.platform, 'published_manually')
                                }
                                className="h-7 px-2.5 bg-white hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#10243A] rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Mark Published Manually
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Editorial Status & Planned Manual Share Reminder Bar */}
                <div className="pt-3 border-t border-[#F0ECE4] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#5C5A55] mr-1">
                      Set status:
                    </span>
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => handleStatusChange(post.id, 'ready_for_review')}
                      className="h-7 px-2.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-[11px] font-semibold cursor-pointer"
                    >
                      Ready for review
                    </button>
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => handleStatusChange(post.id, 'approved')}
                      className="h-7 px-2.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-[11px] font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    {post.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={busyId === post.id}
                        onClick={() => handleCancel(post.id)}
                        className="h-7 px-2.5 bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] rounded text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#5C5A55]">
                      Planned manual share date (no auto-post):
                    </span>
                    <input
                      type="datetime-local"
                      value={scheduleInputs[post.id] || ''}
                      onChange={(e) =>
                        setScheduleInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      className="h-8 px-2.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-mono tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => handleScheduleManually(post)}
                      className="h-8 px-3 bg-[#10243A] hover:bg-[#244C70] text-white rounded text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Save Planned Date
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
