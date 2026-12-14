import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, Mail, Search, Trash2 } from 'lucide-react';
import { ContactMessage, ContactMessageStatus, NewsletterSubscriber } from '../../types';
import {
  deleteContactMessage,
  deleteSubscriber,
  updateContactMessage,
  updateSubscriberStatus,
} from '../../services/adminService';
import ConfirmDialog from './ConfirmDialog';
import { toast } from 'sonner';

const AD_SERVICE_LABELS: Record<string, string> = {
  featured_business: 'Featured Business Promotion (Starting at $50)',
  sponsored_article: 'Sponsored Articles (Starting at $100)',
  featured_property: 'Featured Property & Development Promotion (Starting at $50)',
  market_research: 'Market Research Partnerships (Starting at $150)',
  custom_partnership: 'Multi-Service Campaign / Custom Partnership',
};

export interface ParsedContactAdvertisingInquiry {
  contactName: string;
  email: string;
  companyName: string;
  websiteUrl: string | null;
  country: string;
  serviceLabel: string;
  estimatedBudget: string;
  campaignDetails: string;
  submissionDate: string;
}

function sanitizeHttpUrl(raw?: string | null): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || /^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function formatSubmissionDate(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function parseContactAdvertisingInquiry(
  msg: ContactMessage
): ParsedContactAdvertisingInquiry | null {
  const subject = String(msg.subject || '');
  const message = String(msg.message || '');
  const markerMatch = message.match(
    /\[AMAAN_AD_INQUIRY_V1\]([\s\S]*?)\[\/AMAAN_AD_INQUIRY_V1\]/
  );

  if (!markerMatch && !subject.startsWith('Advertising Inquiry —')) {
    return null;
  }

  let meta: Record<string, any> = {};
  if (markerMatch) {
    try {
      const parsed = JSON.parse(markerMatch[1]);
      if (parsed && typeof parsed === 'object') {
        meta = parsed;
      }
    } catch {
      meta = {};
    }
  }

  const stripped = message
    .replace(/\[AMAAN_AD_INQUIRY_V1\][\s\S]*?\[\/AMAAN_AD_INQUIRY_V1\]\s*/g, '')
    .trim();

  const extractLineValue = (label: string): string => {
    const lineRegex = new RegExp(`^${label}:\\s*(.+)$`, 'im');
    const match = stripped.match(lineRegex);
    return match ? match[1].trim() : '';
  };

  const detailsMatch = stripped.match(/Campaign Details:\s*\r?\n?([\s\S]*)$/i);
  const campaignDetails = detailsMatch
    ? detailsMatch[1].trim()
    : stripped
        .replace(/^(Company|Country|Website|Service|Estimated Budget):.*$/gim, '')
        .trim();

  const rawService = String(meta.service_interest || '').trim();
  const serviceLabel =
    (rawService && AD_SERVICE_LABELS[rawService]) ||
    extractLineValue('Service') ||
    subject.replace(/^Advertising Inquiry\s*—\s*/i, '').trim() ||
    'Commercial Advertising Inquiry';

  return {
    contactName: String(msg.name || '').trim() || '—',
    email: String(msg.email || '').trim(),
    companyName: String(meta.company_name || extractLineValue('Company') || '—').trim(),
    websiteUrl: sanitizeHttpUrl(
      typeof meta.website_url === 'string' ? meta.website_url : extractLineValue('Website')
    ),
    country: String(meta.country || extractLineValue('Country') || '—').trim(),
    serviceLabel,
    estimatedBudget: String(
      meta.estimated_budget || extractLineValue('Estimated Budget') || '—'
    ).trim(),
    campaignDetails: campaignDetails || '—',
    submissionDate: formatSubmissionDate(msg.created_at),
  };
}

function parseAdminNotesField(raw?: string | null): {
  isStructured: boolean;
  notesText: string;
  wrapper?: Record<string, any>;
} {
  const trimmed = (raw || '').trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && ('ad_status' in parsed || 'notes' in parsed)) {
        return {
          isStructured: true,
          notesText: typeof parsed.notes === 'string' ? parsed.notes : '',
          wrapper: parsed,
        };
      }
    } catch {
      // Fall through to plain text notes
    }
  }
  return { isStructured: false, notesText: raw || '' };
}

