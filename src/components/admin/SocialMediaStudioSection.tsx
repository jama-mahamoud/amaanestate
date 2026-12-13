import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  LayoutGrid,
  Send,
  Share2,
  Sparkles,
} from 'lucide-react';
import {
  Article,
  GlobalMarketComparisonReport,
  GlobalMarketReport,
  MediaItem,
  SocialAnalyticsOverview,
  SocialConnectionsOverview,
  SocialPostRecord,
  SocialPublishLog,
  SocialSourceItem,
} from '../../types';
import {
  buildLocalSourceCatalog,
  cancelScheduledSocialPost,
  fetchSocialAnalytics,
  fetchSocialConnections,
  fetchSocialPosts,
  fetchSocialSources,
  scheduleSocialPost,
  updateSocialPostStatus,
} from '../../services/socialStudioService';
import SocialOverviewWorkspace from './social-studio/SocialOverviewWorkspace';
import SocialContentCreatorWorkspace from './social-studio/SocialContentCreatorWorkspace';
import SocialPublishingWorkspace from './social-studio/SocialPublishingWorkspace';
import SocialCalendarWorkspace from './social-studio/SocialCalendarWorkspace';
import SocialAnalyticsWorkspace from './social-studio/SocialAnalyticsWorkspace';
import { toast } from 'sonner';

interface SocialMediaStudioSectionProps {
  articles: Article[];
  globalMarkets: GlobalMarketReport[];
  comparisons: GlobalMarketComparisonReport[];
  media: MediaItem[];
  onMediaAdded: (item: MediaItem) => void;
}

type StudioTab = 'overview' | 'creator' | 'publishing' | 'calendar' | 'analytics';

export default function SocialMediaStudioSection({
  articles,
  globalMarkets,
  comparisons,
  media,
  onMediaAdded,
}: SocialMediaStudioSectionProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('overview');
  const [overview, setOverview] = useState<SocialConnectionsOverview | null>(null);
  const [posts, setPosts] = useState<SocialPostRecord[]>([]);
  const [logs, setLogs] = useState<SocialPublishLog[]>([]);
  const [analytics, setAnalytics] = useState<SocialAnalyticsOverview | null>(null);
  const [serverSources, setServerSources] = useState<SocialSourceItem[]>([]);
  const [editingPost, setEditingPost] = useState<SocialPostRecord | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAllStudioData = useCallback(async () => {
    try {
      const [connRes, postsRes, analyticsRes, sourcesRes] = await Promise.all([
        fetchSocialConnections(),
        fetchSocialPosts(),
        fetchSocialAnalytics(),
        fetchSocialSources().catch(() => ({ sources: [] })),
      ]);
      setOverview(connRes);
      setPosts(postsRes.posts || []);
      setLogs(postsRes.logs || []);
      setAnalytics(analyticsRes);
      if (Array.isArray(sourcesRes.sources) && sourcesRes.sources.length > 0) {
        setServerSources(sourcesRes.sources);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load Social Media Studio data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllStudioData();
  }, [loadAllStudioData]);

  // Merge live CMS props with server source index so newly created/edited drafts appear immediately
  const combinedSources = useMemo(() => {
    const localItems = buildLocalSourceCatalog({ articles, globalMarkets, comparisons });
    const map = new Map<string, SocialSourceItem>();
    for (const s of serverSources) {
      map.set(`${s.sourceType}:${s.id}`, s);
    }
    for (const s of localItems) {
      map.set(`${s.sourceType}:${s.id}`, s);
    }
    return Array.from(map.values());
  }, [articles, globalMarkets, comparisons, serverSources]);

  const subTabs: Array<{ id: StudioTab; label: string; icon: React.ReactNode; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutGrid size={14} /> },
    { id: 'creator', label: 'Content Creator', icon: <Sparkles size={14} /> },
    {
      id: 'publishing',
      label: 'Publishing Manager',
      icon: <Send size={14} />,
      count: posts.length || undefined,
    },
    { id: 'calendar', label: 'Calendar', icon: <Calendar size={14} /> },
    { id: 'analytics', label: 'Analytics & UTM', icon: <BarChart3 size={14} /> },
  ];

  return (
    <div className="space-y-6">
      {/* Studio Sub-Navigation Header */}
      <div className="bg-white border border-[#E5E0D8] rounded-md p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded bg-[#10243A] text-[#C9A45C] flex items-center justify-center shrink-0">
            <Share2 size={18} />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-serif font-semibold text-[#10243A]">
              Social Media Studio
            </h1>
            <p className="text-xs text-[#5C5A55]">
              Gemini AI drafting &amp; manual publishing for Facebook and LinkedIn
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {subTabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#10243A] text-white'
                    : 'bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#E5E0D8] text-[#141413]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#C9A45C]' : 'text-[#5C5A55]'
                    }`}
                  >
                    ({t.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-[#E5E0D8] rounded-md p-8 text-center text-xs text-[#5C5A55]">
          Loading Social Media Studio workspace...
        </div>
      ) : (
        <>
          {activeTab === 'overview' && (
            <SocialOverviewWorkspace
              overview={overview}
              posts={posts}
              logs={logs}
              analytics={analytics}
              onRefresh={loadAllStudioData}
              onOpenTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'creator' && (
            <SocialContentCreatorWorkspace
              key={editingPost?.id || 'new-post'}
              sources={combinedSources}
              media={media}
              geminiConfigured={Boolean(overview?.envStatus.geminiConfigured)}
              editingPost={editingPost}
              onMediaAdded={onMediaAdded}
              onPostSaved={async (saved, openQueue) => {
                await loadAllStudioData();
                if (openQueue) {
                  setEditingPost(null);
                  setActiveTab('publishing');
                } else {
                  setEditingPost(saved);
                }
              }}
              onClearEditing={() => setEditingPost(null)}
            />
          )}

          {activeTab === 'publishing' && (
            <SocialPublishingWorkspace
              posts={posts}
              logs={logs}
              onEditInCreator={(post) => {
                setEditingPost(post);
                setActiveTab('creator');
              }}
              onRefresh={loadAllStudioData}
            />
          )}

          {activeTab === 'calendar' && (
            <SocialCalendarWorkspace
              posts={posts}
              onInspectAndEdit={(post) => {
                setEditingPost(post);
                setActiveTab('creator');
              }}
              onReschedule={async (post, newIso, timezone) => {
                await scheduleSocialPost(post.id, {
                  approved: true,
                  scheduledFor: newIso,
                  timezone,
                });
                toast.success('Planned share date updated.');
                await loadAllStudioData();
              }}
              onUpdateStatus={async (postId, status) => {
                await updateSocialPostStatus(postId, status);
                toast.success('Post status updated.');
                await loadAllStudioData();
              }}
              onCancelSchedule={async (postId) => {
                await cancelScheduledSocialPost(postId);
                toast.success('Post marked cancelled.');
                await loadAllStudioData();
              }}
            />
          )}

          {activeTab === 'analytics' && (
            <SocialAnalyticsWorkspace analytics={analytics} onRefresh={loadAllStudioData} />
          )}
        </>
      )}
    </div>
  );
}
