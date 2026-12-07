// src/modules/schedules/types/schedules.types.ts
export type WorkDaysMode = 'FIVE_DAYS' | 'SIX_DAYS';

export type JpDurationMode = 'AUTO' | 'MANUAL';

export type DayOfWeekNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type ScheduleViewTab = 'TODAY' | 'WEEKLY_CLASS' | 'TEACHER_LOAD';

export type DailySortField = 'time' | 'subjectName' | 'className' | 'teacherName';

export type TeacherLoadSortField = 'fullName' | 'subjects' | 'sessionCount' | 'totalMinutes';

export type SortDirection = 'asc' | 'desc';

export type AutoScheduleMode = 'FILL_EMPTY' | 'REPLACE_ALL';

export interface AutoScheduleOptions {
  mode: AutoScheduleMode;
  sessionDurationMinutes: number; // misal 2 JP (70 mnt untuk SD, 80 mnt untuk SMP, 90 mnt untuk SMA)
  jpDurationMinutes?: number; // durasi 1 JP (menit) untuk mode MANUAL atau fallback
  jpDurationMode?: JpDurationMode; // 'AUTO' (per jenjang 35/40/45 mnt) atau 'MANUAL' (seragam)
  sessionsPerSubjectPerWeek: number; // default 1 (fallback jika belum ada penugasan JP resmi)
  includeUnmatchedSubjects: boolean;
  autoAssignRoom: boolean;
  useAssignmentWeeklyHours?: boolean; // default true: gunakan weeklyHours dari teacher_subject_assignments
}

export interface AutoScheduleResult {
  createdCount: number;
  skippedCount: number;
  unassignedTeacherCount: number;
  assignedByWeeklyHoursCount?: number;
  fallbackSubjectCount?: number;
}

export interface ScheduleSchoolContext {
  schoolId: string;
  schoolName: string;
  workDaysMode: WorkDaysMode;
  workStartTime: string;
  workEndTime: string;
  jpDurationMode?: JpDurationMode; // 'AUTO' (per jenjang) atau 'MANUAL' (seragam)
  jpDurationMinutes: number; // durasi standar 1 JP sekolah (menit), misal 35 (SD), 40 (SMP), 45 (SMA)
  academicYearId: string;
  academicYearName: string;
  userId: string;
  primaryRole: string;
  allRoles: string[];
  canManageSchedule: boolean;
  currentTeacherId: string | null;
  linkedClassIds: string[];
}

export interface ScheduleClassOption {
  id: string;
  name: string;
  gradeLevel: number;
  major: string | null;
  homeroomTeacherId: string | null;
}

export interface ScheduleSubjectOption {
  id: string;
  code: string | null;
  name: string;
  category: string;
  sortOrder: number;
}

export interface ScheduleTeacherOption {
  id: string;
  fullName: string;
  gender: 'L' | 'P';
  position: string | null;
  subjects: string | null;
  tugasTambahan: string | null;
  photoUrl: string | null;
  isActive: boolean;
  maxHoursPerWeek?: number;
}

export interface ScheduleEntryItem {
  id: string;
  schoolId: string;
  academicYearId: string;
  classId: string;
  className: string;
  gradeLevel: number;
  subjectId: string | null;
  subjectName: string;
  subjectCode: string | null;
  subjectCategory: string;
  teacherId: string | null;
  teacherName: string;
  dayOfWeek: DayOfWeekNumber;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  room: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface ScheduleEntryPayload {
  id?: string;
  schoolId: string;
  academicYearId: string;
  classId: string;
  subjectId: string;
  teacherId: string | null;
  dayOfWeek: DayOfWeekNumber;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  room: string;
  notes: string;
}

export interface ScheduleConflictInfo {
  type: 'CLASS' | 'TEACHER' | 'ROOM';
  message: string;
}

export interface ScheduleBundleData {
  classes: ScheduleClassOption[];
  subjects: ScheduleSubjectOption[];
  teachers: ScheduleTeacherOption[];
  entries: ScheduleEntryItem[];
}