import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  ADMIN_GOOGLE_PROOF_SENTINEL,
  changeAdminPasscodeInCloud,
  signInAdminWithGoogleForQueue,
} from '../../utils/firebaseClient';

interface AdminSecurityTabProps {
  cloudBusy: boolean;
  onPasscodeChanged: (newProofHash: string) => void;
  onSyncAllToCloud: () => Promise<void>;
  onDownloadBackup: () => void;
  onRestoreBackupFile: (file: File | undefined) => void;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
  onSignOut: () => void;
}

export function AdminSecurityTab({
  cloudBusy,
  onPasscodeChanged,
  onSyncAllToCloud,
  onDownloadBackup,
  onRestoreBackupFile,
  onStatusMessage,
  onErrorMessage,
  onSignOut,
}: AdminSecurityTabProps) {
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showCurr, setShowCurr] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConf, setShowConf] = useState(false);
  const [updatingPasscode, setUpdatingPasscode] = useState(false);
  const [syncingWithGoogle, setSyncingWithGoogle] = useState(false);

  async function handleUpdateAdminPasscode(e: FormEvent) {
    e.preventDefault();
    if (!currentPasscode.trim()) {
      onErrorMessage('Please enter your current admin passcode.');
      return;
    }
    if (newPasscode.trim().length < 6) {
      onErrorMessage('New admin passcode must be at least 6 characters.');
      return;
    }
    if (newPasscode !== confirmPasscode) {
      onErrorMessage('New passcode and confirm passcode do not match.');
      return;
    }

    setUpdatingPasscode(true);
    try {
      const result = await changeAdminPasscodeInCloud(currentPasscode, newPasscode);
      if (!result.ok || !result.newProofHash) {
        onErrorMessage(result.error || 'Could not update admin passcode.');
        return;
      }
      onPasscodeChanged(result.newProofHash);
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      onStatusMessage(
        'Admin passcode updated cleanly in Cloud Firestore. Use your new passcode next time you unlock.',
      );
    } catch {
      onErrorMessage('Unable to update admin passcode right now.');
    } finally {
      setUpdatingPasscode(false);
    }
  }

  async function handleSyncCloudPasscodeWithGoogle() {
    const targetPasscode = newPasscode.trim() || currentPasscode.trim();
    if (targetPasscode.length < 6) {
      onErrorMessage(
        'Enter your desired passcode (at least 6 characters, e.g. hariomkumar@000) in the New Passcode box first, then click Sync to Cloud.',
      );
      return;
    }
    if (newPasscode.trim() && confirmPasscode.trim() && newPasscode !== confirmPasscode) {
      onErrorMessage('New passcode and confirm passcode do not match.');
      return;
    }

    setSyncingWithGoogle(true);
    try {
      const googleRes = await signInAdminWithGoogleForQueue();
      if (!googleRes.ok) {
        onErrorMessage(googleRes.error || 'Google Admin verification failed.');
        return;
      }
      const res = await changeAdminPasscodeInCloud(ADMIN_GOOGLE_PROOF_SENTINEL, targetPasscode);
      if (!res.ok || !res.newProofHash) {
        onErrorMessage(res.error || 'Could not initialize passcode in Cloud Firestore.');
        return;
      }
      onPasscodeChanged(res.newProofHash);
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      onStatusMessage(
        'Cloud Passcode synced! Now your Admin Passcode will work across mobile, Shared App, and Cloud saves without Google login.',
      );
    } catch {
      onErrorMessage('Unable to sync Cloud Passcode right now.');
    } finally {
      setSyncingWithGoogle(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Admin Passcode Management */}
      <form
        onSubmit={handleUpdateAdminPasscode}
        className="p-5 rounded-xl bg-[#0D2038] border border-sky-500/25 space-y-4"
      >
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-sky-400" />
            <span>Change / Sync Admin Passcode</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Protected with SHA-256 verification inside Cloud Firestore Security Rules. Changes take effect immediately for Admin Panel &amp; Train AI Model across all devices.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="admin-curr-pass"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              Current Passcode
            </label>
            <div className="relative">
              <input
                id="admin-curr-pass"
                type={showCurr ? 'text' : 'password'}
                value={currentPasscode}
                onChange={(e) => setCurrentPasscode(e.target.value)}
                required
                className="w-full px-3 py-2 pr-9 text-sm bg-[#071426] border border-sky-500/25 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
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
            <label
              htmlFor="admin-new-pass"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              New Passcode (min 6 chars)
            </label>
            <div className="relative">
              <input
                id="admin-new-pass"
                type={showNew ? 'text' : 'password'}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                minLength={6}
                required
                className="w-full px-3 py-2 pr-9 text-sm bg-[#071426] border border-sky-500/25 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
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
            <label
              htmlFor="admin-conf-pass"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              Confirm New Passcode
            </label>
            <div className="relative">
              <input
                id="admin-conf-pass"
                type={showConf ? 'text' : 'password'}
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                minLength={6}
                required
                className="w-full px-3 py-2 pr-9 text-sm bg-[#071426] border border-sky-500/25 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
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
            <span>Lock Admin Panel</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingWithGoogle || updatingPasscode}
              onClick={() => void handleSyncCloudPasscodeWithGoogle()}
              className="px-3.5 py-2 text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {syncingWithGoogle ? 'Syncing Cloud...' : 'Initialize / Sync Cloud Passcode'}
            </button>
            <button
              type="submit"
              disabled={updatingPasscode || syncingWithGoogle}
              className="px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {updatingPasscode ? 'Updating...' : 'Save New Admin Passcode'}
            </button>
          </div>
        </div>
      </form>

      {/* Cloud Sync & JSON Backup Management */}
      <div className="p-5 rounded-xl bg-[#0D2038] border border-sky-500/20 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">Cloud Sync &amp; Local JSON Backup</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Download a full backup of your coaching library or merge data from a saved JSON file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={cloudBusy}
            onClick={() => void onSyncAllToCloud()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cloudBusy ? 'animate-spin' : ''}`} />
            <span>{cloudBusy ? 'Syncing...' : 'Sync All Data to Cloud'}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#071426] border border-sky-500/30 hover:bg-[#173453] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span>Download Backup (.json)</span>
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#071426] border border-sky-500/30 hover:bg-[#173453] rounded-lg cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            <span>Restore / Merge JSON</span>
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                onRestoreBackupFile(file);
              }}
            />
          </label>
        </div>
      </div>

      {/* Active Security Protections Summary */}
      <div className="p-4 rounded-xl bg-[#0D2038]/80 border border-sky-500/20 space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Active Security Architecture</span>
        </h4>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Direct SHA-256 passcode verification enforced by Cloud Firestore Security Rules with brute-force cooldown.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Zero hardcoded credentials — drafts, unapproved reviews, and profiles are protected.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Private visitor contact emails and student notes are owner-isolated from public reads.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Automatic local draft recovery and retry queue prevent data loss while offline.</span>
          </li>
        </ul>
      </div>
    </div>
  );
}

