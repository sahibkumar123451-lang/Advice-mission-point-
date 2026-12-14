import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import type { PasswordResetRequest, StudentProfile } from '../../types/coaching';
import { CLASS_LEVEL_OPTIONS } from '../../utils/coachingLogic';
import { getAvatarPreset } from '../../utils/studentProfile';

interface AdminStudentsTabProps {
  authToken: string;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#060E1F] border border-sky-500/25 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-300 mb-1';

type StudentFilterMode = 'all' | 'active' | 'suspended' | 'security-pending';

interface ConfirmActionState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

export function AdminStudentsTab({
  authToken,
  onStatusMessage,
  onErrorMessage,
}: AdminStudentsTabProps) {
  const isCloudOnly = authToken === 'cloud-session';

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<StudentFilterMode>('all');

  // Create student form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [classLevel, setClassLevel] = useState('Class 12');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  // Profile details drawer
  const [viewingStudentId, setViewingStudentId] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editClassLevel, setEditClassLevel] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editStudentId, setEditStudentId] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editBlockedReason, setEditBlockedReason] = useState('');

  // Inline reset password state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  // Recovery request action temp password state
  const [reqActionTargetId, setReqActionTargetId] = useState<string | null>(null);
  const [reqTempPassword, setReqTempPassword] = useState('');

  // Confirmation dialog state
  const [confirmState, setConfirmState] = useState<ConfirmActionState | null>(null);

  const loadStudents = useCallback(async () => {
    if (!authToken || isCloudOnly) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/students', {
        headers: { 'x-admin-token': authToken },
      });
      const body = (await res.json().catch(() => ({}))) as {
        students?: StudentProfile[];
        passwordResetRequests?: PasswordResetRequest[];
        error?: string;
      };
      if (!res.ok) {
        onErrorMessage(body.error || 'Failed to load student accounts.');
        return;
      }
      setStudents(body.students || []);
      setResetRequests(body.passwordResetRequests || []);
    } catch {
      onErrorMessage('Unable to reach server to load students.');
    } finally {
      setLoading(false);
    }
  }, [authToken, isCloudOnly, onErrorMessage]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const handleCreateStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (isCloudOnly) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': authToken,
        },
        body: JSON.stringify({
          name,
          classLevel,
          mobile,
          email: email.trim() || undefined,
          studentId: studentId.trim() || undefined,
          password: initialPassword,
          isActive: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        student?: StudentProfile;
        error?: string;
      };
      if (!res.ok || !body.student) {
        onErrorMessage(body.error || 'Could not create student account.');
        return;
      }
      setStudents((prev) => [body.student!, ...prev]);
      setName('');
      setMobile('');
      setEmail('');
      setStudentId('');
      setInitialPassword('');
      setShowCreateForm(false);
      onStatusMessage(
        `Created student account for ${body.student.name} (${body.student.studentId}).`,
      );
    } catch {
      onErrorMessage('Network error while creating student account.');
    } finally {
      setBusy(false);
    }
  };

  const beginEdit = (s: StudentProfile) => {
    setEditingId(s.id);
    setEditName(s.name);
    setEditClassLevel(s.classLevel);
    setEditMobile(s.mobile);
    setEditEmail(s.email || '');
    setEditStudentId(s.studentId);
    setEditActive(s.isActive);
    setEditBlockedReason(s.blockedReason || '');
  };

  const handleSaveEdit = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': authToken,
        },
        body: JSON.stringify({
          name: editName,
          classLevel: editClassLevel,
          mobile: editMobile,
          email: editEmail,
          studentId: editStudentId,
          isActive: editActive,
          blockedReason: editActive ? '' : editBlockedReason,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        student?: StudentProfile;
        error?: string;
      };
      if (!res.ok || !body.student) {
        onErrorMessage(body.error || 'Failed to update student profile.');
        return;
      }
      setStudents((prev) => prev.map((s) => (s.id === id ? body.student! : s)));
      setEditingId(null);
      onStatusMessage(`Updated ${body.student.name} (${body.student.studentId}).`);
    } catch {
      onErrorMessage('Network error updating student.');
    } finally {
      setBusy(false);
    }
  };

  const toggleStudentActiveConfirmed = (student: StudentProfile) => {
    const nextActive = !student.isActive;
    setConfirmState({
      title: nextActive ? 'Reactivate Student Account?' : 'Suspend Student Account?',
      message: nextActive
        ? `Allow ${student.name} (${student.studentId}) to sign in again?`
        : `Suspending ${student.name} (${student.studentId}) will immediately revoke their active sessions.`,
      confirmLabel: nextActive ? 'Reactivate Account' : 'Suspend Account',
      danger: !nextActive,
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch(`/api/admin/students/${encodeURIComponent(student.id)}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'x-admin-token': authToken,
            },
            body: JSON.stringify({ isActive: nextActive }),
          });
          const body = (await res.json().catch(() => ({}))) as {
            student?: StudentProfile;
            error?: string;
          };
          if (!res.ok || !body.student) {
            onErrorMessage(body.error || 'Failed to change student status.');
            return;
          }
          setStudents((prev) => prev.map((s) => (s.id === student.id ? body.student! : s)));
          onStatusMessage(
            `${body.student.name} (${body.student.studentId}) is now ${body.student.isActive ? 'Active' : 'Suspended'}.`,
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleResetPassword = async (id: string) => {
    if (!resetPasswordValue || resetPasswordValue.length < 6) {
      onErrorMessage('New password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(id)}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': authToken,
        },
        body: JSON.stringify({ newPassword: resetPasswordValue }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        student?: StudentProfile;
        error?: string;
      };
      if (!res.ok || !body.student) {
        onErrorMessage(body.error || 'Failed to reset student password.');
        return;
      }
      setResetTargetId(null);
      setResetPasswordValue('');
      await loadStudents();
      onStatusMessage(
        `Login password reset for ${body.student.name} (${body.student.studentId}). Old sessions revoked.`,
      );
    } catch {
      onErrorMessage('Network error resetting student password.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSecurityConfirmed = (student: StudentProfile) => {
    setConfirmState({
      title: 'Reset Student Security Setup?',
      message: `This clears ${student.name}'s saved Security Password and 4 Security Questions so they can create new ones on their next login.`,
      confirmLabel: 'Reset Security Setup',
      danger: true,
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch(
            `/api/admin/students/${encodeURIComponent(student.id)}/reset-security`,
            {
              method: 'POST',
              headers: { 'x-admin-token': authToken },
            },
          );
          const body = (await res.json().catch(() => ({}))) as {
            student?: StudentProfile;
            error?: string;
          };
          if (!res.ok || !body.student) {
            onErrorMessage(body.error || 'Could not reset student security setup.');
            return;
          }
          setStudents((prev) => prev.map((s) => (s.id === student.id ? body.student! : s)));
          onStatusMessage(
            `Security Setup cleared for ${body.student.name} (${body.student.studentId}).`,
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleDeleteStudentConfirmed = (student: StudentProfile) => {
    setConfirmState({
      title: 'Permanently Delete Student?',
      message: `Delete ${student.name} (${student.studentId}) and all their private saved notes? Their Student ID will never be reused.`,
      confirmLabel: 'Delete Permanently',
      danger: true,
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch(`/api/admin/students/${encodeURIComponent(student.id)}`, {
            method: 'DELETE',
            headers: { 'x-admin-token': authToken },
          });
          if (!res.ok) {
            onErrorMessage('Could not delete student account.');
            return;
          }
          setStudents((prev) => prev.filter((s) => s.id !== student.id));
          if (viewingStudentId === student.id) setViewingStudentId(null);
          onStatusMessage(`Deleted student account ${student.studentId}.`);
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleRecoveryAction = async (
    reqItem: PasswordResetRequest,
    action: 'approve' | 'reject' | 'complete' | 'reset-password' | 'reset-security',
    tempPassword?: string,
  ) => {
    if (action === 'reset-password' && (!tempPassword || tempPassword.length < 6)) {
      onErrorMessage('Temporary password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/recovery-requests/${encodeURIComponent(reqItem.id)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-token': authToken,
          },
          body: JSON.stringify({ action, tempPassword }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onErrorMessage(body.error || 'Could not process recovery request.');
        return;
      }
      setReqActionTargetId(null);
      setReqTempPassword('');
      await loadStudents();
      onStatusMessage(`Recovery request for ${reqItem.studentId} updated (${action}).`);
    } catch {
      onErrorMessage('Network error updating recovery request.');
    } finally {
      setBusy(false);
    }
  };

  if (isCloudOnly) {
    return (
      <div className="p-5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-sm flex items-start gap-3">
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
        <div>
          <p className="font-bold">Live Server Session Required for Student Management</p>
          <p className="text-xs text-amber-200/80 mt-1">
            You unlocked Admin via Google Cloud fallback. Sign out and sign in with your Admin
            Passcode while connected to the server to manage student accounts and recovery requests.
          </p>
        </div>
      </div>
    );
  }

  const pendingOrApprovedRequests = resetRequests.filter(
    (r) => r.status === 'pending' || r.status === 'approved',
  );
  const q = searchQuery.trim().toLowerCase();
  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      s.mobile.includes(q) ||
      (s.email && s.email.toLowerCase().includes(q)) ||
      s.classLevel.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filterMode === 'active') return s.isActive;
    if (filterMode === 'suspended') return !s.isActive;
    if (filterMode === 'security-pending') return !s.securitySetupCompleted;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-sky-400" />
            <span>Student Directory &amp; Recovery Queue</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage registered student accounts, security resets, and recovery requests. Passwords
            and security answers are encrypted and never readable.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{showCreateForm ? 'Close Form' : 'Add Student'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadStudents()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-500/25 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Pending Account Recovery & Password Reset Requests */}
      {pendingOrApprovedRequests.length > 0 && (
        <div className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-amber-200 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400" />
              <span>Account Recovery Requests ({pendingOrApprovedRequests.length})</span>
            </h4>
          </div>

          <div className="space-y-2.5">
            {pendingOrApprovedRequests.map((reqItem) => {
              const matchedStudent = students.find(
                (s) =>
                  (reqItem.studentDocId && s.id === reqItem.studentDocId) ||
                  (reqItem.mobile && s.mobile === reqItem.mobile) ||
                  s.studentId.toLowerCase() === reqItem.studentId.toLowerCase(),
              );
              const isGivingTemp = reqActionTargetId === reqItem.id;

              return (
                <div
                  key={reqItem.id}
                  className="p-3.5 rounded-xl bg-[#071426] border border-amber-500/30 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">
                          {reqItem.studentName || 'Unmatched Account'}
                        </span>
                        <span className="font-mono text-sky-300">{reqItem.studentId}</span>
                        <span className="text-amber-300 font-semibold">
                          {reqItem.requestType === 'security_recovery'
                            ? 'Security Recovery'
                            : 'Password Reset'}
                        </span>
                        <span className="text-slate-400 uppercase">{reqItem.status}</span>
                      </div>
                      <p className="text-slate-300">
                        {reqItem.mobile ? `Mobile: ${reqItem.mobile}` : ''}
                        {reqItem.email ? ` · Email: ${reqItem.email}` : ''}
                        {' · '}
                        Requested: {new Date(reqItem.requestedAt).toLocaleString()}
                      </p>
                      {reqItem.note && (
                        <p className="text-slate-400 italic">&ldquo;{reqItem.note}&rdquo;</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {matchedStudent && (
                        <button
                          type="button"
                          onClick={() => {
                            setReqActionTargetId(isGivingTemp ? null : reqItem.id);
                            setReqTempPassword('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                        >
                          Set Temp Password
                        </button>
                      )}
                      {matchedStudent && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRecoveryAction(reqItem, 'reset-security')}
                          className="px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                        >
                          Reset Security Setup
                        </button>
                      )}
                      {reqItem.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRecoveryAction(reqItem, 'approve')}
                          className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRecoveryAction(reqItem, 'complete')}
                        className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs font-semibold text-slate-200 hover:bg-zinc-800 cursor-pointer"
                      >
                        Mark Complete
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setConfirmState({
                            title: 'Reject Recovery Request?',
                            message: `Reject this recovery request for ${reqItem.studentId}?`,
                            confirmLabel: 'Reject Request',
                            danger: true,
                            onConfirm: () => handleRecoveryAction(reqItem, 'reject'),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>

                  {isGivingTemp && (
                    <div className="pt-2 border-t border-sky-500/20 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={reqTempPassword}
                        onChange={(e) => setReqTempPassword(e.target.value)}
                        placeholder="Enter temporary Login Password (min 6 chars)"
                        className={`flex-1 ${INPUT_CLASS}`}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleRecoveryAction(reqItem, 'reset-password', reqTempPassword)
                        }
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer shrink-0"
                      >
                        Apply Temp Password &amp; Complete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Create New Student Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateStudent}
          className="p-4 sm:p-5 rounded-2xl border border-sky-500/25 bg-[#071426] space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-sky-400" />
              <span>Create Student Account Manually</span>
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className={LABEL_CLASS}>Full Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rahul Kumar"
                className={INPUT_CLASS}
                required
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Class *</label>
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className={INPUT_CLASS}
              >
                {CLASS_LEVEL_OPTIONS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLASS}>Mobile Number *</label>
              <input
                type="tel"
                inputMode="numeric"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile number"
                className={INPUT_CLASS}
                required
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Email Address (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@gmail.com"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Student ID (Auto if blank)</label>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="ACC-2026-0001"
                className={`${INPUT_CLASS} uppercase`}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Initial Password (min 6 chars) *</label>
              <div className="relative">
                <input
                  type={showCreatePassword ? 'text' : 'password'}
                  value={initialPassword}
                  onChange={(e) => setInitialPassword(e.target.value)}
                  placeholder="Initial login password"
                  className={`${INPUT_CLASS} pr-10`}
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((p) => !p)}
                  aria-label="Toggle password visibility"
                  className="w-8 h-8 inline-flex items-center justify-center rounded text-slate-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 rounded-lg border border-sky-500/25 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Student Account</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Status Filters */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${students.length})` },
                { id: 'active', label: `Active (${students.filter((s) => s.isActive).length})` },
                {
                  id: 'suspended',
                  label: `Suspended (${students.filter((s) => !s.isActive).length})`,
                },
                {
                  id: 'security-pending',
                  label: `Setup Pending (${students.filter((s) => !s.securitySetupCompleted).length})`,
                },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilterMode(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  filterMode === btn.id
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-[#071426] text-slate-300 border-sky-500/20 hover:border-sky-400/50'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Name, ID, Mobile, Email..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-sky-500/20 bg-[#071426] text-sm text-slate-400">
            {students.length === 0
              ? 'No student accounts found yet.'
              : 'No student matches your search or filter.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredStudents.map((s) => {
              const avatar = getAvatarPreset(s.avatarId);
              const isEditing = editingId === s.id;
              const isResetting = resetTargetId === s.id;
              const isViewing = viewingStudentId === s.id;

              return (
                <div
                  key={s.id}
                  className="p-4 rounded-2xl border border-sky-500/20 bg-[#071426] space-y-3"
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div>
                        <label className={LABEL_CLASS}>Name</label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Class</label>
                        <select
                          value={editClassLevel}
                          onChange={(e) => setEditClassLevel(e.target.value)}
                          className={INPUT_CLASS}
                        >
                          {CLASS_LEVEL_OPTIONS.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Mobile</label>
                        <input
                          type="tel"
                          value={editMobile}
                          onChange={(e) => setEditMobile(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Email</label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Student ID</label>
                        <input
                          type="text"
                          value={editStudentId}
                          onChange={(e) => setEditStudentId(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      {!editActive && (
                        <div>
                          <label className={LABEL_CLASS}>Suspension Reason (Optional)</label>
                          <input
                            type="text"
                            value={editBlockedReason}
                            onChange={(e) => setEditBlockedReason(e.target.value)}
                            placeholder="Reason shown if student tries to login"
                            className={INPUT_CLASS}
                          />
                        </div>
                      )}
                      <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editActive}
                            onChange={(e) => setEditActive(e.target.checked)}
                          />
                          <span>Account Active (can login)</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg border border-sky-500/25 text-xs text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(s.id)}
                            disabled={busy}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-blue-600 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save Changes</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {s.photoUrl ? (
                          <img
                            src={s.photoUrl}
                            alt={s.name}
                            className="w-11 h-11 rounded-full object-cover border border-sky-400/40 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-11 h-11 rounded-full font-bold text-base flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: avatar.bg,
                              borderColor: avatar.accent,
                              color: avatar.accent,
                            }}
                          >
                            {avatar.emoji}
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-bold text-white truncate">{s.name}</span>
                            <span className="text-xs font-mono text-sky-400 font-semibold">
                              {s.studentId}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span
                              className={`text-xs font-semibold ${
                                s.isActive ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {s.isActive ? 'Active' : 'Suspended'}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span
                              className={`text-xs font-medium ${
                                s.securitySetupCompleted ? 'text-sky-300' : 'text-amber-400'
                              }`}
                            >
                              {s.securitySetupCompleted ? 'Security Ready' : 'Setup Pending'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2">
                            <span>{s.classLevel}</span>
                            <span>· Mobile: {s.mobile}</span>
                            {s.email && (
                              <span className="inline-flex items-center gap-1">
                                · <Mail className="w-3 h-3" /> {s.email}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewingStudentId(isViewing ? null : s.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-sky-500/25 text-xs font-semibold text-sky-300 hover:bg-sky-500/10 cursor-pointer"
                        >
                          {isViewing ? 'Hide Details' : 'Details'}
                        </button>
                        <button
                          type="button"
                          onClick={() => beginEdit(s)}
                          className="px-2.5 py-1.5 rounded-lg border border-sky-500/25 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(isResetting ? null : s.id);
                            setResetPasswordValue('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 text-xs font-semibold text-blue-300 hover:bg-blue-500/20 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Reset Pwd</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetSecurityConfirmed(s)}
                          disabled={busy || !s.securitySetupCompleted}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-500/35 text-xs font-semibold text-amber-300 hover:bg-amber-500/10 disabled:opacity-40 cursor-pointer"
                          title="Clear Security Password & Questions so student can reconfigure"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Reset Security</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStudentActiveConfirmed(s)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/25 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                        >
                          {s.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5 text-amber-400" />
                              <span>Suspend</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Activate</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStudentConfirmed(s)}
                          disabled={busy}
                          className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          aria-label={`Delete ${s.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Read-only Student Profile & Security Status Drawer */}
                  {isViewing && !isEditing && (
                    <div className="pt-3 border-t border-sky-500/20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs bg-[#040D1A] p-3.5 rounded-xl">
                      <div>
                        <span className="text-slate-400 block">Registered On</span>
                        <span className="text-slate-200 font-medium">
                          {new Date(s.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Last Login</span>
                        <span className="text-slate-200 font-medium">
                          {s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleString() : 'Never'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Security Setup Status</span>
                        <span
                          className={`font-semibold ${
                            s.securitySetupCompleted ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {s.securitySetupCompleted
                            ? 'Configured (Passwords & Answers Encrypted)'
                            : 'Not Yet Completed'}
                        </span>
                      </div>
                    </div>
                  )}

                  {isResetting && (
                    <div className="pt-3 border-t border-sky-500/20 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showResetPassword ? 'text' : 'password'}
                          value={resetPasswordValue}
                          onChange={(e) => setResetPasswordValue(e.target.value)}
                          placeholder="Enter new temporary Login Password (min 6 chars)"
                          className={`${INPUT_CLASS} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetPassword((p) => !p)}
                          aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                          className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          {showResetPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleResetPassword(s.id)}
                        disabled={busy}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Apply New Password</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-sky-500/30 bg-[#0D2038] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-base font-bold text-white">{confirmState.title}</h4>
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{confirmState.message}</p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="px-3.5 py-2 rounded-lg border border-sky-500/25 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn();
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer ${
                  confirmState.danger
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
