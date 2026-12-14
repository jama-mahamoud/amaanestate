import React, { useMemo, useState } from 'react';
import { ExternalLink, Globe, Mail, Search, Trash2 } from 'lucide-react';
import {
  AdvertisingInquiry,
  AdvertisingInquiryStatus,
  AdvertisingServiceType,
} from '../../types';
import {
  deleteAdminAdvertisingInquiry,
  updateAdminAdvertisingInquiry,
} from '../../services/advertisingService';
import ConfirmDialog from './ConfirmDialog';
import { toast } from 'sonner';

interface AdminAdvertisingInquiriesSectionProps {
  inquiries: AdvertisingInquiry[];
  schemaPending: boolean;
  canDelete?: boolean;
  onRefresh: () => void;
}

const SERVICE_LABELS: Record<AdvertisingServiceType, string> = {
  featured_business: 'Featured Business Promotion ($50+)',
  sponsored_article: 'Sponsored Article ($100+)',
  featured_property: 'Featured Property & Development ($50+)',
  market_research: 'Market Research Partnership ($150+)',
  custom_partnership: 'Multi-Service Commercial Campaign',
};

const STATUS_LABELS: Record<AdvertisingInquiryStatus, string> = {
  new: 'New',
  reviewing: 'Reviewing',
  quoted: 'Quoted',
  accepted: 'Accepted',
  declined: 'Declined',
  archived: 'Archived',
};

function getSafeExternalWebsiteUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export default function AdminAdvertisingInquiriesSection({
  inquiries,
  schemaPending,
  canDelete = true,
  onRefresh,
}: AdminAdvertisingInquiriesSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AdvertisingInquiryStatus>('all');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [quoteDraft, setQuoteDraft] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdvertisingInquiry | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((item) => {
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchesSearch =
        !q ||
        item.company_name.toLowerCase().includes(q) ||
        item.full_name.toLowerCase().includes(q) ||
        item.business_email.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.campaign_details.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [inquiries, search, statusFilter]);

  const newCount = inquiries.filter((i) => i.status === 'new').length;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-serif font-semibold text-[#141413]">
              Advertising &amp; Partnership Inquiries
            </h1>
            <p className="text-xs text-[#5C5A55] tabular-nums">
              {newCount} new · {inquiries.length} total commercial inquiries
            </p>
          </div>
          <select
            aria-label="Filter advertising inquiries by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | AdvertisingInquiryStatus)
            }
            className="w-full sm:w-auto min-w-0 h-10 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-semibold"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="reviewing">Reviewing</option>
            <option value="quoted">Quoted</option>
            <option value="accepted">Accepted</option>
            <option value="declined">Declined</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="relative">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A7770]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by company, contact name, email, country, or campaign notes..."
            className="w-full min-w-0 h-10 pl-10 pr-4 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm"
          />
        </div>
      </div>

      {schemaPending && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded p-4 text-xs leading-relaxed">
          <strong className="font-semibold">Dedicated Table Migration Available:</strong> Inquiries are currently stored safely via the existing editorial inbox fallback. Run{' '}
          <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded border border-[#FCD34D]">
            supabase/migrations/20261213000000_create_advertising_inquiries.sql
          </code>{' '}
          in Supabase SQL Editor to enable the dedicated <code className="font-mono">advertising_inquiries</code> table.
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded p-12 text-center text-sm text-[#5C5A55]">
          No advertising inquiries match the active filters.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((inq) => {
            const safeWebsite = getSafeExternalWebsiteUrl(inq.website_url);
            const currentNotes = notesDraft[inq.id] ?? inq.admin_notes ?? '';
            const currentQuote = quoteDraft[inq.id] ?? inq.quoted_amount ?? '';
            const serviceLabel = SERVICE_LABELS[inq.service_interest] || inq.service_interest;

            return (
              <div
                key={inq.id}
                className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h2 className="text-base sm:text-lg font-serif font-semibold text-[#141413] break-words [overflow-wrap:anywhere]">
                        {inq.company_name}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          inq.status === 'new'
                            ? 'text-[#1D4ED8]'
                            : inq.status === 'accepted'
                            ? 'text-[#14532D]'
                            : 'text-[#5C5A55]'
                        }`}
                      >
                        · {STATUS_LABELS[inq.status] || inq.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C5A55]">
                      <span>
                        Contact: <strong className="text-[#141413]">{inq.full_name}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <a
                        href={`mailto:${inq.business_email}`}
                        className="inline-flex items-center gap-1 text-[#1E3A5F] hover:underline break-all"
                      >
                        <Mail size={12} aria-hidden="true" />
                        <span>{inq.business_email}</span>
                      </a>
                      <span aria-hidden="true">·</span>
                      <span>{inq.country}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {inq.created_at.split('T')[0]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4A4843]">
                      <span>
                        <strong className="text-[#141413]">Service:</strong> {serviceLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        <strong className="text-[#141413]">Budget:</strong> {inq.estimated_budget}
                      </span>
                      {safeWebsite && (
                        <>
                          <span aria-hidden="true">·</span>
                          <a
                            href={safeWebsite}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#1E3A5F] hover:underline break-all"
                          >
                            <Globe size={12} aria-hidden="true" />
                            <span>{safeWebsite}</span>
                            <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status for ${inq.company_name}`}
                      value={inq.status}
                      disabled={savingId === inq.id}
                      onChange={async (e) => {
                        const nextStatus = e.target.value as AdvertisingInquiryStatus;
                        setSavingId(inq.id);
                        const res = await updateAdminAdvertisingInquiry(inq.id, {
                          status: nextStatus,
                        });
                        setSavingId(null);
                        if (res.success) {
                          toast.success(`Inquiry marked ${STATUS_LABELS[nextStatus]}.`);
                          onRefresh();
                        } else {
                          toast.error(res.error || 'Failed to update status.');
                        }
                      }}
                      className="h-10 sm:h-9 px-2.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-semibold"
                    >
                      <option value="new">New</option>
                      <option value="reviewing">Reviewing</option>
                      <option value="quoted">Quoted</option>
                      <option value="accepted">Accepted</option>
                      <option value="declined">Declined</option>
                      <option value="archived">Archived</option>
                    </select>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(inq)}
                        className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                        title="Delete Inquiry"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm text-[#2A2927] leading-relaxed bg-[#FAF8F5] p-3.5 sm:p-4 rounded border border-[#E5E0D8] whitespace-pre-line break-words [overflow-wrap:anywhere]">
                  {inq.campaign_details}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                  <input
                    type="text"
                    value={currentQuote}
                    onChange={(e) =>
                      setQuoteDraft((prev) => ({ ...prev, [inq.id]: e.target.value }))
                    }
                    placeholder="Quoted amount (e.g. $150 proposal)"
                    className="sm:col-span-3 min-w-0 h-10 sm:h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
                  />
                  <input
                    type="text"
                    value={currentNotes}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [inq.id]: e.target.value }))
                    }
                    placeholder="Internal commercial review notes..."
                    className="sm:col-span-7 min-w-0 h-10 sm:h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingId === inq.id}
                    onClick={async () => {
                      setSavingId(inq.id);
                      const res = await updateAdminAdvertisingInquiry(inq.id, {
                        quoted_amount: currentQuote,
                        admin_notes: currentNotes,
                      });
                      setSavingId(null);
                      if (res.success) {
                        toast.success('Commercial review notes saved.');
                        onRefresh();
                      } else {
                        toast.error(res.error || 'Failed to save commercial notes.');
                      }
                    }}
                    className="sm:col-span-2 w-full h-10 sm:h-9 px-4 bg-[#1E3A5F] hover:bg-[#142944] disabled:opacity-60 text-white text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
                  >
                    Save Review
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Advertising Inquiry"
        description={`Delete the inquiry from "${deleteTarget?.company_name || ''}" (${deleteTarget?.business_email || ''})?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const res = await deleteAdminAdvertisingInquiry(deleteTarget.id);
          setDeleteTarget(null);
          if (res.success) {
            toast.success('Advertising inquiry deleted.');
            onRefresh();
          } else {
            toast.error(res.error || 'Failed to delete inquiry.');
          }
        }}
      />
    </div>
  );
}
