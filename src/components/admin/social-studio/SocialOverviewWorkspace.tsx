import React from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Facebook,
  Linkedin,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  SocialAnalyticsOverview,
  SocialConnectionsOverview,
  SocialPostRecord,
  SocialPublishLog,
} from '../../../types';
import {
  FACEBOOK_DESTINATION_URL,
  formatSocialStatusLabel,
  LINKEDIN_DESTINATION_URL,
} from '../../../services/socialStudioService';

interface SocialOverviewWorkspaceProps {
  overview: SocialConnectionsOverview | null;
  posts: SocialPostRecord[];
  logs: SocialPublishLog[];
  analytics: SocialAnalyticsOverview | null;
  onRefresh: () => void;
  onOpenTab: (tab: 'creator' | 'publishing' | 'calendar' | 'analytics') => void;
}

export default function SocialOverviewWorkspace({
  overview,
  posts,
  logs,
  analytics,
  onRefresh,
  onOpenTab,
}: SocialOverviewWorkspaceProps) {
  const geminiReady = Boolean(overview?.envStatus.geminiConfigured);
  const readiness = overview?.readiness;

  const draftCount = posts.filter((p) => p.status === 'draft').length;
  const reviewCount = posts.filter((p) => p.status === 'ready_for_review').length;
  const approvedCount = posts.filter((p) => p.status === 'approved').length;
  const scheduledManualCount = posts.filter(
    (p) => p.status === 'scheduled_manually' || p.status === 'scheduled'
  ).length;
  const completedCount = posts.filter(
    (p) =>
      p.status === 'shared_manually' ||
      p.status === 'published_manually' ||
      p.status === 'published' ||
      p.status === 'partially_published'
  ).length;

  return (
    <div className="space-y-6">
      {/* Clean Operational Status Banner */}
      <div className="bg-[#10243A] text-white rounded-md p-5 border border-[#244C70] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <div className="text-[11px] uppercase tracking-widest font-semibold text-[#C9A45C]">
              Operating Mode · Gemini Drafting &amp; Manual Social Publishing
            </div>
            <h2 className="text-lg font-serif font-semibold">
              AMAAN ESTATE Social Media Studio
            </h2>
            <p className="text-xs text-white/80 leading-relaxed">
              Draft grounded Facebook and LinkedIn posts from your Articles, Country Market Reports, and Two-City Comparisons, attach Media Library visuals, copy formatted posts with GA4 UTM links, and track manual shares clearly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              className="min-h-[36px] px-3 py-1.5 bg-[#244C70] hover:bg-[#2F618E] text-white rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw size={13} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => onOpenTab('creator')}
              className="min-h-[36px] px-3.5 py-1.5 bg-[#C9A45C] hover:bg-[#B89249] text-[#10243A] rounded text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Sparkles size={13} /> Draft New Post
            </button>
          </div>
        </div>

        {/* Exact 5-Point Readiness Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-white/15 text-xs">
          <div className="bg-white/5 rounded p-2.5 border border-white/10">
            <div className="text-white/65 text-[11px]">Gemini AI</div>
            <div className="font-semibold mt-0.5 flex items-center gap-1.5">
              <span className={geminiReady ? 'text-[#86EFAC]' : 'text-[#FDE68A]'}>
                {geminiReady ? 'Connected' : 'Needs API key'}
              </span>
            </div>
          </div>

          <div className="bg-white/5 rounded p-2.5 border border-white/10">
            <div className="text-white/65 text-[11px]">Facebook</div>
            <div className="font-semibold mt-0.5 text-white">Manual sharing available</div>
          </div>

          <div className="bg-white/5 rounded p-2.5 border border-white/10">
            <div className="text-white/65 text-[11px]">LinkedIn</div>
            <div className="font-semibold mt-0.5 text-white">Manual sharing available</div>
          </div>

          <div className="bg-white/5 rounded p-2.5 border border-white/10">
            <div className="text-white/65 text-[11px]">GA4 UTM</div>
            <div className="font-semibold mt-0.5 text-[#86EFAC] font-mono tabular-nums">
              Available ({readiness?.ga4MeasurementId || 'G-F9LW304JWK'})
            </div>
          </div>

          <div className="bg-white/5 rounded p-2.5 border border-white/10">
            <div className="text-white/65 text-[11px]">Automatic publishing</div>
            <div className="font-semibold mt-0.5 text-white/80">Not enabled</div>
          </div>
        </div>
      </div>

      {!geminiReady && (
        <div className="bg-[#FAF8F5] border border-[#D6CEBE] rounded-md p-4 text-xs text-[#4A4843]">
          <strong className="text-[#10243A]">Gemini AI drafting is currently unavailable:</strong>{' '}
          Server environment variable <code className="font-mono">GEMINI_API_KEY</code> is not set. You can still compose, edit, attach images, generate GA4 UTM links, copy posts, open Facebook/LinkedIn, and track manual shares in full.
        </div>
      )}

      {/* Editorial Workflow Counters */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onOpenTab('publishing')}
          className="text-left bg-white border border-[#E5E0D8] hover:border-[#244C70] rounded-md p-4 transition-colors cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#5C5A55]">
            Draft
          </div>
          <div className="text-2xl font-serif font-bold text-[#141413] mt-1 tabular-nums">
            {draftCount}
          </div>
          <div className="text-[11px] text-[#7A7770] mt-1">In progress</div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTab('publishing')}
          className="text-left bg-white border border-[#E5E0D8] hover:border-[#244C70] rounded-md p-4 transition-colors cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#5C5A55]">
            Ready for Review
          </div>
          <div className="text-2xl font-serif font-bold text-[#8C4A27] mt-1 tabular-nums">
            {reviewCount}
          </div>
          <div className="text-[11px] text-[#7A7770] mt-1">Needs editorial check</div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTab('publishing')}
          className="text-left bg-white border border-[#E5E0D8] hover:border-[#244C70] rounded-md p-4 transition-colors cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#5C5A55]">
            Approved
          </div>
          <div className="text-2xl font-serif font-bold text-[#244C70] mt-1 tabular-nums">
            {approvedCount}
          </div>
          <div className="text-[11px] text-[#7A7770] mt-1">Ready to copy &amp; share</div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTab('calendar')}
          className="text-left bg-white border border-[#E5E0D8] hover:border-[#244C70] rounded-md p-4 transition-colors cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#5C5A55]">
            Scheduled Manually
          </div>
          <div className="text-2xl font-serif font-bold text-[#1E3A5F] mt-1 tabular-nums">
            {scheduledManualCount}
          </div>
          <div className="text-[11px] text-[#7A7770] mt-1">Planned share dates</div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTab('analytics')}
          className="text-left bg-white border border-[#E5E0D8] hover:border-[#244C70] rounded-md p-4 transition-colors cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#5C5A55]">
            Shared / Published
          </div>
          <div className="text-2xl font-serif font-bold text-[#14532D] mt-1 tabular-nums">
            {completedCount}
          </div>
          <div className="text-[11px] text-[#7A7770] mt-1 tabular-nums">
            {analytics?.counts.sharedVariants ?? 0} platform shares logged
          </div>
        </button>
      </div>

      {/* Publishing Destinations (Facebook & LinkedIn Only) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded bg-[#FAF8F5] border border-[#E5E0D8] flex items-center justify-center shrink-0">
                <Facebook size={18} className="text-[#1877F2]" />
              </div>
              <div>
                <div className="font-semibold text-sm text-[#10243A]">Facebook</div>
                <div className="text-xs text-[#5C5A55]">Manual sharing available</div>
              </div>
            </div>
            <a
              href={readiness?.facebookDestinationUrl || FACEBOOK_DESTINATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[34px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#10243A] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              Open Facebook <ExternalLink size={12} />
            </a>
          </div>
          <div className="text-xs font-mono text-[#244C70] bg-[#FAF8F5] border border-[#E5E0D8] rounded px-3 py-2 truncate">
            {readiness?.facebookDestinationUrl || FACEBOOK_DESTINATION_URL}
          </div>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded bg-[#FAF8F5] border border-[#E5E0D8] flex items-center justify-center shrink-0">
                <Linkedin size={18} className="text-[#0A66C2]" />
              </div>
              <div>
                <div className="font-semibold text-sm text-[#10243A]">LinkedIn</div>
                <div className="text-xs text-[#5C5A55]">Manual sharing available</div>
              </div>
            </div>
            <a
              href={readiness?.linkedinDestinationUrl || LINKEDIN_DESTINATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[34px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#10243A] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              Open LinkedIn <ExternalLink size={12} />
            </a>
          </div>
          <div className="text-xs font-mono text-[#244C70] bg-[#FAF8F5] border border-[#E5E0D8] rounded px-3 py-2 truncate">
            {readiness?.linkedinDestinationUrl || LINKEDIN_DESTINATION_URL}
          </div>
        </div>
      </div>

      {/* Recent Campaigns & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-serif font-semibold text-[#10243A] inline-flex items-center gap-2">
              <CheckCircle2 size={15} className="text-[#244C70]" />
              Recent Social Campaigns
            </h3>
            <button
              type="button"
              onClick={() => onOpenTab('publishing')}
              className="text-xs font-semibold text-[#244C70] hover:underline cursor-pointer"
            >
              Open Publishing Manager
            </button>
          </div>

          {posts.length === 0 ? (
            <p className="text-xs text-[#7A7770] py-6 text-center border border-dashed border-[#E5E0D8] rounded">
              No social drafts created yet. Start in Content Creator to draft your first Facebook &amp; LinkedIn post.
            </p>
          ) : (
            <div className="divide-y divide-[#F0ECE4]">
              {posts.slice(0, 5).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#10243A] truncate">{p.source_title}</div>
                    <div className="text-[11px] text-[#5C5A55] capitalize">
                      {p.source_type.replace('_', ' ')} ·{' '}
                      {p.variants
                        .filter((v) => v.enabled)
                        .map((v) => v.platform)
                        .join(' & ')}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#244C70] shrink-0">
                    {formatSocialStatusLabel(p.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-serif font-semibold text-[#10243A] inline-flex items-center gap-2">
              <CalendarClock size={15} className="text-[#244C70]" />
              Recent Studio Activity
            </h3>
            <button
              type="button"
              onClick={() => onOpenTab('analytics')}
              className="text-xs font-semibold text-[#244C70] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <BarChart3 size={12} /> UTM &amp; Links
            </button>
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-[#7A7770] py-6 text-center border border-dashed border-[#E5E0D8] rounded">
              Activity will appear here as drafts are saved, reviewed, and marked shared manually.
            </p>
          ) : (
            <div className="divide-y divide-[#F0ECE4]">
              {logs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate text-[#141413]">
                    <span className="font-semibold capitalize">{log.platform}</span> ·{' '}
                    <span className="text-[#5C5A55]">{log.action.replace(/_/g, ' ')}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#7A7770] tabular-nums shrink-0">
                    {new Date(log.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