interface SubscribersSectionProps {
  subscribers: NewsletterSubscriber[];
  canDelete?: boolean;
  onRefresh: () => void;
}

export function SubscribersSection({
  subscribers,
  canDelete = true,
  onRefresh,
}: SubscribersSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'subscribed' | 'unsubscribed'>('all');
  const [deleteTarget, setDeleteTarget] = useState<NewsletterSubscriber | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter((s) => {
      const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
      const matchesSearch =
        !q || s.email.toLowerCase().includes(q) || s.source.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [subscribers, search, statusFilter]);

  const handleExportCsv = () => {
    const header = 'email,status,source,created_at\n';
    const rows = filtered
      .map((s) => `"${s.email}","${s.status}","${s.source}","${s.created_at}"`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'amaan-estate-subscribers.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-serif font-semibold text-[#141413]">Newsletter Subscribers</h1>
            <p className="text-xs text-[#5C5A55] tabular-nums">
              {subscribers.filter((s) => s.status === 'subscribed').length} active ·{' '}
              {subscribers.length} total records
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 bg-[#EFECE6] hover:bg-[#E5E0D8] text-xs font-semibold text-[#141413] rounded inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download size={13} /> Export CSV
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A7770]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by email or signup source..."
              className="w-full min-w-0 h-10 pl-10 pr-4 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'subscribed' | 'unsubscribed')}
            className="w-full sm:w-auto min-w-0 h-10 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-semibold"
          >
            <option value="all">All Statuses</option>
            <option value="subscribed">Subscribed</option>
            <option value="unsubscribed">Unsubscribed</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5C5A55]">
            No newsletter subscribers match the active filter.
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="sm:hidden divide-y divide-[#E5E0D8]">
              {filtered.map((sub) => (
                <div key={sub.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-sm text-[#141413] break-all">{sub.email}</span>
                    <span
                      className={`text-xs font-semibold capitalize shrink-0 ${
                        sub.status === 'subscribed' ? 'text-[#14532D]' : 'text-[#7A7770]'
                      }`}
                    >
                      {sub.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#5C5A55]">
                    <span>{sub.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{sub.created_at.split('T')[0]}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = sub.status === 'subscribed' ? 'unsubscribed' : 'subscribed';
                        const ok = await updateSubscriberStatus(sub.id, nextStatus);
                        if (ok) {
                          toast.success(`Subscriber marked ${nextStatus}.`);
                          onRefresh();
                        }
                      }}
                      className="min-h-[38px] px-3 py-1.5 bg-[#EFECE6] hover:bg-[#E5E0D8] rounded text-xs font-semibold cursor-pointer"
                    >
                      {sub.status === 'subscribed' ? 'Unsubscribe' : 'Reactivate'}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(sub)}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 text-[#991B1B] bg-[#FEF2F2] rounded cursor-pointer"
                        title="Delete Subscriber"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAF8F5] border-b border-[#E5E0D8] text-[11px] uppercase tracking-wider text-[#5C5A55]">
                  <tr>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D8]">
                  {filtered.map((sub) => (
                    <tr key={sub.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-5 py-3 font-medium text-[#141413]">{sub.email}</td>
                      <td className="px-4 py-3 text-xs font-mono text-[#5C5A55]">{sub.source}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            sub.status === 'subscribed' ? 'text-[#14532D]' : 'text-[#7A7770]'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums text-[#5C5A55]">
                        {sub.created_at.split('T')[0]}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = sub.status === 'subscribed' ? 'unsubscribed' : 'subscribed';
                            const ok = await updateSubscriberStatus(sub.id, nextStatus);
                            if (ok) {
                              toast.success(`Subscriber marked ${nextStatus}.`);
                              onRefresh();
                            }
                          }}
                          className="px-2.5 py-1 bg-[#EFECE6] hover:bg-[#E5E0D8] rounded text-xs font-semibold cursor-pointer"
                        >
                          {sub.status === 'subscribed' ? 'Unsubscribe' : 'Reactivate'}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(sub)}
                            className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                            title="Delete Subscriber"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Subscriber"
        description={`Remove "${deleteTarget?.email || ''}" permanently from newsletter subscribers?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const ok = await deleteSubscriber(deleteTarget.id);
          setDeleteTarget(null);
          if (ok) {
            toast.success('Subscriber deleted.');
            onRefresh();
          } else {
            toast.error('Unable to delete subscriber.');
          }
        }}
      />
    </div>
  );
}

interface MessagesSectionProps {
  messages: ContactMessage[];
  canDelete?: boolean;
  onRefresh: () => void;
}

export function MessagesSection({ messages, canDelete = true, onRefresh }: MessagesSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ContactMessageStatus>('all');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<ContactMessage | null>(null);

  const filtered = messages.filter(
    (m) => statusFilter === 'all' || m.status === statusFilter
  );

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-serif font-semibold text-[#141413]">Editorial Contact Messages</h1>
          <p className="text-xs text-[#5C5A55] tabular-nums">
            {messages.filter((m) => m.status === 'unread').length} unread · {messages.length} total
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ContactMessageStatus)}
          className="w-full sm:w-auto min-w-0 h-10 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-semibold"
        >
          <option value="all">All Messages</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
          <option value="replied">Replied</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded p-12 text-center text-sm text-[#5C5A55]">
          No contact messages match the selected status.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((msg) => {
            const parsedNotes = parseAdminNotesField(msg.admin_notes);
            const currentNotes = notesDraft[msg.id] ?? parsedNotes.notesText;
            const adInquiry = parseContactAdvertisingInquiry(msg);

            return (
              <div key={msg.id} className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-serif font-semibold text-[#141413] break-words [overflow-wrap:anywhere]">
                        {adInquiry ? `Advertising Inquiry — ${adInquiry.serviceLabel}` : msg.subject}
                      </h2>
                      {adInquiry && (
                        <span className="px-2 py-0.5 rounded bg-[#EBF2FA] border border-[#C6D8EC] text-[#1E3A5F] text-[10px] font-semibold uppercase tracking-wider">
                          Advertising Inquiry
                        </span>
                      )}
                      <span
                        className={`text-xs font-semibold capitalize ${
                          msg.status === 'unread' ? 'text-[#8C4A27]' : 'text-[#5C5A55]'
                        }`}
                      >
                        · {msg.status}
                      </span>
                    </div>
                    <div className="text-xs text-[#5C5A55] break-words [overflow-wrap:anywhere]">
                      From <strong className="text-[#141413]">{msg.name}</strong> (
                      <a
                        href={`mailto:${msg.email}`}
                        className="text-[#1E3A5F] hover:underline font-medium"
                      >
                        {msg.email}
                      </a>
                      ) ·{' '}
                      <span className="font-mono tabular-nums">{msg.created_at.split('T')[0]}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={msg.status}
                      onChange={async (e) => {
                        const ok = await updateContactMessage(msg.id, {
                          status: e.target.value as ContactMessageStatus,
                        });
                        if (ok) {
                          toast.success('Message status updated.');
                          onRefresh();
                        }
                      }}
                      className="h-10 sm:h-9 px-2.5 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-semibold"
                    >
                      <option value="unread">Unread</option>
                      <option value="read">Read</option>
                      <option value="replied">Replied</option>
                      <option value="archived">Archived</option>
                    </select>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(msg)}
                        className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                        title="Delete Message"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {adInquiry ? (
                  <div className="bg-[#FAF8F5] p-4 sm:p-5 rounded border border-[#E5E0D8] space-y-4">
                    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-3.5 text-xs">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Contact Name
                        </dt>
                        <dd className="text-sm font-medium text-[#141413] mt-0.5 break-words [overflow-wrap:anywhere]">
                          {adInquiry.contactName}
                        </dd>
                      </div>

                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Email Address
                        </dt>
                        <dd className="text-sm mt-0.5 break-all">
                          <a
                            href={`mailto:${adInquiry.email}`}
                            className="inline-flex items-center gap-1.5 text-[#1E3A5F] hover:underline font-medium"
                          >
                            <Mail size={12} className="shrink-0" aria-hidden="true" />
                            <span>{adInquiry.email}</span>
                          </a>
                        </dd>
                      </div>

                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Company / Organization
                        </dt>
                        <dd className="text-sm font-medium text-[#141413] mt-0.5 break-words [overflow-wrap:anywhere]">
                          {adInquiry.companyName}
                        </dd>
                      </div>

                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Website
                        </dt>
                        <dd className="text-sm mt-0.5 break-all">
                          {adInquiry.websiteUrl ? (
                            <a
                              href={adInquiry.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#1E3A5F] hover:underline"
                            >
                              <span>{adInquiry.websiteUrl}</span>
                              <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="text-[#7A7770]">Not provided</span>
                          )}
                        </dd>
                      </div>

                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Country
                        </dt>
                        <dd className="text-sm text-[#141413] mt-0.5 break-words [overflow-wrap:anywhere]">
                          {adInquiry.country}
                        </dd>
                      </div>

                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Service Interested In
                        </dt>
                        <dd className="text-sm font-medium text-[#141413] mt-0.5 break-words [overflow-wrap:anywhere]">
                          {adInquiry.serviceLabel}
                        </dd>
                      </div>

                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Estimated Budget
                        </dt>
                        <dd className="text-sm font-semibold text-[#141413] mt-0.5 tabular-nums">
                          {adInquiry.estimatedBudget}
                        </dd>
                      </div>

                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                          Submission Date
                        </dt>
                        <dd className="text-sm text-[#141413] mt-0.5 font-mono tabular-nums">
                          {adInquiry.submissionDate}
                        </dd>
                      </div>
                    </dl>

                    <div className="pt-3 border-t border-[#E5E0D8] space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5A55]">
                        Campaign Details
                      </p>
                      <p className="text-sm text-[#2A2927] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {adInquiry.campaignDetails}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[#2A2927] leading-relaxed bg-[#FAF8F5] p-3.5 sm:p-4 rounded border border-[#E5E0D8] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {msg.message}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={currentNotes}
                    onChange={(e) => setNotesDraft((prev) => ({ ...prev, [msg.id]: e.target.value }))}
                    placeholder="Internal editorial notes (only visible to admin/editors)..."
                    className="flex-1 min-w-0 h-10 sm:h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const nextAdminNotes = parsedNotes.isStructured
                        ? JSON.stringify({
                            ...(parsedNotes.wrapper || {}),
                            notes: currentNotes,
                          })
                        : currentNotes;
                      const ok = await updateContactMessage(msg.id, {
                        admin_notes: nextAdminNotes,
                      });
                      if (ok) {
                        toast.success('Admin notes saved.');
                        onRefresh();
                      } else {
                        toast.error('Failed to save admin notes.');
                      }
                    }}
                    className="w-full sm:w-auto h-10 sm:h-9 px-4 bg-[#1E3A5F] text-white text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
                  >
                    Save Notes
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Contact Message"
        description={`Delete message "${deleteTarget?.subject || ''}" from ${deleteTarget?.name || ''}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const ok = await deleteContactMessage(deleteTarget.id);
          setDeleteTarget(null);
          if (ok) {
            toast.success('Message deleted.');
            onRefresh();
          } else {
            toast.error('Failed to delete message.');
          }
        }}
      />
    </div>
  );
}
