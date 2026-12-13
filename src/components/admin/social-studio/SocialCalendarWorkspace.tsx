import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Globe,
  XCircle,
} from 'lucide-react';
import { SocialPostRecord } from '../../../types';
import { formatSocialStatusLabel } from '../../../services/socialStudioService';

interface SocialCalendarWorkspaceProps {
  posts: SocialPostRecord[];
  onInspectAndEdit: (post: SocialPostRecord) => void;
  onReschedule: (post: SocialPostRecord, newIsoDate: string, timezone: string) => Promise<void>;
  onUpdateStatus: (postId: string, status: SocialPostRecord['status']) => Promise<void>;
  onCancelSchedule: (postId: string) => Promise<void>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function postDateKey(post: SocialPostRecord): string | null {
  const ref =
    post.scheduled_for ||
    post.manual_shared_at ||
    post.variants.find((v) => v.manual_shared_at || v.published_at)?.published_at ||
    post.updated_at ||
    post.created_at;
  if (!ref) return null;
  const d = new Date(ref);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function SocialCalendarWorkspace({
  posts,
  onInspectAndEdit,
  onReschedule,
  onUpdateStatus,
  onCancelSchedule,
}: SocialCalendarWorkspaceProps) {
  const detectedTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    []
  );
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedPost, setSelectedPost] = useState<SocialPostRecord | null>(null);
  const [rescheduleInput, setRescheduleInput] = useState('');
  const [saving, setSaving] = useState(false);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const postsByDay = useMemo(() => {
    const map = new Map<string, SocialPostRecord[]>();
    for (const p of posts) {
      const key = postDateKey(p);
      if (!key) continue;
      const list = map.get(key) || [];
      list.push(p);
      map.set(key, list);
    }
    return map;
  }, [posts]);

