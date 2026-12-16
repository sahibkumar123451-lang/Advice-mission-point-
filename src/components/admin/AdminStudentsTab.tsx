import { useMemo, useState } from 'react';
import {
  Calendar,
  GraduationCap,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { StudentProfile } from '../../types/coaching';
import {
  CLASS_LEVEL_OPTIONS,
  formatDisplayDate,
  formatDisplayDateTime,
} from '../../utils/coachingLogic';
import { getAvatarPreset } from '../../utils/studentProfile';
import { ResilientImage } from '../ResilientImage';

interface AdminStudentsTabProps {
  students: StudentProfile[];
  refreshing: boolean;
  onRefreshStudents: () => Promise<void>;
  onDeleteStudent: (id: string, name: string) => void;
}

export function AdminStudentsTab({
  students,
  refreshing,
  onRefreshStudents,
  onDeleteStudent,
}: AdminStudentsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<string>('all');

  const classCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const cls of CLASS_LEVEL_OPTIONS) {
      map.set(cls, 0);
    }
    for (const st of students) {
      const cls = (st.classLevel || '').trim();
      map.set(cls, (map.get(cls) || 0) + 1);
    }
    return map;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...students]
      .sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''),
      )
      .filter((st) => {
        if (classFilter !== 'all' && st.classLevel !== classFilter) {
          return false;
        }
        if (!q) return true;
        return (
          st.name.toLowerCase().includes(q) ||
          (st.studentId || '').toLowerCase().includes(q) ||
          (st.classLevel || '').toLowerCase().includes(q)
        );
      });
  }, [students, searchQuery, classFilter]);

  return (
    <div className="space-y-6">
      {/* Header + Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-sky-400" />
            <span>Registered Students ({students.length})</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Live directory of students who signed in or saved their profile (Classes 6th to 12th).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshStudents()}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/30 bg-[#0D2038] text-xs font-semibold text-sky-300 hover:bg-[#173453] disabled:opacity-50 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh Students'}</span>
        </button>
      </div>

      {/* Summary Stats & Class Breakdown (6th to 12th) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-[#0D2038] border border-sky-500/25 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Students</span>
            <Users className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{students.length}</p>
          <p className="text-[11px] text-emerald-400">Active profiles</p>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0D2038] border border-sky-500/25 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Class 12 Batch</span>
            <GraduationCap className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {classCounts.get('Class 12') || 0}
          </p>
          <p className="text-[11px] text-sky-300">Senior batch</p>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0D2038] border border-sky-500/25 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Class 10 &amp; 11</span>
            <GraduationCap className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {(classCounts.get('Class 10') || 0) + (classCounts.get('Class 11') || 0)}
          </p>
          <p className="text-[11px] text-slate-400">High school batch</p>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0D2038] border border-sky-500/25 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Classes 6th–9th</span>
            <UserCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {(classCounts.get('Class 6') || 0) +
              (classCounts.get('Class 7') || 0) +
              (classCounts.get('Class 8') || 0) +
              (classCounts.get('Class 9') || 0)}
          </p>
          <p className="text-[11px] text-slate-400">Foundation batch</p>
        </div>
      </div>

      {/* Search & Class Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student name, ID (ACC-...), or class..."
            aria-label="Search students"
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#09090B] border border-zinc-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          aria-label="Filter students by class"
          className="sm:w-48 px-3 py-2 text-sm bg-[#09090B] border border-zinc-700 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
        >
          <option value="all">All Classes (6th–12th)</option>
          {CLASS_LEVEL_OPTIONS.map((cls) => (
            <option key={cls} value={cls}>
              {cls} ({classCounts.get(cls) || 0})
            </option>
          ))}
        </select>
      </div>

      {/* Students List */}
      {filteredStudents.length === 0 ? (
        <div className="p-8 rounded-2xl border border-sky-500/20 bg-[#0D2038]/60 text-center space-y-2">
          <Users className="w-8 h-8 text-sky-400/70 mx-auto" />
          <p className="text-sm font-semibold text-white">
            {students.length === 0
              ? 'No students recorded yet'
              : 'No students match your search or class filter'}
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {students.length === 0
              ? 'When students enter their Full Name and Class (6th to 12th) on the login welcome screen or Student Profile, their details will appear here automatically.'
              : 'Try clearing the search query or selecting All Classes.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-sky-500/15 border border-sky-500/20 rounded-2xl overflow-hidden bg-[#0D2038]/75">
          {filteredStudents.map((st) => {
            const avatar = getAvatarPreset(st.avatarId);
            return (
              <div
                key={st.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#102846]/70 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-12 h-12 rounded-full overflow-hidden border border-sky-400/50 shrink-0 flex items-center justify-center text-lg font-bold shadow"
                    style={
                      st.photoUrl
                        ? undefined
                        : { backgroundColor: avatar.bg, color: avatar.accent }
                    }
                  >
                    {st.photoUrl ? (
                      <ResilientImage
                        src={st.photoUrl}
                        alt={st.name}
                        className="w-full h-full object-cover"
                        fallbackLabel={st.name}
                      />
                    ) : (
                      <span>{avatar.emoji || st.name.charAt(0).toUpperCase()}</span>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm sm:text-base font-bold text-white truncate">
                        {st.name}
                      </h4>
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/35 text-[11px] font-semibold text-sky-300">
                        {st.classLevel || 'Class 12'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#071426] border border-sky-500/20 text-[11px] font-mono text-cyan-300">
                        {st.studentId}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-sky-400" />
                        <span>Joined: {formatDisplayDate(st.createdAt)}</span>
                      </span>
                      <span>Updated: {formatDisplayDateTime(st.updatedAt || st.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => onDeleteStudent(st.id, st.name)}
                    aria-label={`Remove student ${st.name}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 hover:bg-rose-900/50 text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
