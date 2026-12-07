// src/modules/schedules/services/schedules.service.ts
import { supabase } from '@/services/supabase.client';
import type {
  AutoScheduleOptions,
  AutoScheduleResult,
  DayOfWeekNumber,
  JpDurationMode,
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

export type { JpDurationMode };

export interface TeacherSubjectAssignmentRecord {
  id: string;
  teacherId: string;
  subjectId: string;
  classId: string;
  weeklyHours: number;
  isPrimary: boolean;
}

interface WorkingScheduleEntry {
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
}

interface ClassSubjectAssignmentSpec {
  teachers: ScheduleTeacherOption[];
  weeklyHours: number;
}

interface ScheduleTask {
  cls: ScheduleClassOption;
  subj: ScheduleSubjectOption;
  candidateTeachers: ScheduleTeacherOption[];
  blockJp: number;
  isExplicitAssignment: boolean;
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

export function sanitizeJpMinutes(raw: unknown, fallback = 45): number {
  const parsed = Math.trunc(Number(raw));
  if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 120) {
    return parsed;
  }
  return fallback;
}

/**
 * Menentukan durasi 1 JP (menit) untuk kelas tertentu:
 * - Jika mode `MANUAL`, memakai `schoolJpMinutes` yang diatur admin sekolah.
 * - Jika mode `AUTO`, menyesuaikan otomatis berdasarkan `gradeLevel` (35/40/45 menit).
 */
export function resolveClassJpMinutes(
  schoolJpMinutes: number,
  gradeLevel?: number | null,
  _hasMixedGradeLevels = false,
  jpDurationMode: JpDurationMode = 'AUTO'
): number {
  const manualMinutes = sanitizeJpMinutes(schoolJpMinutes, 45);
  if (jpDurationMode === 'MANUAL') {
    return manualMinutes;
  }

  // Mode AUTO: setiap jenjang otomatis mengikuti durasi JP standarnya
  if (gradeLevel && Number.isFinite(gradeLevel) && gradeLevel > 0) {
    if (gradeLevel <= 6) return 35; // SD / MI / Paket A
    if (gradeLevel <= 9) return 40; // SMP / MTs / Paket B
    return 45; // SMA / SMK / MA / Paket C
  }

  return manualMinutes;
}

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

  while (cursor + durationMinutes <= dayEndMin && guard < 60) {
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

function splitWeeklyJpIntoBlocks(totalJp: number, maxBlockJp: number): number[] {
  const safeTotal = Math.max(0, Math.trunc(totalJp));
  const safeMax = Math.max(1, Math.trunc(maxBlockJp));
  const blocks: number[] = [];
  let remaining = safeTotal;

  while (remaining > 0) {
    const chunk = Math.min(safeMax, remaining);
    blocks.push(chunk);
    remaining -= chunk;
  }

  return blocks;
}

function findContiguousConflictFreeSlot(params: {
  day: DayOfWeekNumber;
  daySlots: Array<{ startTime: string; endTime: string }>;
  blockJp: number;
  classId: string;
  teacherId: string | null;
  room: string;
  workingEntries: WorkingScheduleEntry[];
}): { startTime: string; endTime: string } | null {
  const { day, daySlots, blockJp, classId, teacherId, room, workingEntries } = params;
  if (blockJp < 1 || daySlots.length < blockJp) return null;

  for (let i = 0; i <= daySlots.length - blockJp; i++) {
    let isContiguous = true;
    for (let k = 0; k < blockJp - 1; k++) {
      if (daySlots[i + k].endTime !== daySlots[i + k + 1].startTime) {
        isContiguous = false;
        break;
      }
    }
    if (!isContiguous) continue;

    const startTime = daySlots[i].startTime;
    const endTime = daySlots[i + blockJp - 1].endTime;

    const conflicts = detectScheduleConflicts(
      {
        classId,
        teacherId,
        dayOfWeek: day,
        startTime,
        endTime,
        room,
      },
      workingEntries,
      true
    );

    if (conflicts.length === 0) {
      return { startTime, endTime };
    }
  }

  return null;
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

    const fetchSchoolProfile = async () => {
      const fullRes = await supabase
        .from('schools')
        .select('id, name, workDaysMode, workStartTime, workEndTime, jpDurationMode, jpDurationMinutes')
        .eq('id', targetSchoolId)
        .single();

      if (!fullRes.error && fullRes.data) {
        return fullRes;
      }

      const withJpRes = await supabase
        .from('schools')
        .select('id, name, workDaysMode, workStartTime, workEndTime, jpDurationMinutes')
        .eq('id', targetSchoolId)
        .single();

      if (!withJpRes.error && withJpRes.data) {
        return withJpRes;
      }

      // Fallback aman apabila kolom jpDurationMode / jpDurationMinutes belum dimigrasi
      return supabase
        .from('schools')
        .select('id, name, workDaysMode, workStartTime, workEndTime')
        .eq('id', targetSchoolId)
        .single();
    };

    const [schoolRes, preferredYearRes, fallbackYearRes, teacherRes, linksRes] =
      await Promise.all([
        fetchSchoolProfile(),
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
    const schoolRecord = schoolRes.data as Record<string, unknown>;
    const jpDurationMode: JpDurationMode =
      schoolRecord.jpDurationMode === 'MANUAL' ? 'MANUAL' : 'AUTO';

    return {
      schoolId: String(schoolRecord.id),
      schoolName: String(schoolRecord.name),
      workDaysMode: (schoolRecord.workDaysMode as WorkDaysMode) || 'SIX_DAYS',
      workStartTime: normalizeTimeHHMM((schoolRecord.workStartTime as string | null) || '07:30'),
      workEndTime: normalizeTimeHHMM((schoolRecord.workEndTime as string | null) || '14:30'),
      jpDurationMode,
      jpDurationMinutes: sanitizeJpMinutes(schoolRecord.jpDurationMinutes, 45),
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

  async updateSchoolJpDuration(
    schoolId: string,
    jpDurationMinutes: number,
    jpDurationMode?: JpDurationMode
  ): Promise<void> {
    const safeMinutes = sanitizeJpMinutes(jpDurationMinutes, 45);
    const updatePayload: {
      jpDurationMinutes: number;
      jpDurationMode?: JpDurationMode;
    } = {
      jpDurationMinutes: safeMinutes,
    };

    if (jpDurationMode === 'AUTO' || jpDurationMode === 'MANUAL') {
      updatePayload.jpDurationMode = jpDurationMode;
    }

    const { error } = await supabase
      .from('schools')
      .update(updatePayload)
      .eq('id', schoolId);

    if (error) {
      throw new Error(error.message || 'Gagal menyimpan durasi 1 JP sekolah.');
    }
  },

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

    return data.map((row) => {
      const parsedHours = Math.trunc(Number(row.weeklyHours));
      return {
        id: String(row.id),
        teacherId: String(row.teacherId),
        subjectId: String(row.subjectId),
        classId: String(row.classId),
        weeklyHours: Number.isFinite(parsedHours) && parsedHours >= 1 ? parsedHours : 2,
        isPrimary: row.isPrimary !== false,
      };
    });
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
      maxHoursPerWeek:
        typeof t.maxHoursPerWeek === 'number' && t.maxHoursPerWeek > 0
          ? t.maxHoursPerWeek
          : undefined,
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

    const useWeeklyHours = options.useAssignmentWeeklyHours !== false;
    const effectiveJpMode: JpDurationMode =
      options.jpDurationMode === 'MANUAL' || options.jpDurationMode === 'AUTO'
        ? options.jpDurationMode
        : context.jpDurationMode === 'MANUAL'
          ? 'MANUAL'
          : 'AUTO';

    const fallbackManualJp = sanitizeJpMinutes(
      options.jpDurationMinutes ?? context.jpDurationMinutes,
      45
    );
    const rawDuration = Math.max(
      fallbackManualJp,
      Math.trunc(options.sessionDurationMinutes || fallbackManualJp)
    );
    const preferredBlockJp = Math.max(1, Math.round(rawDuration / fallbackManualJp));

    // Petakan durasi 1 JP (menit) per kelas sesuai mode AUTO (35/40/45) atau MANUAL
    const classJpMinutesMap = new Map<string, number>();
    for (const cls of classes) {
      classJpMinutesMap.set(
        cls.id,
        resolveClassJpMinutes(fallbackManualJp, cls.gradeLevel, false, effectiveJpMode)
      );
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

    const explicitClassSubjectMap = new Map<string, ClassSubjectAssignmentSpec>();
    for (const assign of officialAssignments) {
      const tch = activeTeacherMap.get(assign.teacherId);
      if (!tch) continue;

      const key = `${assign.classId}:${assign.subjectId}`;
      const existingSpec = explicitClassSubjectMap.get(key);
      if (!existingSpec) {
        explicitClassSubjectMap.set(key, {
          teachers: [tch],
          weeklyHours: Math.max(1, Math.trunc(assign.weeklyHours)),
        });
      } else if (!existingSpec.teachers.some((item) => item.id === tch.id)) {
        existingSpec.teachers.push(tch);
      }
    }

    const allowedDays: DayOfWeekNumber[] =
      context.workDaysMode === 'FIVE_DAYS' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6];

    // Bangun slot harian per variasi durasi JP (misal 35m, 40m, 45m)
    const slotsByJpAndDay = new Map<
      number,
      Map<DayOfWeekNumber, Array<{ startTime: string; endTime: string }>>
    >();
    const uniqueJpDurations = new Set<number>([
      fallbackManualJp,
      ...classJpMinutesMap.values(),
    ]);

    for (const jpMins of uniqueJpDurations) {
      const daySlotMap = new Map<DayOfWeekNumber, Array<{ startTime: string; endTime: string }>>();
      for (const day of allowedDays) {
        daySlotMap.set(
          day,
          buildDailyTimeSlots(day, context.workStartTime, context.workEndTime, jpMins)
        );
      }
      slotsByJpAndDay.set(jpMins, daySlotMap);
    }

    const workingEntries: WorkingScheduleEntry[] =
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

    const fallbackSubjectTeacherPool = new Map<string, ScheduleTeacherOption[]>();
    for (const subj of subjects) {
      fallbackSubjectTeacherPool.set(subj.id, matchTeachersForSubject(subj, teachers));
    }

    const roundBuckets: ScheduleTask[][] = [];
    let skippedCount = 0;
    let assignedByWeeklyHoursCount = 0;
    let fallbackSubjectCount = 0;

    for (const cls of classes) {
      const classJpMinutes = classJpMinutesMap.get(cls.id) ?? fallbackManualJp;

      for (const subj of subjects) {
        const pairKey = `${cls.id}:${subj.id}`;
        const explicitSpec = explicitClassSubjectMap.get(pairKey);
        const hasExplicitSpec = Boolean(explicitSpec && explicitSpec.teachers.length > 0);

        const candidateTeachers = hasExplicitSpec
          ? explicitSpec!.teachers
          : (fallbackSubjectTeacherPool.get(subj.id) ?? []);

        if (candidateTeachers.length === 0 && !options.includeUnmatchedSubjects) {
          skippedCount += 1;
          continue;
        }

        const existingPairEntries = workingEntries.filter(
          (e) => e.classId === cls.id && e.subjectId === subj.id
        );

        let blockPlan: number[] = [];

        if (useWeeklyHours && hasExplicitSpec && explicitSpec) {
          assignedByWeeklyHoursCount += 1;
          const existingMinutes = existingPairEntries.reduce(
            (sum, entry) =>
              sum + Math.max(0, timeToMinutes(entry.endTime) - timeToMinutes(entry.startTime)),
            0
          );
          const alreadyScheduledJp = Math.floor(existingMinutes / classJpMinutes);
          const remainingJp = Math.max(0, explicitSpec.weeklyHours - alreadyScheduledJp);

          if (remainingJp === 0) {
            continue;
          }

          blockPlan = splitWeeklyJpIntoBlocks(remainingJp, preferredBlockJp);
        } else {
          fallbackSubjectCount += 1;
          const remainingSessions = Math.max(
            0,
            options.sessionsPerSubjectPerWeek - existingPairEntries.length
          );

          if (remainingSessions === 0) {
            continue;
          }

          blockPlan = Array.from({ length: remainingSessions }, () => preferredBlockJp);
        }

        blockPlan.forEach((blockJp, roundIdx) => {
          if (!roundBuckets[roundIdx]) {
            roundBuckets[roundIdx] = [];
          }
          roundBuckets[roundIdx].push({
            cls,
            subj,
            candidateTeachers,
            blockJp,
            isExplicitAssignment: hasExplicitSpec,
          });
        });
      }
    }

    const tasks: ScheduleTask[] = [];
    roundBuckets.forEach((bucket, roundIdx) => {
      const sortedBucket = [...bucket].sort((a, b) => {
        const poolDiff = a.candidateTeachers.length - b.candidateTeachers.length;
        if (poolDiff !== 0) return poolDiff;
        if (a.blockJp !== b.blockJp) return b.blockJp - a.blockJp;
        if (a.subj.sortOrder !== b.subj.sortOrder) return a.subj.sortOrder - b.subj.sortOrder;
        const classCmp = a.cls.name.localeCompare(b.cls.name, 'id', { numeric: true });
        return roundIdx % 2 === 0 ? classCmp : -classCmp;
      });
      tasks.push(...sortedBucket);
    });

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

    const placeSingleBlock = (
      cls: ScheduleClassOption,
      subj: ScheduleSubjectOption,
      candidateTeachers: ScheduleTeacherOption[],
      blockJp: number,
      isExplicitAssignment: boolean
    ): boolean => {
      const defaultRoom = options.autoAssignRoom ? `R. ${cls.name}` : '';
      const classJpMinutes = classJpMinutesMap.get(cls.id) ?? fallbackManualJp;
      const classDaySlotsMap = slotsByJpAndDay.get(classJpMinutes);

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
              if (isExplicitAssignment) {
                const idxA = candidateTeachers.findIndex((item) => item.id === a.id);
                const idxB = candidateTeachers.findIndex((item) => item.id === b.id);
                if (idxA !== idxB) return idxA - idxB;
              }
              if (!isExplicitAssignment && cls.homeroomTeacherId) {
                if (a.id === cls.homeroomTeacherId) return -1;
                if (b.id === cls.homeroomTeacherId) return 1;
              }
              const loadA = workingEntries
                .filter((e) => e.teacherId === a.id)
                .reduce(
                  (sum, e) => sum + Math.max(0, timeToMinutes(e.endTime) - timeToMinutes(e.startTime)),
                  0
                );
              const loadB = workingEntries
                .filter((e) => e.teacherId === b.id)
                .reduce(
                  (sum, e) => sum + Math.max(0, timeToMinutes(e.endTime) - timeToMinutes(e.startTime)),
                  0
                );
              return loadA - loadB;
            })
          : [null];

      for (const teacherCandidate of sortedTeachers) {
        const balancedDays = [...allowedDays].sort((dayA, dayB) => {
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

        for (const day of balancedDays) {
          const daySlots = classDaySlotsMap?.get(day) ?? [];
          const foundSlot = findContiguousConflictFreeSlot({
            day,
            daySlots,
            blockJp,
            classId: cls.id,
            teacherId: teacherCandidate?.id ?? null,
            room: defaultRoom,
            workingEntries,
          });

          if (foundSlot) {
            workingEntries.push({
              isActive: true,
              dayOfWeek: day,
              startTime: foundSlot.startTime,
              endTime: foundSlot.endTime,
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
              startTime: `${foundSlot.startTime}:00`,
              endTime: `${foundSlot.endTime}:00`,
              room: defaultRoom || null,
              notes: null,
              isActive: true,
            });

            if (!teacherCandidate) {
              unassignedTeacherCount += 1;
            }

            return true;
          }
        }
      }

      return false;
    };

    for (const task of tasks) {
      const placed = placeSingleBlock(
        task.cls,
        task.subj,
        task.candidateTeachers,
        task.blockJp,
        task.isExplicitAssignment
      );

      if (!placed) {
        if (task.blockJp > 1) {
          for (let unit = 0; unit < task.blockJp; unit++) {
            const unitPlaced = placeSingleBlock(
              task.cls,
              task.subj,
              task.candidateTeachers,
              1,
              task.isExplicitAssignment
            );
            if (!unitPlaced) {
              skippedCount += 1;
            }
          }
        } else {
          skippedCount += 1;
        }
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
      assignedByWeeklyHoursCount,
      fallbackSubjectCount,
    };
  },
};