  const cells = useMemo(() => {
    const arr: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < firstDayOffset; i++) {
      arr.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      arr.push({ day: d, dateKey: key });
    }
    return arr;
  }, [firstDayOffset, daysInMonth, year, month]);

  const openInspector = (post: SocialPostRecord) => {
    setSelectedPost(post);
    if (post.scheduled_for) {
      const d = new Date(post.scheduled_for);
      const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setRescheduleInput(localIso);
    } else {
      const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
      const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setRescheduleInput(localIso);
    }
  };

  const handleSaveReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !rescheduleInput) return;
    setSaving(true);
    try {
      await onReschedule(selectedPost, new Date(rescheduleInput).toISOString(), detectedTz);
      setSelectedPost(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E5E0D8] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-serif font-semibold text-[#10243A] inline-flex items-center gap-2">
            <CalendarIcon size={17} className="text-[#244C70]" />
            Manual Social Publishing Calendar
          </h2>
          <p className="text-xs text-[#5C5A55] mt-0.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Clock size={12} /> Timezone: <strong className="font-mono">{detectedTz}</strong>
            </span>
            <span>· Planned dates are reminders only and never auto-post to Facebook or LinkedIn.</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Previous month"
            className="p-2 border border-[#D6CEBE] rounded bg-[#FAF8F5] hover:bg-[#EFECE6] cursor-pointer"
          >
            <ChevronLeft size={15} />
          </button>
          <div className="min-w-[150px] text-center text-sm font-semibold text-[#10243A]">
            {cursor.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
          </div>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Next month"
            className="p-2 border border-[#D6CEBE] rounded bg-[#FAF8F5] hover:bg-[#EFECE6] cursor-pointer"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
        <span className="px-2.5 py-1 rounded bg-[#ECFDF5] text-[#14532D] border border-[#A7F3D0]">
          Shared / Published manually
        </span>
        <span className="px-2.5 py-1 rounded bg-[#EFF6FF] text-[#1E3A5F] border border-[#BFDBFE]">
          Scheduled manually (Planned)
        </span>
        <span className="px-2.5 py-1 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]">
          Ready for review / Approved
        </span>
        <span className="px-2.5 py-1 rounded bg-[#FAF8F5] text-[#5C5A55] border border-[#E5E0D8]">
          Draft / Cancelled
        </span>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white border border-[#E5E0D8] rounded-md overflow-hidden">
        <div className="grid grid-cols-7 bg-[#10243A] text-white text-[11px] font-semibold uppercase tracking-wider">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-2.5 px-2 text-center border-r border-[#244C70] last:border-r-0">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-[#E5E0D8]">
          {cells.map((cell, idx) => {
            const dayPosts = cell.dateKey ? postsByDay.get(cell.dateKey) || [] : [];
            return (
              <div
                key={idx}
                className={`min-h-[108px] p-2 ${cell.day ? 'bg-white' : 'bg-[#FAF8F5]'}`}
              >
                {cell.day && (
                  <>
                    <div className="text-xs font-mono font-semibold text-[#5C5A55] mb-1.5 tabular-nums">
                      {cell.day}
                    </div>
                    <div className="space-y-1">
                      {dayPosts.map((p) => {
                        const itemStyle =
                          p.status === 'shared_manually' ||
                          p.status === 'published_manually' ||
                          p.status === 'published'
                            ? 'bg-[#ECFDF5] text-[#14532D] border-[#A7F3D0]'
                            : p.status === 'scheduled_manually' || p.status === 'scheduled'
                            ? 'bg-[#EFF6FF] text-[#1E3A5F] border-[#BFDBFE]'
                            : p.status === 'ready_for_review' || p.status === 'approved'
                            ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
                            : 'bg-[#FAF8F5] text-[#4A4843] border-[#D6CEBE]';

                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => openInspector(p)}
                            className={`w-full text-left px-1.5 py-1 rounded border text-[11px] font-medium truncate cursor-pointer hover:opacity-90 ${itemStyle}`}
                            title={`${p.source_title} (${formatSocialStatusLabel(p.status)})`}
                          >
                            {p.scheduled_for && (
                              <span className="font-mono text-[10px] mr-1 tabular-nums">
                                {new Date(p.scheduled_for).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                            {p.source_title}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Item Inspector */}
      {selectedPost && (
        <div className="bg-white border border-[#244C70] rounded-md p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-[#8C4A27]">
                {selectedPost.source_type.replace('_', ' ')} ·{' '}
                {formatSocialStatusLabel(selectedPost.status)}
              </div>
              <h3 className="text-base font-serif font-semibold text-[#10243A] mt-0.5">
                {selectedPost.source_title}
              </h3>
              <div className="text-xs text-[#5C5A55] mt-1 flex items-center gap-2">
                <Globe size={12} />
                <span>
                  Platforms:{' '}
                  {selectedPost.variants
                    .filter((v) => v.enabled)
                    .map((v) => `${v.platform} (${formatSocialStatusLabel(v.platform_status)})`)
                    .join(', ')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              className="text-xs font-semibold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
            >
              Close
            </button>
          </div>

          <form
            onSubmit={handleSaveReschedule}
            className="flex flex-wrap items-end gap-3 pt-2 border-t border-[#F0ECE4]"
          >
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[#5C5A55] block">
                Planned Manual Share Date ({detectedTz})
              </label>
              <input
                type="datetime-local"
                value={rescheduleInput}
                onChange={(e) => setRescheduleInput(e.target.value)}
                className="h-9 px-3 bg-[#FAF8F5] border border-[#D6CEBE] rounded text-xs font-mono tabular-nums"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[36px] px-4 py-1.5 bg-[#10243A] hover:bg-[#244C70] disabled:opacity-50 text-white rounded text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Planned Date'}
            </button>

            <button
              type="button"
              onClick={() => onInspectAndEdit(selectedPost)}
              className="min-h-[36px] px-3.5 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#141413] rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 size={12} /> Edit &amp; Copy Post
            </button>

            <button
              type="button"
              onClick={async () => {
                await onUpdateStatus(selectedPost.id, 'approved');
                setSelectedPost(null);
              }}
              className="min-h-[36px] px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#D6CEBE] text-[#10243A] rounded text-xs font-semibold cursor-pointer"
            >
              Mark Approved
            </button>

            {selectedPost.status !== 'cancelled' && (
              <button
                type="button"
                onClick={async () => {
                  await onCancelSchedule(selectedPost.id);
                  setSelectedPost(null);
                }}
                className="min-h-[36px] px-3.5 py-1.5 bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <XCircle size={12} /> Cancel
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
