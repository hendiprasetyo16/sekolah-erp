// src/modules/reports/services/reports.service.ts
import { supabase } from '@/services/supabase.client';
import type {
  ClassAttendanceReportItem,
  ReportSchoolOption,
  ReportSemesterOption,
  SchoolAnalyticsReport,
  StudentStatusReportItem,
  TopStudentReportItem,
} from '../types/reports.types';

const PAGE_SIZE = 1000;
const MAX_PAGES = 50;

interface RawStudentRow {
  id: string;
  nis: string | null;
  fullName: string;
  classId: string | null;
  status: string | null;
}

interface RawClassRow {
  id: string;
  name: string;
  gradeLevel: string | null;
}

interface RawAttendanceRow {
  studentId: string | null;
  status: string | null;
}

interface RawGradeRow {
  studentId: string;
  formativeAvg: number | null;
  stsScore: number | null;
  sasScore: number | null;
  finalScore: number | null;
}

function getMonthDateRange(monthStr: string): { startDate: string; endDate: string } {
  const [yearPart, monthPart] = monthStr.split('-');
  const year = Number(yearPart) || new Date().getFullYear();
  const month = Number(monthPart) || new Date().getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();

  const mm = String(month).padStart(2, '0');
  const ddEnd = String(lastDay).padStart(2, '0');

  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${ddEnd}`,
  };
}

function normalizeStudentStatusLabel(rawStatus: string | null): {
  label: string;
  color: string;
  isActive: boolean;
} {
  const upper = (rawStatus ?? 'AKTIF').trim().toUpperCase();
  if (upper === 'AKTIF') {
    return { label: 'Aktif', color: '#10b981', isActive: true };
  }
  if (upper === 'LULUS') {
    return { label: 'Lulus', color: '#3b82f6', isActive: false };
  }
  if (upper === 'MUTASI' || upper === 'PINDAH') {
    return { label: 'Mutasi / Pindah', color: '#f59e0b', isActive: false };
  }
  if (upper === 'DO' || upper === 'KELUAR' || upper === 'NONAKTIF') {
    return { label: 'Keluar / Nonaktif', color: '#ef4444', isActive: false };
  }
  return { label: upper, color: '#64748b', isActive: false };
}

function resolveNumericGrade(row: RawGradeRow): number | null {
  const candidates = [row.finalScore, row.stsScore, row.sasScore, row.formativeAvg];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val;
    }
  }
  return null;
}

async function fetchPaginatedAttendance(
  schoolId: string,
  startDate: string,
  endDate: string
): Promise<RawAttendanceRow[]> {
  const allRows: RawAttendanceRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from('attendances')
      .select('studentId, status')
      .eq('schoolId', schoolId)
      .eq('type', 'SISWA')
      .gte('date', startDate)
      .lte('date', endDate)
      .range(from, to);

    if (error) throw error;
    const batch = (data ?? []) as RawAttendanceRow[];
    allRows.push(...batch);

    if (batch.length < PAGE_SIZE) break;
  }

  return allRows;
}

async function fetchPaginatedGrades(
  schoolId: string,
  semesterId: string
): Promise<RawGradeRow[]> {
  const allRows: RawGradeRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from('student_grades')
      .select('studentId, formativeAvg, stsScore, sasScore, finalScore')
      .eq('schoolId', schoolId)
      .eq('semesterId', semesterId)
      .range(from, to);

    if (error) throw error;
    const batch = (data ?? []) as RawGradeRow[];
    allRows.push(...batch);

    if (batch.length < PAGE_SIZE) break;
  }

  return allRows;
}

export const reportsService = {
  async resolveUserSchoolId(userId: string, fallbackSchoolId?: string | null): Promise<string> {
    if (fallbackSchoolId && fallbackSchoolId.trim()) {
      return fallbackSchoolId.trim();
    }

    const { data, error } = await supabase
      .from('users')
      .select('schoolId')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    return typeof data?.schoolId === 'string' ? data.schoolId.trim() : '';
  },

  async listSchools(): Promise<ReportSchoolOption[]> {
    const { data, error } = await supabase
      .from('schools')
      .select('id, name')
      .order('name', { ascending: true });

    if (error) throw error;
    return (data ?? []) as ReportSchoolOption[];
  },

  async listSemesters(schoolId: string): Promise<ReportSemesterOption[]> {
    const [yearsRes, semestersRes] = await Promise.all([
      supabase
        .from('academic_years')
        .select('id, name, isActive')
        .eq('schoolId', schoolId)
        .order('startYear', { ascending: false }),
      supabase
        .from('semesters')
        .select('id, academicYearId, type, isActive')
        .eq('schoolId', schoolId)
        .order('type', { ascending: true }),
    ]);

    if (yearsRes.error) throw yearsRes.error;
    if (semestersRes.error) throw semestersRes.error;

    const yearMap = new Map<string, string>();
    for (const y of yearsRes.data ?? []) {
      yearMap.set(String(y.id), String(y.name ?? ''));
    }

    return (semestersRes.data ?? []).map((s) => ({
      id: String(s.id),
      academicYearId: String(s.academicYearId),
      academicYearName: yearMap.get(String(s.academicYearId)) ?? '-',
      type: String(s.type ?? 'GANJIL'),
      isActive: Boolean(s.isActive),
    }));
  },

  async getSchoolAnalyticsReport(params: {
    schoolId: string;
    month: string; // YYYY-MM
    semesterId?: string;
    semesterLabel?: string;
  }): Promise<SchoolAnalyticsReport> {
    const { schoolId, month, semesterId, semesterLabel } = params;
    const { startDate, endDate } = getMonthDateRange(month);

    const [schoolRes, classesRes, studentsRes, teachersCountRes, attendanceRows, gradeRows] =
      await Promise.all([
        supabase.from('schools').select('id, name').eq('id', schoolId).maybeSingle(),
        supabase
          .from('classes')
          .select('id, name, gradeLevel')
          .eq('schoolId', schoolId)
          .order('gradeLevel', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('students')
          .select('id, nis, fullName, classId, status')
          .eq('schoolId', schoolId),
        supabase
          .from('teachers')
          .select('id', { count: 'exact', head: true })
          .eq('schoolId', schoolId),
        fetchPaginatedAttendance(schoolId, startDate, endDate),
        semesterId ? fetchPaginatedGrades(schoolId, semesterId) : Promise.resolve([]),
      ]);

    if (schoolRes.error) throw schoolRes.error;
    if (classesRes.error) throw classesRes.error;
    if (studentsRes.error) throw studentsRes.error;
    if (teachersCountRes.error) throw teachersCountRes.error;

    const schoolName = String(schoolRes.data?.name ?? 'Sekolah');
    const classes = (classesRes.data ?? []) as RawClassRow[];
    const students = (studentsRes.data ?? []) as RawStudentRow[];

    const classMap = new Map<string, RawClassRow>();
    for (const cls of classes) {
      classMap.set(cls.id, cls);
    }

    const studentMap = new Map<string, RawStudentRow>();
    const studentCountByClass = new Map<string, number>();
    const statusBucket = new Map<string, { value: number; color: string }>();
    let totalActiveStudents = 0;

    for (const st of students) {
      studentMap.set(st.id, st);
      const norm = normalizeStudentStatusLabel(st.status);
      if (norm.isActive) {
        totalActiveStudents += 1;
        if (st.classId) {
          studentCountByClass.set(st.classId, (studentCountByClass.get(st.classId) ?? 0) + 1);
        }
      }
      const existingBucket = statusBucket.get(norm.label);
      if (existingBucket) {
        existingBucket.value += 1;
      } else {
        statusBucket.set(norm.label, { value: 1, color: norm.color });
      }
    }

    const studentStatuses: StudentStatusReportItem[] = Array.from(statusBucket.entries()).map(
      ([name, info]) => ({
        name,
        value: info.value,
        color: info.color,
      })
    );

    // Agregasi kehadiran per kelas
    interface ClassAttAcc {
      hadirCount: number;
      terlambatCount: number;
      izinSakitCount: number;
      alpaCount: number;
    }

    const classAttMap = new Map<string, ClassAttAcc>();
    for (const cls of classes) {
      classAttMap.set(cls.id, {
        hadirCount: 0,
        terlambatCount: 0,
        izinSakitCount: 0,
        alpaCount: 0,
      });
    }

    let totalPresentAll = 0;
    let totalValidAttendanceLogs = 0;

    for (const att of attendanceRows) {
      const statusUpper = (att.status ?? '').trim().toUpperCase();
      if (!statusUpper) continue;

      const student = att.studentId ? studentMap.get(att.studentId) : undefined;
      const clsId = student?.classId ?? null;
      const acc = clsId ? classAttMap.get(clsId) : undefined;

      if (statusUpper === 'HADIR') {
        totalPresentAll += 1;
        totalValidAttendanceLogs += 1;
        if (acc) acc.hadirCount += 1;
      } else if (statusUpper === 'TERLAMBAT') {
        totalPresentAll += 1;
        totalValidAttendanceLogs += 1;
        if (acc) acc.terlambatCount += 1;
      } else if (statusUpper === 'IZIN' || statusUpper === 'SAKIT') {
        totalValidAttendanceLogs += 1;
        if (acc) acc.izinSakitCount += 1;
      } else if (statusUpper === 'ALPA') {
        totalValidAttendanceLogs += 1;
        if (acc) acc.alpaCount += 1;
      }
    }

    const attendanceByClass: ClassAttendanceReportItem[] = classes
      .map((cls) => {
        const acc = classAttMap.get(cls.id) ?? {
          hadirCount: 0,
          terlambatCount: 0,
          izinSakitCount: 0,
          alpaCount: 0,
        };
        const totalLogs =
          acc.hadirCount + acc.terlambatCount + acc.izinSakitCount + acc.alpaCount;
        const presentTotal = acc.hadirCount + acc.terlambatCount;

        const hadirPct = totalLogs > 0 ? Math.round((presentTotal / totalLogs) * 100) : 0;
        const izinPct = totalLogs > 0 ? Math.round((acc.izinSakitCount / totalLogs) * 100) : 0;
        const alpaPct =
          totalLogs > 0 ? Math.max(0, 100 - hadirPct - izinPct) : 0;

        return {
          classId: cls.id,
          className: cls.name,
          gradeLevel: cls.gradeLevel ?? '-',
          totalStudents: studentCountByClass.get(cls.id) ?? 0,
          hadirCount: acc.hadirCount,
          terlambatCount: acc.terlambatCount,
          izinSakitCount: acc.izinSakitCount,
          alpaCount: acc.alpaCount,
          totalLogs,
          hadir: hadirPct,
          izin: izinPct,
          alpa: alpaPct,
        };
      })
      .filter((item) => item.totalStudents > 0 || item.totalLogs > 0);

    // Agregasi nilai akademik & Top 5 siswa berprestasi
    const scoreByStudent = new Map<string, { sum: number; count: number }>();
    let totalScoreSum = 0;
    let totalScoreCount = 0;

    for (const gr of gradeRows) {
      const numericScore = resolveNumericGrade(gr);
      if (numericScore === null) continue;

      totalScoreSum += numericScore;
      totalScoreCount += 1;

      const existing = scoreByStudent.get(gr.studentId);
      if (existing) {
        existing.sum += numericScore;
        existing.count += 1;
      } else {
        scoreByStudent.set(gr.studentId, { sum: numericScore, count: 1 });
      }
    }

    const topStudents: TopStudentReportItem[] = Array.from(scoreByStudent.entries())
      .map(([studentId, agg]) => {
        const st = studentMap.get(studentId);
        if (!st) return null;
        const cls = st.classId ? classMap.get(st.classId) : undefined;
        return {
          studentId,
          nis: st.nis ?? '-',
          name: st.fullName,
          className: cls?.name ?? 'Belum ada kelas',
          subjectCount: agg.count,
          averageScore: Number((agg.sum / agg.count).toFixed(2)),
        };
      })
      .filter((item): item is TopStudentReportItem => item !== null)
      .sort((a, b) => b.averageScore - a.averageScore)
      .slice(0, 5);

    const averageAttendanceRate =
      totalValidAttendanceLogs > 0
        ? Number(((totalPresentAll / totalValidAttendanceLogs) * 100).toFixed(1))
        : 0;

    const averageAcademicScore =
      totalScoreCount > 0 ? Number((totalScoreSum / totalScoreCount).toFixed(1)) : 0;

    return {
      schoolId,
      schoolName,
      month,
      semesterLabel: semesterLabel ?? 'Semua Semester',
      stats: {
        totalActiveStudents,
        totalAllStudents: students.length,
        totalTeachers: teachersCountRes.count ?? 0,
        averageAttendanceRate,
        averageAcademicScore,
        totalAttendanceRecords: totalValidAttendanceLogs,
      },
      attendanceByClass,
      studentStatuses,
      topStudents,
    };
  },
};