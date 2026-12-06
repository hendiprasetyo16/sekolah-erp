import { supabase } from '@/services/supabase.client';
import type {
  AutoScheduleOptions,
  AutoScheduleResult,
  DayOfWeekNumber,
  ScheduleBundleData,
  ScheduleClassOption,
  ScheduleConflictInfo,
  ScheduleEntryItem,
  ScheduleEntryPayload,
  ScheduleSchoolContext,
  ScheduleSubjectOption,
  ScheduleTeacherOption,
  WorkDaysMode,
} from '../types/schedules.types';

export interface TeacherSubjectAssignmentRecord {
  id: string;
  teacherId: string;
  subjectId: string;
  classId: string;
  weeklyHours: number;
  isPrimary: boolean;
}

export const DAY_LABELS_ID: Record<DayOfWeekNumber, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

export const DAY_LABELS_EN: Record<DayOfWeekNumber, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

const ACADEMIC_MANAGER_ROLES = new Set([
  'SUPER_ADMIN',
  'ADMIN',
  'KEPALA_SEKOLAH',
  'OPERATOR',
  'STAFF_TU',
]);

export function getDayLabel(day: DayOfWeekNumber, isId = true): string {
  return isId ? DAY_LABELS_ID[day] : DAY_LABELS_EN[day];
}

