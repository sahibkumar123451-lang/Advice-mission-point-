import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import type { AuthAuditLogEntry } from '../../types/coaching';

interface AdminSecurityTabProps {
  authToken: string;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
  onSignOut: () => void;
}

export function AdminSecurityTab({
  authToken,
  onStatusMessage,
  onErrorMessage,
  onSignOut,
}: AdminSecurityTabProps) {
  const [logs, setLogs] = useState<AuthAuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showCurr, setShowCurr] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConf, setShowConf] = useState(false);
  const [updatingPasscode, setUpdatingPasscode] = useState(false);

  const isCloudOnly = authToken === 'cloud-session';

  const loadAuditLogs = useCallback(async () => {
    setLoadingLogs(true);
    if (isCloudOnly) {
      setLogs([]);
      setLoadingLogs(false);
      return;
    }
    try {
      const res = await fetch('/api/admin/dashboard-stats', {
        headers: { 'x-admin-token': authToken },
      });
      if (res.ok) {
        const body = (await res.json()) as { auditLogs?: AuthAuditLogEntry[] };
        setLogs(Array.isArray(body.auditLogs) ? body.auditLogs : []);
      }
    } catch {
      // Optional offline fallback
    } finally {
      setLoadingLogs(false);
    }
  }, [authToken, isCloudOnly]);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  async function handleUpdateAdminPasscode(e: FormEvent) {
    e.preventDefault();
    if (isCloudOnly) {
      onErrorMessage('Admin passcode updates require the backend server connection.');
      return;
    }
    if (newPasscode.length < 6) {
      onErrorMessage('New admin passcode must be at least 6 characters.');
      return;
    }
    if (newPasscode !== confirmPasscode) {
      onErrorMessage('New passcode and confirm passcode do not match.');
      return;
    }

    setUpdatingPasscode(true);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': authToken,
        },
        body: JSON.stringify({
          currentPasscode,
          newPasscode,
        }),
      });
      const body = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        onErrorMessage(body.error || 'Could not update admin passcode.');
        return;
      }
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      onStatusMessage(
        body.message || 'Admin passcode updated securely. Other admin sessions were signed out.',
      );
      void loadAuditLogs();
    } catch {
      onErrorMessage('Unable to update admin passcode right now.');
    } finally {
      setUpdatingPasscode(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Admin Passcode Management */}
      <form
        onSubmit={handleUpdateAdminPasscode}
        className="p-5 rounded-xl bg-[#0D2038] border border-sky-500/25 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-400" />
              <span>Change Admin Passcode</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Stored salted and scrypt-hashed on the server. Other active admin sessions will be signed out.
            </p>
          </div>
          {isCloudOnly && (
            <span className="px-2.5 py-1 rounded bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-amber-300">
              Google Cloud Session
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label htmlFor="admin-curr-pass" className="block text-xs font-semibold text-slate-300 mb-1">
              Current Passcode
            </label>
            <div className="relative">
              <input
                id="admin-curr-pass"
                type={showCurr ? 'text' : 'password'}
                value={currentPasscode}
                onChange={(e) => setCurrentPasscode(e.target.value)}
                disabled={isCloudOnly}
                required
                className="w-full px-3 py-2 pr-9 text-sm bg-[#071426] border border-sky-500/25 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowCurr((v) => !v)}
                aria-label="Toggle current passcode visibility"
                className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-white absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showCurr ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="admin-new-pass" className="block text-xs font-semibold text-slate-300 mb-1">
              New Passcode (min 6 chars)
            </label>
            <div className="relative">
              <input
                id="admin-new-pass"
                type={showNew ? 'text' : 'password'}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                minLength={6}
                disabled={isCloudOnly}
                required
                className="w-full px-3 py-2 pr-9 text-sm bg-[#071426] border border-sky-500/25 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label="Toggle new passcode visibility"
                className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-white absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="admin-conf-pass" className="block text-xs font-semibold text-slate-300 mb-1">
              Confirm New Passcode
            </label>
            <div className="relative">
              <input
                id="admin-conf-pass"
                type={showConf ? 'text' : 'password'}
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                minLength={6}
                disabled={isCloudOnly}
                required
                className="w-full px-3 py-2 pr-9 text-sm bg-[#071426] border border-sky-500/25 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowConf((v) => !v)}
                aria-label="Toggle confirm passcode visibility"
                className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-white absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showConf ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-300 border border-rose-500/35 hover:bg-rose-950/40 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out Admin Session</span>
          </button>

          <button
            type="submit"
            disabled={updatingPasscode || isCloudOnly}
            className="px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            {updatingPasscode ? 'Updating...' : 'Save New Admin Passcode'}
          </button>
        </div>
      </form>

      {/* Active Security Protections Summary */}
      <div className="p-4 rounded-xl bg-[#0D2038]/80 border border-sky-500/20 space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Active Security Architecture</span>
        </h4>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>All Login Passwords, Security Passwords &amp; 4 Question Answers use salted scrypt hashing.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Brute-force rate limiting &amp; temporary lockouts on Admin login, Student login, and Recovery steps.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Monotonic backend lock generates strict unique Student IDs (`ACC-YYYY-0001`).</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Self-service password resets revoke all old sessions and require fresh login without auto-login.</span>
          </li>
        </ul>
      </div>

      {/* Audit Logs */}
      <div className="p-5 rounded-xl bg-[#0D2038] border border-sky-500/20 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-400" />
            <span>Authentication &amp; Recovery Audit Logs</span>
          </h3>
          <button
            type="button"
            onClick={() => void loadAuditLogs()}
            disabled={loadingLogs || isCloudOnly}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/25 bg-[#071426] text-xs font-semibold text-sky-300 hover:bg-[#173453] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
            <span>Refresh Logs</span>
          </button>
        </div>

        {isCloudOnly ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Audit logs are stored on the backend server and become visible when logged into the server API.
          </p>
        ) : logs.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No authentication events logged yet.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-sky-500/15 border border-sky-500/15 rounded-lg bg-[#071426]">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-start gap-2 min-w-0">
                  {entry.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-white">{entry.eventType}</span>
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] uppercase">
                        {entry.actorRole}
                      </span>
                      {entry.actorId && (
                        <span className="font-mono text-[11px] text-amber-300">{entry.actorId}</span>
                      )}
                      {entry.identifierMasked && (
                        <span className="font-mono text-[11px] text-slate-400">
                          ({entry.identifierMasked})
                        </span>
                      )}
                    </div>
                    {entry.detail && (
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{entry.detail}</p>
                    )}
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                  {new Date(entry.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
