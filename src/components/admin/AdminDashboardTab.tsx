import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileText,
  Film,
  KeyRound,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import type {
  AdminDashboardStats,
  AuthAuditLogEntry,
  PasswordResetRequest,
  SiteData,
} from '../../types/coaching';

export type AdminMainSection =
  | 'dashboard'
  | 'students'
  | 'content'
  | 'notes'
  | 'media'
  | 'settings'
  | 'security';

interface AdminDashboardTabProps {
  authToken: string;
  siteData: SiteData | null;
  onNavigateSection: (section: AdminMainSection) => void;
}

export function AdminDashboardTab({
  authToken,
  siteData,
  onNavigateSection,
}: AdminDashboardTabProps) {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [recentRequests, setRecentRequests] = useState<PasswordResetRequest[]>([]);
  const [recentLogs, setRecentLogs] = useState<AuthAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [cloudNote, setCloudNote] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setCloudNote(null);
    if (authToken === 'cloud-session') {
      setStats({
        totalStudents: 0,
        activeStudents: 0,
        suspendedStudents: 0,
        securitySetupCompletedCount: 0,
        pendingRecoveryRequests: 0,
        totalRecoveryRequests: 0,
        recentRegistrationsCount: 0,
        failedAuthAlertsCount: 0,
      });
      setCloudNote('Student account telemetry runs when connected to the backend server.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/admin/dashboard-stats', {
        headers: { 'x-admin-token': authToken },
      });
      if (res.ok) {
        const body = (await res.json()) as {
          stats?: AdminDashboardStats;
          recoveryRequests?: PasswordResetRequest[];
          auditLogs?: AuthAuditLogEntry[];
        };
        if (body.stats) setStats(body.stats);
        if (Array.isArray(body.recoveryRequests)) {
          setRecentRequests(body.recoveryRequests.filter((r) => r.status === 'pending').slice(0, 4));
        }
        if (Array.isArray(body.auditLogs)) {
          setRecentLogs(body.auditLogs.slice(0, 6));
        }
      }
    } catch {
      setCloudNote('Backend stats are temporarily unavailable offline.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const notesCount = siteData?.learningHub?.length || 0;
  const mediaCount = siteData?.gallery?.length || 0;
  const updatesCount = siteData?.dailyUpdates?.length || 0;
  const feedbackCount = siteData?.feedbacks?.length || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Overview & Live Telemetry</h3>
          <p className="text-xs text-slate-400">
            Student accounts, security posture, recovery queue, and study content counts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/30 bg-[#0D2038] text-xs font-semibold text-sky-300 hover:bg-[#173453] disabled:opacity-50 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Stats</span>
        </button>
      </div>

      {cloudNote && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
          {cloudNote}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-[#0D2038] border border-sky-500/20 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Students</span>
            <Users className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {stats?.totalStudents ?? '—'}
          </p>
          <p className="text-[11px] text-emerald-400 tabular-nums">
            +{stats?.recentRegistrationsCount ?? 0} in last 7 days
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#0D2038] border border-sky-500/20 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active / Suspended</span>
            <UserCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-400 tabular-nums">
              {stats?.activeStudents ?? '—'}
            </span>
            <span className="text-xs text-slate-500">/</span>
            <span className="text-lg font-bold text-rose-400 tabular-nums inline-flex items-center gap-1">
              <UserX className="w-3.5 h-3.5" />
              {stats?.suspendedStudents ?? 0}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Student account access state</p>
        </div>

        <div className="p-4 rounded-xl bg-[#0D2038] border border-sky-500/20 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Security Setup</span>
            <ShieldCheck className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {stats?.securitySetupCompletedCount ?? 0}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {stats?.totalStudents ?? 0}
            </span>
          </p>
          <p className="text-[11px] text-slate-400">4-Question recovery configured</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection('students')}
          className="text-left p-4 rounded-xl bg-[#0D2038] border border-amber-500/35 hover:border-amber-400 transition-colors space-y-1.5 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-amber-300">
            <span>Pending Recovery</span>
            <KeyRound className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {stats?.pendingRecoveryRequests ?? 0}
          </p>
          <p className="text-[11px] text-amber-200/80">
            {(stats?.failedAuthAlertsCount ?? 0) > 0
              ? `${stats?.failedAuthAlertsCount} failed auth alerts (24h)`
              : 'Click to open Students & Queue'}
          </p>
        </button>
      </div>

      {/* Content Counts + Quick Navigation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[#0D2038]/80 border border-sky-500/20 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
            Published Coaching Library
          </h4>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateSection('notes')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Notes &amp; PDFs</span>
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">{notesCount}</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('media')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Photos &amp; Videos</span>
                <Film className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">{mediaCount}</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('content')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Daily Updates</span>
                <FileText className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">{updatesCount}</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('settings')}
              className="p-3 rounded-lg bg-[#071426] border border-sky-500/20 hover:border-sky-400 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>User Feedback</span>
                <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">{feedbackCount}</p>
            </button>
          </div>
        </div>

        {/* Pending Recovery Queue & Recent Security Alerts */}
        <div className="p-4 rounded-xl bg-[#0D2038]/80 border border-sky-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Recent Activity &amp; Recovery Queue
            </h4>
            <button
              type="button"
              onClick={() => onNavigateSection('security')}
              className="text-[11px] font-semibold text-sky-400 hover:underline cursor-pointer"
            >
              Full Security Logs →
            </button>
          </div>

          {recentRequests.length > 0 ? (
            <div className="space-y-2">
              {recentRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-2.5 rounded-lg bg-[#071426] border border-amber-500/30 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {req.studentName || req.studentId || req.mobile || 'Student Request'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {req.requestType === 'security_recovery'
                        ? 'Forgot Security Details'
                        : 'Password Reset Request'}{' '}
                      · {req.mobile || req.email || req.studentId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('students')}
                    className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 font-semibold shrink-0 hover:bg-amber-500/30 cursor-pointer"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          ) : recentLogs.length > 0 ? (
            <div className="space-y-1.5">
              {recentLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="px-3 py-2 rounded-lg bg-[#071426] border border-sky-500/15 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {log.success ? (
                      <UserPlus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    )}
                    <span className="text-slate-200 font-medium truncate">{log.eventType}</span>
                    {log.actorId && (
                      <span className="text-[11px] font-mono text-sky-400 shrink-0">
                        {log.actorId}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                    {new Date(log.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4 text-center">
              No pending recovery requests or security alerts right now.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
