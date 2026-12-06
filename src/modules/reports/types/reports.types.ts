// src/modules/reports/types/reports.types.ts

export interface ReportSchoolOption {
  id: string;
  name: string;
}

export interface ReportSemesterOption {
  id: string;
  academicYearId: string;
  academicYearName: string;
  type: 'GANJIL' | 'GENAP' | string;
  isActive: boolean;
}

export interface ReportSummaryStats {
  totalActiveStudents: number;
  totalAllStudents: number;
  totalTeachers: number;
  averageAttendanceRate: number; // 0 - 100
  averageAcademicScore: number; // 0 - 100
  totalAttendanceRecords: number;
}

export interface ClassAttendanceReportItem {
  classId: string;
  className: string;
  gradeLevel: string;
  totalStudents: number;
  hadirCount: number;
  terlambatCount: number;
  izinSakitCount: number;
  alpaCount: number;
  totalLogs: number;
  // Persentase untuk grafik stacked bar (total = 100% jika ada log)
  hadir: number;
  izin: number;
  alpa: number;
}

export interface StudentStatusReportItem {
  name: string;
  value: number;
  color: string;
}

export interface TopStudentReportItem {
  studentId: string;
  nis: string;
  name: string;
  className: string;
  subjectCount: number;
  averageScore: number;
}

export interface SchoolAnalyticsReport {
  schoolId: string;
  schoolName: string;
  month: string; // YYYY-MM
  semesterLabel: string;
  stats: ReportSummaryStats;
  attendanceByClass: ClassAttendanceReportItem[];
  studentStatuses: StudentStatusReportItem[];
  topStudents: TopStudentReportItem[];
}