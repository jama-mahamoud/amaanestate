import React, { useMemo, useState } from 'react';
import { BarChart3, Check, Copy, ExternalLink, Info, Link2, RefreshCw } from 'lucide-react';
import { SocialAnalyticsOverview, SocialPlatform } from '../../../types';
import {
  buildSocialUtmUrl,
  formatSocialStatusLabel,
  GA4_MEASUREMENT_ID,
} from '../../../services/socialStudioService';
import { toast } from 'sonner';

interface SocialAnalyticsWorkspaceProps {
  analytics: SocialAnalyticsOverview | null;
  onRefresh: () => void;
}

export default function SocialAnalyticsWorkspace({
  analytics,
  onRefresh,
}: SocialAnalyticsWorkspaceProps) {
  const [utmBaseUrl, setUtmBaseUrl] = useState('https://www.amaanestate.com/global-markets');
  const [utmPlatform, setUtmPlatform] = useState<SocialPlatform>('facebook');
  const [utmCampaign, setUtmCampaign] = useState('global-market-brief');
  const [utmContent, setUtmContent] = useState('comparison_spotlight');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const generatedUtmUrl = useMemo(
    () =>
      buildSocialUtmUrl(utmBaseUrl, {
        platform: utmPlatform,
        utmCampaign: utmCampaign.trim(),
        utmContent: utmContent.trim(),
        utmMedium: 'social',
      }),
    [utmBaseUrl, utmPlatform, utmCampaign, utmContent]
  );

  const handleCopyUtm = async () => {
    try {
      await navigator.clipboard.writeText(generatedUtmUrl);
      setCopiedUrl(true);
      toast.success('UTM tracking URL copied to clipboard.');
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      toast.error('Unable to copy automatically.');
    }
  };

  return (
    <div className="space-y-6">
      {/* GA4 Measurement Status & Truth Boundary */}
      <div className="bg-white border border-[#E5E0D8] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-3xl">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#C9A45C]">
              Google Analytics 4 UTM Attribution · {analytics?.ga4MeasurementId || GA4_MEASUREMENT_ID}
            </div>
            <h2 className="text-base font-serif font-semibold text-[#10243A] inline-flex items-center gap-2">
              <BarChart3 size={17} className="text-[#244C70]" />
              GA4 UTM Tracking &amp; Campaign Links
            </h2>
            <p className="text-xs text-[#5C5A55] leading-relaxed">
              {analytics?.ga4StatusMessage ||
                `Google Analytics 4 (${GA4_MEASUREMENT_ID}) is active on amaanestate.com. Every Facebook and LinkedIn draft generated here includes clean UTM tracking parameters without requiring extra API credentials.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[34px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>

        {/* Summary Counters (Real Stored Records Only) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded p-3">
            <div className="text-[11px] text-[#5C5A55]">GA4 UTM Status</div>
            <div className="text-sm font-semibold text-[#14532D] mt-0.5">
              Available ({analytics?.ga4MeasurementId || GA4_MEASUREMENT_ID})
            </div>
          </div>
          <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded p-3">
            <div className="text-[11px] text-[#5C5A55]">Total Social Drafts</div>
            <div className="text-sm font-semibold text-[#10243A] mt-0.5 tabular-nums">
              {analytics?.counts.totalCampaigns ?? 0}
            </div>
          </div>
          <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded p-3">
            <div className="text-[11px] text-[#5C5A55]">Shared / Published Manually</div>
            <div className="text-sm font-semibold text-[#14532D] mt-0.5 tabular-nums">
              {(analytics?.counts.sharedManually ?? 0) + (analytics?.counts.publishedManually ?? 0)}
            </div>
          </div>
          <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded p-3">
            <div className="text-[11px] text-[#5C5A55]">Tracked Platform Shares</div>
            <div className="text-sm font-semibold text-[#244C70] mt-0.5 tabular-nums">
              {analytics?.counts.sharedVariants ?? 0}
            </div>
          </div>
        </div>

        <div className="p-3 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] text-[#1E3A5F] flex items-start gap-2">
          <Info size={14} className="shrink-0 mt-0.5" />
          <span>
            {analytics?.ga4DistinctionNotice ||
              'Generated UTM links are attribution links embedded in your posts. Actual referral clicks, sessions, and page views are measured inside Google Analytics 4 (G-F9LW304JWK) — Social Media Studio never fabricates clicks, impressions, or engagement numbers.'}
          </span>
        </div>
      </div>

      {/* Interactive UTM Link Generator (Facebook & LinkedIn primary) */}
      <div className="bg-white border border-[#E5E0D8] rounded-md p-5 space-y-4">
        <h3 className="text-sm font-serif font-semibold text-[#10243A] inline-flex items-center gap-2">
          <Link2 size={15} className="text-[#244C70]" />
          GA4 UTM Link Generator (<code className="font-mono text-xs">utm_medium=social</code>)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 space-y-1">
            <label className="text-[11px] font-semibold text-[#5C5A55] block">
              Canonical AMAAN ESTATE URL
            </label>
            <input
              type="url"
              value={utmBaseUrl}
              onChange={(e) => setUtmBaseUrl(e.target.value)}
              className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#5C5A55] block">utm_source</label>
            <select
              value={utmPlatform}
              onChange={(e) => setUtmPlatform(e.target.value as SocialPlatform)}
              className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
            >
              <option value="facebook">facebook</option>
              <option value="linkedin">linkedin</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#5C5A55] block">utm_campaign</label>
            <input
              type="text"
              value={utmCampaign}
              onChange={(e) => setUtmCampaign(e.target.value)}
              className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#5C5A55] block">utm_content</label>
            <input
              type="text"
              value={utmContent}
              onChange={(e) => setUtmContent(e.target.value)}
              className="w-full h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-mono"
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2 bg-[#FAF8F5] border border-[#D6CEBE] rounded px-3 h-9">
            <span className="text-xs font-mono text-[#244C70] truncate flex-1">{generatedUtmUrl}</span>
            <button
              type="button"
              onClick={handleCopyUtm}
              className="text-xs font-semibold text-[#10243A] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedUrl ? <Check size={13} /> : <Copy size={13} />}
              {copiedUrl ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>

      {/* Tracked Campaign Links Table */}
      <div className="bg-white border border-[#E5E0D8] rounded-md p-5 space-y-3">
        <h3 className="text-sm font-serif font-semibold text-[#10243A]">
          Generated UTM Links &amp; Manual Share Records
        </h3>

        {!analytics?.trackedCampaignLinks.length ? (
          <p className="text-xs text-[#7A7770] py-6 text-center border border-dashed border-[#E5E0D8] rounded">
            No social posts saved yet. Draft a Facebook or LinkedIn post in Content Creator to generate tracked UTM links.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E0D8] text-[11px] uppercase tracking-wider text-[#5C5A55]">
                  <th className="py-2.5 pr-3">Content</th>
                  <th className="py-2.5 px-3">Platform</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">UTM Tracking URL</th>
                  <th className="py-2.5 pl-3">Shared Date / Post URL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {analytics.trackedCampaignLinks.flatMap((c) =>
                  c.variants.map((v) => (
                    <tr key={`${c.postId}-${v.platform}`}>
                      <td className="py-2.5 pr-3 font-medium text-[#141413] max-w-[220px] truncate">
                        {c.sourceTitle}
                      </td>
                      <td className="py-2.5 px-3 capitalize font-semibold text-[#244C70]">
                        {v.platform}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-semibold text-[#10243A]">
                        {formatSocialStatusLabel(v.platformStatus)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#5C5A55] max-w-[280px] truncate">
                        <a
                          href={v.targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:underline"
                        >
                          {v.targetUrl}
                        </a>
                      </td>
                      <td className="py-2.5 pl-3 tabular-nums">
                        {v.externalPostUrl ? (
                          <a
                            href={v.externalPostUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#14532D] font-semibold hover:underline"
                          >
                            View Post <ExternalLink size={11} />
                          </a>
                        ) : v.manualSharedAt ? (
                          <span className="text-[#14532D] font-mono text-[11px]">
                            Shared {new Date(v.manualSharedAt).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="text-[#7A7770]">Not shared yet</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
