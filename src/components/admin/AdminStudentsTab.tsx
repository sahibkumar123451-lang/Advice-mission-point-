import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import type { PasswordResetRequest, StudentProfile } from '../../types/coaching';
import { CLASS_LEVEL_OPTIONS } from '../../utils/coachingLogic';
import { getAvatarPreset } from '../../utils/studentAuth';

interface AdminStudentsTabProps {
  authToken: string;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#09090B] border border-zinc-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-300 mb-1';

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

  // Create student form
  const [name, setName] = useState('');
  const [classLevel, setClassLevel] = useState('Class 12');
  const [mobile, setMobile] = useState('');
  const [studentId, setStudentId] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editClassLevel, setEditClassLevel] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editStudentId, setEditStudentId] = useState('');
  const [editActive, setEditActive] = useState(true);

  // Inline reset password state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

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
      setStudentId('');
      setInitialPassword('');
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
    setEditStudentId(s.studentId);
    setEditActive(s.isActive);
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
          studentId: editStudentId,
          isActive: editActive,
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

  const handleToggleActive = async (student: StudentProfile) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(student.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': authToken,
        },
        body: JSON.stringify({ isActive: !student.isActive }),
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
        `${body.student.name} is now ${body.student.isActive ? 'Active' : 'Disabled'}.`,
      );
    } finally {
      setBusy(false);
    }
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
        `Password reset for ${body.student.name} (${body.student.studentId}). Previous sessions have been revoked.`,
      );
    } catch {
      onErrorMessage('Network error resetting student password.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStudent = async (student: StudentProfile) => {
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
      onStatusMessage(`Removed student account ${student.studentId}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleResolveRequest = async (reqItem: PasswordResetRequest) => {
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/password-requests/${encodeURIComponent(reqItem.id)}/resolve`,
        {
          method: 'POST',
          headers: { 'x-admin-token': authToken },
        },
      );
      if (res.ok) {
        await loadStudents();
        onStatusMessage(`Marked reset request for ${reqItem.studentId} as resolved.`);
      }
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
            You unlocked Admin via offline/cloud fallback. Sign out and unlock with your Admin
            Passcode while connected to the server to create or manage student accounts.
          </p>
        </div>
      </div>
    );
  }

  const pendingRequests = resetRequests.filter((r) => r.status === 'pending');
  const q = searchQuery.trim().toLowerCase();
  const filteredStudents = students.filter(
    (s) =>
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      s.mobile.includes(q) ||
      s.classLevel.toLowerCase().includes(q),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-400" />
            <span>Student Accounts &amp; Access Control</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Create student accounts manually (no public signup). Passwords are encrypted with scrypt
            and never readable.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStudents()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-xs font-semibold text-slate-200 hover:bg-zinc-800 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Pending Forgot Password Requests */}
      {pendingRequests.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-bold text-amber-200">
              Pending Password Reset Requests ({pendingRequests.length})
            </h4>
          </div>
          <div className="space-y-2">
            {pendingRequests.map((reqItem) => {
              const matchedStudent = students.find(
                (s) =>
                  s.id === reqItem.studentDocId ||
                  s.mobile === reqItem.mobile ||
                  s.studentId.toLowerCase() === reqItem.studentId.toLowerCase(),
              );
              return (
                <div
                  key={reqItem.id}
                  className="p-3 rounded-lg bg-[#0D0F14] border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs">
                    <p className="font-bold text-white">
                      {reqItem.studentName || 'Unknown Student'} ·{' '}
                      <span className="text-amber-300">{reqItem.studentId}</span>
                    </p>
                    <p className="text-slate-300">
                      Mobile: <span className="font-mono">{reqItem.mobile}</span> · Requested:{' '}
                      {new Date(reqItem.requestedAt).toLocaleString()}
                    </p>
                    {reqItem.note && <p className="text-slate-400 italic">&ldquo;{reqItem.note}&rdquo;</p>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {matchedStudent && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetId(matchedStudent.id);
                          setResetPasswordValue('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                      >
                        Set New Password
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleResolveRequest(reqItem)}
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs font-semibold text-slate-300 hover:bg-zinc-800 cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create New Student Form */}
      <form
        onSubmit={handleCreateStudent}
        className="p-4 sm:p-5 rounded-xl border border-zinc-800 bg-[#0D0F14] space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-blue-400" />
          <h4 className="text-sm font-bold text-white">Create New Student Account</h4>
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
            <label className={LABEL_CLASS}>Student ID (Optional, auto ACC-xxxx)</label>
            <input
              type="text"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="Auto-generated if blank"
              className={`${INPUT_CLASS} uppercase`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={LABEL_CLASS}>Initial Password (min 6 chars) *</label>
            <div className="relative">
              <input
                type={showCreatePassword ? 'text' : 'password'}
                value={initialPassword}
                onChange={(e) => setInitialPassword(e.target.value)}
                placeholder="Set temporary login password"
                className={`${INPUT_CLASS} pr-10`}
                minLength={6}
                required
              />
              <button
                type="button"
                onClick={() => setShowCreatePassword((p) => !p)}
                aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                className="w-8 h-8 inline-flex items-center justify-center rounded text-slate-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs sm:text-sm font-semibold text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Student Account</span>
        </button>
      </form>

      {/* Search & List */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="text-sm font-bold text-white">
            Registered Students ({students.length})
          </h4>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, Student ID, mobile..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-zinc-800 bg-[#0D0F14] text-sm text-slate-400">
            {students.length === 0
              ? 'No student accounts created yet. Create the first student above.'
              : 'No student matches your search.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredStudents.map((s) => {
              const avatar = getAvatarPreset(s.avatarId);
              const isEditing = editingId === s.id;
              const isResetting = resetTargetId === s.id;

              return (
                <div
                  key={s.id}
                  className="p-4 rounded-xl border border-zinc-800 bg-[#0D0F14] space-y-3"
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                        <label className={LABEL_CLASS}>Student ID</label>
                        <input
                          type="text"
                          value={editStudentId}
                          onChange={(e) => setEditStudentId(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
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
                            className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(s.id)}
                            disabled={busy}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {s.photoUrl ? (
                          <img
                            src={s.photoUrl}
                            alt={s.name}
                            className="w-11 h-11 rounded-full object-cover border border-zinc-700 shrink-0"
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
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-white truncate">
                              {s.name}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/30 text-[11px] font-mono text-blue-300">
                              {s.studentId}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                s.isActive
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              }`}
                            >
                              {s.isActive ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {s.classLevel} · Mobile: <span className="font-mono">{s.mobile}</span>
                            {s.lastLoginAt
                              ? ` · Last Login: ${new Date(s.lastLoginAt).toLocaleDateString()}`
                              : ' · Never logged in'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => beginEdit(s)}
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-700 text-xs font-semibold text-slate-200 hover:bg-zinc-800 cursor-pointer"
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
                          <span>Reset Password</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(s)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 text-xs font-semibold text-slate-200 hover:bg-zinc-800 cursor-pointer"
                          title={s.isActive ? 'Disable account' : 'Enable account'}
                        >
                          {s.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5 text-amber-400" />
                              <span>Disable</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Enable</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteStudent(s)}
                          disabled={busy}
                          className="p-1.5 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 cursor-pointer"
                          aria-label={`Delete ${s.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {isResetting && (
                    <div className="pt-3 border-t border-zinc-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showResetPassword ? 'text' : 'password'}
                          value={resetPasswordValue}
                          onChange={(e) => setResetPasswordValue(e.target.value)}
                          placeholder="Enter new password (min 6 chars)"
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
    </div>
  );
}
