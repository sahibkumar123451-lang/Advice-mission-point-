import {
  BookOpen,
  CheckCircle2,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import { formatDisplayDate } from '../../utils/coachingLogic';

export type AdminMainSection =
  | 'dashboard'
  | 'students'
  | 'updates'
  | 'notes'
  | 'media'
  | 'coaching'
  | 'feedback'
  | 'seo'
  | 'security';

interface AdminDashboardTabProps {
  siteData: SiteData | null;
  isOffline: boolean;
  refreshing: boolean;
  onRefreshData: () => Promise<void>;
  onNavigateSection: (section: AdminMainSection) => void;
}

export function AdminDashboardTab({
  siteData,
  isOffline,
  refreshing,
  onRefreshData,
  onNavigateSection,
}: AdminDashboardTabProps) {
  const learningHub = siteData?.learningHub || [];
  const gallery = siteData?.gallery || [];
  const dailyUpdates = siteData?.dailyUpdates || [];
  const feedbacks = siteData?.feedbacks || [];
  const students = siteData?.students || [];

  const publishedNotesCount = learningHub.filter((item) => item.published).length;
  const publishedMediaCount = gallery.filter((item) => item.published).length;
  const publishedUpdatesCount = dailyUpdates.filter((item) => item.published).length;
  const approvedFeedbackCount = feedbacks.filter((fb) => fb.approvedForPublic).length;

  const avgRating =
    feedbacks.length > 0
      ? (
          feedbacks.reduce((sum, fb) => sum + (Number(fb.rating) || 0), 0) /
          feedbacks.length
        ).toFixed(1)
      : '—';

  const latestNotices = dailyUpdates.slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Coaching Overview</h3>
          <p className="text-xs text-slate-400">
            Manage study notes, gallery media, daily notices, coaching details, and live PWA updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefreshData()}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/30 bg-[#0D2038] text-xs font-semibold text-sky-300 hover:bg-[#173453] disabled:opacity-50 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh Cloud Data'}</span>
        </button>
      </div>

      {/* Live Content KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onNavigateSection('students')}
          className="text-left p-4 rounded-xl bg-[#0D2038] border border-cyan-500/30 hover:border-cyan-400/70 transition-colors space-y-1.5 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Students</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{students.length}</p>
          <p className="text-[11px] text-cyan-300">
            Classes 6th–12th
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('notes')}
          className="text-left p-4 rounded-xl bg-[#0D2038] border border-sky-500/20 hover:border-sky-400/60 transition-colors space-y-1.5 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Notes &amp; PDFs</span>
            <BookOpen className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{learningHub.length}</p>
          <p className="text-[11px] text-emerald-400 tabular-nums">
            {publishedNotesCount} published live
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('media')}
          className="text-left p-4 rounded-xl bg-[#0D2038] border border-sky-500/20 hover:border-sky-400/60 transition-colors space-y-1.5 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Photos &amp; Videos</span>
            <Film className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{gallery.length}</p>
          <p className="text-[11px] text-emerald-400 tabular-nums">
            {publishedMediaCount} visible on site
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('updates')}
          className="text-left p-4 rounded-xl bg-[#0D2038] border border-sky-500/20 hover:border-sky-400/60 transition-colors space-y-1.5 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Daily Updates</span>
            <FileText className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{dailyUpdates.length}</p>
          <p className="text-[11px] text-emerald-400 tabular-nums">
            {publishedUpdatesCount} active notices
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('feedback')}
          className="text-left p-4 rounded-xl bg-[#0D2038] border border-sky-500/20 hover:border-sky-400/60 transition-colors space-y-1.5 cursor-pointer col-span-2 lg:col-span-1"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Feedback &amp; Ratings</span>
            <MessageSquare className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tabular-nums">{feedbacks.length}</span>
            <span className="text-xs font-semibold text-amber-300 inline-flex items-center gap-0.5 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {avgRating}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {approvedFeedbackCount} approved for public
          </p>
        </button>
      </div>

      {/* Quick Actions & Live Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[#0D2038]/80 border border-sky-500/20 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
            Quick Management Actions
          </h4>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateSection('students')}
              className="p-3 rounded-lg bg-[#071426] border border-cyan-500/25 hover:border-cyan-400 text-left cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Students List</span>
                <Users className="w-3.5 h-3.5 text-cyan-400" />
              </div>
              <p className="text-[11px] text-slate-400">{students.length} enrolled profiles</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('updates')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Post Notice</span>
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-[11px] text-slate-400">Add a live daily announcement</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('notes')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Upload Notes / PDF</span>
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-[11px] text-slate-400">Chapter guides &amp; study sheets</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('media')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Gallery &amp; Videos</span>
                <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-[11px] text-slate-400">Photos, lectures &amp; captions</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('coaching')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Coaching &amp; Teacher</span>
                <UserCheck className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-[11px] text-slate-400">Details, links &amp; hero media</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('seo')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>SEO &amp; App Info</span>
                <Settings className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-[11px] text-slate-400">Version, Typing Assets &amp; SEO</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('security')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Security &amp; Backup</span>
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="text-[11px] text-slate-400">Passcode &amp; JSON backup</p>
            </button>
          </div>
        </div>

        {/* Institute Status & Recent Daily Updates */}
        <div className="p-4 rounded-xl bg-[#0D2038]/80 border border-sky-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>Live PWA &amp; Recent Notices</span>
            </h4>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                isOffline ? 'text-amber-300' : 'text-emerald-400'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isOffline ? 'Offline Mode' : 'Firestore Live'}</span>
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#071426] border border-sky-500/15 text-xs space-y-1">
            <p className="font-bold text-white truncate">
              {siteData?.coaching?.name || 'Advice Coaching Classes'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {siteData?.teacher?.name || 'Surendra Sir'} ·{' '}
              {siteData?.coaching?.address || 'Ramauli, Darbhanga, Bihar'}
            </p>
          </div>

          {latestNotices.length > 0 ? (
            <div className="space-y-1.5">
              {latestNotices.map((notice) => (
                <div
                  key={notice.id}
                  className="px-3 py-2 rounded-lg bg-[#071426] border border-sky-500/15 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-100 truncate">{notice.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {formatDisplayDate(notice.date)} ·{' '}
                      {notice.published ? 'Published' : 'Draft'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('updates')}
                    className="px-2.5 py-1 rounded bg-sky-500/15 text-sky-300 text-[11px] font-semibold shrink-0 hover:bg-sky-500/25 cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4 text-center">
              No daily updates created yet. Click &ldquo;Post Notice&rdquo; to publish one live.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