export function normalizeTimeHHMM(rawTime: string | null | undefined): string {
  if (!rawTime) return '00:00';
  const parts = rawTime.trim().split(':');
  const hh = (parts[0] ?? '00').padStart(2, '0');
  const mm = (parts[1] ?? '00').padStart(2, '0');
  return `${hh}:${mm}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = normalizeTimeHHMM(hhmm).split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function minutesToHHMM(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const hh = String(Math.floor(safe / 60)).padStart(2, '0');
  const mm = String(safe % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getJakartaNowInfo(): {
  dayOfWeek: DayOfWeekNumber | null;
  minutesNow: number;
  hhmmNow: string;
} {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minuteStr = parts.find((p) => p.type === 'minute')?.value ?? '00';

  const dayMap: Record<string, DayOfWeekNumber> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const hhmmNow = `${hourStr.padStart(2, '0')}:${minuteStr.padStart(2, '0')}`;
  return {
    dayOfWeek: dayMap[weekdayStr] ?? null,
    minutesNow: timeToMinutes(hhmmNow),
    hhmmNow,
  };
}

export function detectScheduleConflicts(
  candidate: {
    id?: string;
    classId: string;
    teacherId: string | null;
    dayOfWeek: DayOfWeekNumber;
    startTime: string;
    endTime: string;
    room: string;
  },
  existingEntries: Array<{
    id?: string;
    isActive: boolean;
    dayOfWeek: DayOfWeekNumber;
    startTime: string;
    endTime: string;
    classId: string;
    className: string;
    subjectName: string;
    teacherId: string | null;
    room: string | null;
  }>,
  isId = true
): ScheduleConflictInfo[] {
  const conflicts: ScheduleConflictInfo[] = [];
  const startMin = timeToMinutes(candidate.startTime);
  const endMin = timeToMinutes(candidate.endTime);

  if (endMin <= startMin) {
    return conflicts;
  }

  const normalizedRoom = candidate.room.trim().toLowerCase();

  for (const entry of existingEntries) {
    if (!entry.isActive) continue;
    if (candidate.id && entry.id === candidate.id) continue;
    if (entry.dayOfWeek !== candidate.dayOfWeek) continue;

    const entryStart = timeToMinutes(entry.startTime);
    const entryEnd = timeToMinutes(entry.endTime);
    const isOverlapping = startMin < entryEnd && endMin > entryStart;

    if (!isOverlapping) continue;

    if (entry.classId === candidate.classId) {
      conflicts.push({
        type: 'CLASS',
        message: isId
          ? `Kelas bentrok dengan "${entry.subjectName}" (${entry.startTime} - ${entry.endTime}).`
          : `Class conflicts with "${entry.subjectName}" (${entry.startTime} - ${entry.endTime}).`,
      });
    }

    if (candidate.teacherId && entry.teacherId === candidate.teacherId) {
      conflicts.push({
        type: 'TEACHER',
        message: isId
          ? `Guru bentrok karena mengajar di kelas ${entry.className} (${entry.startTime} - ${entry.endTime}).`
          : `Teacher conflicts with class ${entry.className} (${entry.startTime} - ${entry.endTime}).`,
      });
    }

    if (
      normalizedRoom.length > 0 &&
      entry.room &&
      entry.room.trim().toLowerCase() === normalizedRoom
    ) {
      conflicts.push({
        type: 'ROOM',
        message: isId
          ? `Ruangan "${entry.room}" dipakai kelas ${entry.className} (${entry.startTime} - ${entry.endTime}).`
          : `Room "${entry.room}" is occupied by class ${entry.className} (${entry.startTime} - ${entry.endTime}).`,
      });
    }
  }

  return conflicts;
}

/**
 * Membangun slot jam pelajaran harian berdasarkan jam kerja sekolah,
 * melewati jeda istirahat pagi (10:00-10:15) & siang/Dzuhur (12:00-12:30),
 * serta membatasi hari Jumat maksimal pukul 11:30.
 */
function buildDailyTimeSlots(
  day: DayOfWeekNumber,
  workStartTime: string,
  workEndTime: string,
  durationMinutes: number
): Array<{ startTime: string; endTime: string }> {
  const startMin = Math.max(360, timeToMinutes(workStartTime)); // minimal 06:00
  const rawEndMin = Math.max(startMin + durationMinutes, timeToMinutes(workEndTime));
  const dayEndMin = day === 5 ? Math.min(rawEndMin, 11 * 60 + 30) : rawEndMin;

  const breaks: Array<{ start: number; end: number }> = [
    { start: 10 * 60, end: 10 * 60 + 15 }, // Istirahat 1 (10:00 - 10:15)
    { start: 12 * 60, end: 12 * 60 + 30 }, // Istirahat 2 / Dzuhur (12:00 - 12:30)
  ];

  const slots: Array<{ startTime: string; endTime: string }> = [];
  let cursor = startMin;
  let guard = 0;

  while (cursor + durationMinutes <= dayEndMin && guard < 40) {
    guard += 1;
    const candidateEnd = cursor + durationMinutes;

    const overlappingBreak = breaks.find(
      (b) => cursor < b.end && candidateEnd > b.start
    );

    if (overlappingBreak) {
      cursor = overlappingBreak.end;
      continue;
    }

    slots.push({
      startTime: minutesToHHMM(cursor),
      endTime: minutesToHHMM(candidateEnd),
    });

    cursor = candidateEnd;
  }

  return slots;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mencocokkan daftar guru aktif dengan mata pelajaran berdasarkan kolom `teacher.subjects`
 */
export function matchTeachersForSubject(
  subject: ScheduleSubjectOption,
  teachers: ScheduleTeacherOption[]
): ScheduleTeacherOption[] {
  const activeTeachers = teachers.filter((t) => t.isActive);
  const subjNameNorm = subject.name.trim().toLowerCase();
  const subjCodeNorm = (subject.code ?? '').trim().toLowerCase();

  return activeTeachers.filter((teacher) => {
    if (!teacher.subjects) return false;
    const tokens = teacher.subjects
      .split(/[,;/|\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    return tokens.some((token) => {
      if (token === subjNameNorm) return true;
      if (subjCodeNorm && token === subjCodeNorm) return true;
      if (token.length >= 4 && subjNameNorm.includes(token)) return true;
      if (subjNameNorm.length >= 4 && token.includes(subjNameNorm)) return true;
      if (token.length === 3) {
        const wordRegex = new RegExp(`\\b${escapeRegExp(token)}\\b`, 'i');
        return wordRegex.test(subjNameNorm);
      }
      return false;
    });
  });
}

export const schedulesService = {
  async getContext(
    activeSchoolId?: string | null,
    activeAcademicYearId?: string | null
  ): Promise<ScheduleSchoolContext> {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new Error('Sesi login tidak valid. Silakan masuk kembali.');
    }

    const [userRes, rolesRes] = await Promise.all([
      supabase
        .from('users')
        .select('id, schoolId, role, additionalRoles, isActive')
        .eq('id', user.id)
        .single(),
      supabase.rpc('get_user_all_roles'),
    ]);

    if (userRes.error || !userRes.data) {
      throw new Error('Profil pengguna tidak ditemukan.');
    }

    if (!userRes.data.isActive) {
      throw new Error('Akun pengguna tidak aktif.');
    }

    const allRoles: string[] = Array.isArray(rolesRes.data)
      ? (rolesRes.data as string[])
      : [userRes.data.role, ...((userRes.data.additionalRoles as string[] | null) ?? [])];

    const targetSchoolId =
      userRes.data.role === 'SUPER_ADMIN'
        ? activeSchoolId ?? null
        : (userRes.data.schoolId as string | null) ?? activeSchoolId ?? null;

    if (!targetSchoolId) {
      throw new Error(
        'Silakan pilih sekolah terlebih dahulu melalui tombol "Ganti Sekolah" di bagian atas.'
      );
    }

    const [schoolRes, preferredYearRes, fallbackYearRes, teacherRes, linksRes] =
      await Promise.all([
        supabase
          .from('schools')
          .select('id, name, workDaysMode, workStartTime, workEndTime')
          .eq('id', targetSchoolId)
          .single(),
        activeAcademicYearId
          ? supabase
              .from('academic_years')
              .select('id, name, isActive')
              .eq('schoolId', targetSchoolId)
              .eq('id', activeAcademicYearId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabase
          .from('academic_years')
          .select('id, name, isActive')
          .eq('schoolId', targetSchoolId)
          .order('isActive', { ascending: false })
          .order('startYear', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('teachers')
          .select('id')
          .eq('schoolId', targetSchoolId)
          .eq('userId', user.id)
          .eq('isActive', true)
          .maybeSingle(),
        supabase
          .from('user_student_links')
          .select('student:students(classId)')
          .eq('schoolId', targetSchoolId)
          .eq('userId', user.id),
      ]);

    if (schoolRes.error || !schoolRes.data) {
      throw new Error('Data konfigurasi sekolah tidak ditemukan.');
    }

    const resolvedYear = preferredYearRes.data ?? fallbackYearRes.data;
    if (fallbackYearRes.error || !resolvedYear) {
      throw new Error(
        'Tahun ajaran belum dibuat. Silakan atur Tahun Ajaran terlebih dahulu di menu Master Akademik.'
      );
    }

    const linkedClassIds: string[] = [];
    if (Array.isArray(linksRes.data)) {
      for (const row of linksRes.data as Array<{ student?: { classId?: string | null } | null }>) {
        const cid = row?.student?.classId;
        if (cid && !linkedClassIds.includes(cid)) {
          linkedClassIds.push(cid);
        }
      }
    }

    const canManageSchedule = allRoles.some((r) => ACADEMIC_MANAGER_ROLES.has(r));

    return {
      schoolId: schoolRes.data.id as string,
      schoolName: schoolRes.data.name as string,
      workDaysMode: (schoolRes.data.workDaysMode as WorkDaysMode) || 'SIX_DAYS',
      workStartTime: normalizeTimeHHMM((schoolRes.data.workStartTime as string | null) || '07:30'),
      workEndTime: normalizeTimeHHMM((schoolRes.data.workEndTime as string | null) || '14:30'),
      academicYearId: resolvedYear.id as string,
      academicYearName: resolvedYear.name as string,
      userId: user.id,
      primaryRole: userRes.data.role as string,
      allRoles,
      canManageSchedule,
      currentTeacherId: (teacherRes.data?.id as string | undefined) ?? null,
      linkedClassIds,
    };
  },

  /**
   * Mengambil data resmi penugasan guru per mapel & kelas dari `teacher_subject_assignments`.
   * Mengembalikan array kosong secara aman jika migrasi tabel belum dijalankan.
   */
  async getSubjectAssignments(
    schoolId: string,
    academicYearId: string
  ): Promise<TeacherSubjectAssignmentRecord[]> {
    const { data, error } = await supabase
      .from('teacher_subject_assignments')
      .select('id, teacherId, subjectId, classId, weeklyHours, isPrimary')
      .eq('schoolId', schoolId)
      .eq('academicYearId', academicYearId)
      .eq('isActive', true)
      .order('isPrimary', { ascending: false })
      .order('createdAt', { ascending: true });

    if (error || !data) {
      return [];
    }

    return data.map((row) => ({
      id: String(row.id),
      teacherId: String(row.teacherId),
      subjectId: String(row.subjectId),
      classId: String(row.classId),
      weeklyHours: Number(row.weeklyHours ?? 2),
      isPrimary: row.isPrimary !== false,
    }));
  },

  async getBundle(schoolId: string, academicYearId: string): Promise<ScheduleBundleData> {
    const [classesRes, subjectsRes, teachersRes, entriesRes] = await Promise.all([
      supabase
        .from('classes')
        .select('id, name, gradeLevel, major, homeroomTeacherId')
        .eq('schoolId', schoolId)
        .eq('academicYearId', academicYearId)
        .order('gradeLevel', { ascending: true })
        .order('name', { ascending: true }),

      supabase
        .from('subjects')
        .select('id, code, name, category, sortOrder')
        .eq('schoolId', schoolId)
        .eq('isActive', true)
        .order('sortOrder', { ascending: true })
        .order('name', { ascending: true }),

      supabase.rpc('get_school_teachers_directory', { p_school_id: schoolId }),

      supabase
        .from('schedule_entries')
        .select(
          'id, schoolId, academicYearId, classId, subjectId, teacherId, dayOfWeek, startTime, endTime, room, notes, isActive'
        )
        .eq('schoolId', schoolId)
        .eq('academicYearId', academicYearId)
        .eq('isActive', true)
        .order('dayOfWeek', { ascending: true })
        .order('startTime', { ascending: true }),
    ]);

    if (classesRes.error) throw new Error(`Gagal memuat data kelas: ${classesRes.error.message}`);
    if (subjectsRes.error) throw new Error(`Gagal memuat mata pelajaran: ${subjectsRes.error.message}`);
    if (teachersRes.error) throw new Error(`Gagal memuat direktori guru: ${teachersRes.error.message}`);
    if (entriesRes.error) throw new Error(`Gagal memuat jadwal pelajaran: ${entriesRes.error.message}`);

    const classes: ScheduleClassOption[] = (classesRes.data ?? []).map((c) => ({
      id: c.id as string,
      name: c.name as string,
      gradeLevel: Number(c.gradeLevel),
      major: (c.major as string | null) ?? null,
      homeroomTeacherId: (c.homeroomTeacherId as string | null) ?? null,
    }));

    const subjects: ScheduleSubjectOption[] = (subjectsRes.data ?? []).map((s) => ({
      id: s.id as string,
      code: (s.code as string | null) ?? null,
      name: s.name as string,
      category: (s.category as string | null) ?? 'UMUM',
      sortOrder: Number(s.sortOrder ?? 100),
    }));

    const teachers: ScheduleTeacherOption[] = (
      (teachersRes.data as ScheduleTeacherOption[] | null) ?? []
    ).map((t) => ({
      id: t.id,
      fullName: t.fullName,
      gender: t.gender,
      position: t.position ?? null,
      subjects: t.subjects ?? null,
      tugasTambahan: t.tugasTambahan ?? null,
      photoUrl: t.photoUrl ?? null,
      isActive: t.isActive,
    }));

    const classMap = new Map(classes.map((c) => [c.id, c]));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const teacherMap = new Map(teachers.map((t) => [t.id, t]));

    const entries: ScheduleEntryItem[] = (entriesRes.data ?? []).map((row) => {
      const cls = classMap.get(row.classId as string);
      const subj = row.subjectId ? subjectMap.get(row.subjectId as string) : undefined;
      const tch = row.teacherId ? teacherMap.get(row.teacherId as string) : undefined;

      return {
        id: row.id as string,
        schoolId: row.schoolId as string,
        academicYearId: row.academicYearId as string,
        classId: row.classId as string,
        className: cls?.name ?? 'Kelas Tidak Diketahui',
        gradeLevel: cls?.gradeLevel ?? 0,
        subjectId: (row.subjectId as string | null) ?? null,
        subjectName: subj?.name ?? 'Belum Ditentukan',
        subjectCode: subj?.code ?? null,
        subjectCategory: subj?.category ?? 'UMUM',
        teacherId: (row.teacherId as string | null) ?? null,
        teacherName: tch?.fullName ?? 'Belum Ditentukan',
        dayOfWeek: Number(row.dayOfWeek) as DayOfWeekNumber,
        startTime: normalizeTimeHHMM(row.startTime as string),
        endTime: normalizeTimeHHMM(row.endTime as string),
        room: (row.room as string | null) ?? null,
        notes: (row.notes as string | null) ?? null,
        isActive: Boolean(row.isActive),
      };
    });

    return { classes, subjects, teachers, entries };
  },

  async saveEntry(payload: ScheduleEntryPayload): Promise<void> {
    const startHHMM = normalizeTimeHHMM(payload.startTime);
    const endHHMM = normalizeTimeHHMM(payload.endTime);

    if (timeToMinutes(endHHMM) <= timeToMinutes(startHHMM)) {
      throw new Error('Jam selesai harus lebih akhir daripada jam mulai.');
    }

    if (!payload.classId || !payload.subjectId) {
      throw new Error('Kelas dan Mata Pelajaran wajib dipilih.');
    }

    const record = {
      schoolId: payload.schoolId,
      academicYearId: payload.academicYearId,
      classId: payload.classId,
      subjectId: payload.subjectId,
      teacherId: payload.teacherId || null,
      dayOfWeek: payload.dayOfWeek,
      startTime: `${startHHMM}:00`,
      endTime: `${endHHMM}:00`,
      room: payload.room.trim() || null,
      notes: payload.notes.trim() || null,
      isActive: true,
    };

    if (payload.id) {
      const { error } = await supabase
        .from('schedule_entries')
        .update(record)
        .eq('id', payload.id)
        .eq('schoolId', payload.schoolId);

      if (error) {
        throw new Error(error.message || 'Gagal memperbarui jadwal pelajaran.');
      }
      return;
    }

    const { error } = await supabase.from('schedule_entries').insert(record);

    if (error) {
      throw new Error(error.message || 'Gagal menyimpan jadwal pelajaran.');
    }
  },

  async deleteEntry(entryId: string, schoolId: string): Promise<void> {
    const { error } = await supabase
      .from('schedule_entries')
      .delete()
      .eq('id', entryId)
      .eq('schoolId', schoolId);

    if (error) {
      throw new Error(error.message || 'Gagal menghapus sesi jadwal.');
    }
  },

  /**
   * Generator Jadwal Otomatis Sekali Klik dengan jaminan 0 bentrok:
   * - Memprioritaskan pemetaan guru resmi dari `teacher_subject_assignments` per kelas & mapel.
   * - Fallback ke pencocokan `teachers.subjects` jika suatu kelas/mapel belum memiliki penugasan.
   */
  async autoGenerateSchedule(params: {
    context: ScheduleSchoolContext;
    classes: ScheduleClassOption[];
    subjects: ScheduleSubjectOption[];
    teachers: ScheduleTeacherOption[];
    existingEntries: ScheduleEntryItem[];
    options: AutoScheduleOptions;
  }): Promise<AutoScheduleResult> {
    const { context, classes, subjects, teachers, existingEntries, options } = params;

    if (classes.length === 0 || subjects.length === 0) {
      throw new Error('Data kelas dan mata pelajaran aktif wajib tersedia.');
    }

    const officialAssignments = await this.getSubjectAssignments(
      context.schoolId,
      context.academicYearId
    );

    const activeTeacherMap = new Map<string, ScheduleTeacherOption>();
    for (const tch of teachers) {
      if (tch.isActive) {
        activeTeacherMap.set(tch.id, tch);
      }
    }

    // Peta penugasan resmi per `classId:subjectId`
    const explicitClassSubjectTeachers = new Map<string, ScheduleTeacherOption[]>();
    for (const assign of officialAssignments) {
      const tch = activeTeacherMap.get(assign.teacherId);
      if (!tch) continue;
      const key = `${assign.classId}:${assign.subjectId}`;
      const list = explicitClassSubjectTeachers.get(key) ?? [];
      if (!list.some((item) => item.id === tch.id)) {
        list.push(tch);
      }
      explicitClassSubjectTeachers.set(key, list);
    }

    const allowedDays: DayOfWeekNumber[] =
      context.workDaysMode === 'FIVE_DAYS' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6];

    const slotsByDay = new Map<DayOfWeekNumber, Array<{ startTime: string; endTime: string }>>();
    for (const day of allowedDays) {
      slotsByDay.set(
        day,
        buildDailyTimeSlots(
          day,
          context.workStartTime,
          context.workEndTime,
          options.sessionDurationMinutes
        )
      );
    }

    const workingEntries: Array<{
      id?: string;
      isActive: boolean;
      dayOfWeek: DayOfWeekNumber;
      startTime: string;
      endTime: string;
      classId: string;
      className: string;
      subjectId: string | null;
      subjectName: string;
      teacherId: string | null;
      room: string | null;
    }> =
      options.mode === 'REPLACE_ALL'
        ? []
        : existingEntries
            .filter((e) => e.isActive)
            .map((e) => ({
              id: e.id,
              isActive: true,
              dayOfWeek: e.dayOfWeek,
              startTime: e.startTime,
              endTime: e.endTime,
              classId: e.classId,
              className: e.className,
              subjectId: e.subjectId,
              subjectName: e.subjectName,
              teacherId: e.teacherId,
              room: e.room,
            }));

    // Fallback kandidat guru berbasis kolom `teachers.subjects`
    const fallbackSubjectTeacherPool = new Map<string, ScheduleTeacherOption[]>();
    for (const subj of subjects) {
      fallbackSubjectTeacherPool.set(subj.id, matchTeachersForSubject(subj, teachers));
    }

    const orderedSubjects = [...subjects].sort((a, b) => {
      const poolA = fallbackSubjectTeacherPool.get(a.id)?.length ?? 0;
      const poolB = fallbackSubjectTeacherPool.get(b.id)?.length ?? 0;
      if (poolA !== poolB) return poolA - poolB;
      return a.sortOrder - b.sortOrder;
    });

    interface ScheduleTask {
      cls: ScheduleClassOption;
      subj: ScheduleSubjectOption;
      candidateTeachers: ScheduleTeacherOption[];
    }

    const tasks: ScheduleTask[] = [];
    let skippedCount = 0;

    for (let round = 0; round < options.sessionsPerSubjectPerWeek; round++) {
      const rotatedClasses =
        round % 2 === 0 ? classes : [...classes].reverse();

      for (const cls of rotatedClasses) {
        for (const subj of orderedSubjects) {
          const explicitPool = explicitClassSubjectTeachers.get(`${cls.id}:${subj.id}`);
          const candidateTeachers =
            explicitPool && explicitPool.length > 0
              ? explicitPool
              : (fallbackSubjectTeacherPool.get(subj.id) ?? []);

          if (candidateTeachers.length === 0 && !options.includeUnmatchedSubjects) {
            skippedCount += 1;
            continue;
          }

          const alreadyScheduledCount = workingEntries.filter(
            (e) => e.classId === cls.id && e.subjectId === subj.id
          ).length;

          if (alreadyScheduledCount > round) {
            skippedCount += 1;
            continue;
          }

          tasks.push({ cls, subj, candidateTeachers });
        }
      }
    }

    const newDbRecords: Array<{
      schoolId: string;
      academicYearId: string;
      classId: string;
      subjectId: string;
      teacherId: string | null;
      dayOfWeek: DayOfWeekNumber;
      startTime: string;
      endTime: string;
      room: string | null;
      notes: string | null;
      isActive: boolean;
    }> = [];

    let unassignedTeacherCount = 0;

    for (const task of tasks) {
      const { cls, subj, candidateTeachers } = task;
      const defaultRoom = options.autoAssignRoom ? `R. ${cls.name}` : '';

      const existingClassSubjTeacherId = workingEntries.find(
        (e) => e.classId === cls.id && e.subjectId === subj.id && e.teacherId
      )?.teacherId;

      const sortedTeachers: Array<ScheduleTeacherOption | null> =
        candidateTeachers.length > 0
          ? [...candidateTeachers].sort((a, b) => {
              if (existingClassSubjTeacherId) {
                if (a.id === existingClassSubjTeacherId) return -1;
                if (b.id === existingClassSubjTeacherId) return 1;
              }
              if (cls.homeroomTeacherId) {
                if (a.id === cls.homeroomTeacherId) return -1;
                if (b.id === cls.homeroomTeacherId) return 1;
              }
              const loadA = workingEntries.filter((e) => e.teacherId === a.id).length;
              const loadB = workingEntries.filter((e) => e.teacherId === b.id).length;
              return loadA - loadB;
            })
          : [null];

      const sortedDays = [...allowedDays].sort((dayA, dayB) => {
        const sameSubjA = workingEntries.some(
          (e) => e.classId === cls.id && e.dayOfWeek === dayA && e.subjectId === subj.id
        )
          ? 1
          : 0;
        const sameSubjB = workingEntries.some(
          (e) => e.classId === cls.id && e.dayOfWeek === dayB && e.subjectId === subj.id
        )
          ? 1
          : 0;
        if (sameSubjA !== sameSubjB) return sameSubjA - sameSubjB;

        const classDayLoadA = workingEntries.filter(
          (e) => e.classId === cls.id && e.dayOfWeek === dayA
        ).length;
        const classDayLoadB = workingEntries.filter(
          (e) => e.classId === cls.id && e.dayOfWeek === dayB
        ).length;
        return classDayLoadA - classDayLoadB;
      });

      let placed = false;

      for (const teacherCandidate of sortedTeachers) {
        if (placed) break;

        const teacherBalancedDays = [...sortedDays].sort((dayA, dayB) => {
          const sameSubjA = workingEntries.some(
            (e) => e.classId === cls.id && e.dayOfWeek === dayA && e.subjectId === subj.id
          )
            ? 1
            : 0;
          const sameSubjB = workingEntries.some(
            (e) => e.classId === cls.id && e.dayOfWeek === dayB && e.subjectId === subj.id
          )
            ? 1
            : 0;
          if (sameSubjA !== sameSubjB) return sameSubjA - sameSubjB;

          const classDayLoadA = workingEntries.filter(
            (e) => e.classId === cls.id && e.dayOfWeek === dayA
          ).length;
          const classDayLoadB = workingEntries.filter(
            (e) => e.classId === cls.id && e.dayOfWeek === dayB
          ).length;
          if (classDayLoadA !== classDayLoadB) return classDayLoadA - classDayLoadB;

          if (teacherCandidate) {
            const tLoadA = workingEntries.filter(
              (e) => e.teacherId === teacherCandidate.id && e.dayOfWeek === dayA
            ).length;
            const tLoadB = workingEntries.filter(
              (e) => e.teacherId === teacherCandidate.id && e.dayOfWeek === dayB
            ).length;
            return tLoadA - tLoadB;
          }
          return 0;
        });

        for (const day of teacherBalancedDays) {
          if (placed) break;
          const daySlots = slotsByDay.get(day) ?? [];

          for (const slot of daySlots) {
            const conflicts = detectScheduleConflicts(
              {
                classId: cls.id,
                teacherId: teacherCandidate?.id ?? null,
                dayOfWeek: day,
                startTime: slot.startTime,
                endTime: slot.endTime,
                room: defaultRoom,
              },
              workingEntries,
              true
            );

            if (conflicts.length === 0) {
              workingEntries.push({
                isActive: true,
                dayOfWeek: day,
                startTime: slot.startTime,
                endTime: slot.endTime,
                classId: cls.id,
                className: cls.name,
                subjectId: subj.id,
                subjectName: subj.name,
                teacherId: teacherCandidate?.id ?? null,
                room: defaultRoom || null,
              });

              newDbRecords.push({
                schoolId: context.schoolId,
                academicYearId: context.academicYearId,
                classId: cls.id,
                subjectId: subj.id,
                teacherId: teacherCandidate?.id ?? null,
                dayOfWeek: day,
                startTime: `${slot.startTime}:00`,
                endTime: `${slot.endTime}:00`,
                room: defaultRoom || null,
                notes: null,
                isActive: true,
              });

              if (!teacherCandidate) {
                unassignedTeacherCount += 1;
              }

              placed = true;
              break;
            }
          }
        }
      }

      if (!placed) {
        skippedCount += 1;
      }
    }

    if (options.mode === 'REPLACE_ALL') {
      const { error: delError } = await supabase
        .from('schedule_entries')
        .delete()
        .eq('schoolId', context.schoolId)
        .eq('academicYearId', context.academicYearId);

      if (delError) {
        throw new Error(`Gagal membersihkan jadwal lama: ${delError.message}`);
      }
    }

    if (newDbRecords.length > 0) {
      const { error: insertError } = await supabase
        .from('schedule_entries')
        .insert(newDbRecords);

      if (insertError) {
        throw new Error(`Gagal menyimpan jadwal otomatis: ${insertError.message}`);
      }
    }

    return {
      createdCount: newDbRecords.length,
      skippedCount,
      unassignedTeacherCount,
    };
  },
};