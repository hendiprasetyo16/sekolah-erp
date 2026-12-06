// src/modules/reports/pages/ReportsDashboardPage.tsx
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import {
  Users,
  TrendingUp,
  UserCheck,
  Award,
  FileText,
  FileSpreadsheet,
  RefreshCw,
  AlertCircle,
  Calendar,
  Building2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAuthStore } from '@/modules/auth/store/auth.store';
import { getEffectiveRoles } from '@/modules/admin/types/user-management.types';
import { useTranslation } from '@/hooks/useTranslation';
import { getEnumKey } from '@/constants/translations';
import { reportsService } from '../services/reports.service';

function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(monthStr: string, locale: string): string {
  const [yearPart, monthPart] = monthStr.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  if (!year || !month) return monthStr;
  return new Date(year, month - 1, 1).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });
}

export default function ReportsDashboardPage() {
  const { t, locale } = useTranslation();
  const dateLocale = locale === 'en' ? 'en-US' : 'id-ID';

  const { user, getEffectiveRoles: storeGetEffectiveRoles } = useAuthStore();
  const combinedRoles = useMemo(
    () => Array.from(new Set([...getEffectiveRoles(user), ...storeGetEffectiveRoles()])),
    [user, storeGetEffectiveRoles]
  );
  const isSuperAdmin = combinedRoles.includes('SUPER_ADMIN');

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(user?.schoolId ?? '');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [exportMessage, setExportMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Resolve schoolId untuk user non-SUPER_ADMIN
  const { data: resolvedOwnSchoolId } = useQuery({
    queryKey: ['reports-own-school', user?.id, user?.schoolId],
    queryFn: () => reportsService.resolveUserSchoolId(user?.id ?? '', user?.schoolId),
    enabled: Boolean(user?.id) && !isSuperAdmin,
  });

  // Daftar sekolah untuk SUPER_ADMIN
  const { data: schoolsList = [] } = useQuery({
    queryKey: ['reports-schools-list'],
    queryFn: () => reportsService.listSchools(),
    enabled: isSuperAdmin,
  });

  useEffect(() => {
    if (!isSuperAdmin && resolvedOwnSchoolId) {
      setSelectedSchoolId(resolvedOwnSchoolId);
    }
  }, [isSuperAdmin, resolvedOwnSchoolId]);

  useEffect(() => {
    if (isSuperAdmin && !selectedSchoolId && schoolsList.length > 0) {
      setSelectedSchoolId(schoolsList[0].id);
    }
  }, [isSuperAdmin, selectedSchoolId, schoolsList]);

  // Daftar semester sekolah terpilih
  const { data: semesters = [] } = useQuery({
    queryKey: ['reports-semesters', selectedSchoolId],
    queryFn: () => reportsService.listSemesters(selectedSchoolId),
    enabled: Boolean(selectedSchoolId),
  });

  useEffect(() => {
    if (semesters.length === 0) {
      setSelectedSemesterId('');
      return;
    }
    const stillValid = semesters.some((s) => s.id === selectedSemesterId);
    if (!stillValid) {
      const activeSem = semesters.find((s) => s.isActive) ?? semesters[0];
      setSelectedSemesterId(activeSem.id);
    }
  }, [semesters, selectedSemesterId]);

  const activeSemesterObj = useMemo(
    () => semesters.find((s) => s.id === selectedSemesterId),
    [semesters, selectedSemesterId]
  );

  const formatSemesterType = (type: string) => {
    const key = getEnumKey('semester', type.toUpperCase());
    return key ? t(key) : type;
  };

  const semesterLabel = activeSemesterObj
    ? `${activeSemesterObj.academicYearName} (${formatSemesterType(activeSemesterObj.type)})`
    : t('reports.noSemesterLabel');

  const {
    data: report,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['school-analytics-report', selectedSchoolId, selectedMonth, selectedSemesterId],
    queryFn: () =>
      reportsService.getSchoolAnalyticsReport({
        schoolId: selectedSchoolId,
        month: selectedMonth,
        semesterId: selectedSemesterId || undefined,
        semesterLabel,
      }),
    enabled: Boolean(selectedSchoolId),
  });

  // Terjemahkan label status siswa pada Pie Chart jika service mengembalikan kode enum atau label baku
  const localizedStudentStatuses = useMemo(() => {
    if (!report) return [];
    const labelToEnumMap: Record<string, string> = {
      AKTIF: 'AKTIF',
      Aktif: 'AKTIF',
      LULUS: 'LULUS',
      Lulus: 'LULUS',
      MUTASI_KELUAR: 'MUTASI_KELUAR',
      'Mutasi Keluar': 'MUTASI_KELUAR',
      Mutasi: 'MUTASI_KELUAR',
      DROPOUT: 'DROPOUT',
      Dropout: 'DROPOUT',
      NONAKTIF: 'NONAKTIF',
      Nonaktif: 'NONAKTIF',
    };
    return report.studentStatuses.map((item) => {
      const enumCode = labelToEnumMap[item.name] ?? item.name.toUpperCase();
      const enumKey = getEnumKey('studentStatus', enumCode);
      return {
        ...item,
        displayName: enumKey ? t(enumKey) : item.name,
      };
    });
  }, [report, t]);

  const statCards = useMemo(
    () => [
      {
        label: t('reports.kpiActiveStudents'),
        value: report ? String(report.stats.totalActiveStudents) : '-',
        sub: report
          ? t('reports.kpiTotalRegistered', { count: report.stats.totalAllStudents })
          : '',
        icon: Users,
        color: 'text-emerald-600',
        bg: 'bg-emerald-500/10',
      },
      {
        label: t('reports.kpiAverageAttendance'),
        value: report ? `${report.stats.averageAttendanceRate}%` : '-',
        sub: report
          ? t('reports.kpiAttendanceRecords', { count: report.stats.totalAttendanceRecords })
          : '',
        icon: TrendingUp,
        color: 'text-teal-600',
        bg: 'bg-teal-500/10',
      },
      {
        label: t('reports.kpiAverageScore'),
        value: report ? String(report.stats.averageAcademicScore) : '-',
        sub: semesterLabel,
        icon: Award,
        color: 'text-amber-600',
        bg: 'bg-amber-500/10',
      },
      {
        label: t('reports.kpiTeachersStaff'),
        value: report ? String(report.stats.totalTeachers) : '-',
        sub: t('reports.kpiTeachersSub'),
        icon: UserCheck,
        color: 'text-sky-600',
        bg: 'bg-sky-500/10',
      },
    ],
    [report, semesterLabel, t]
  );

  const handleExportPdf = async () => {
    if (!report) return;
    setIsExportingPdf(true);
    setExportMessage(null);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const monthText = formatMonthLabel(report.month, dateLocale);

      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(t('reports.pdfTitle'), 14, 18);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(t('reports.pdfSchoolLabel', { name: report.schoolName }), 14, 25);
      doc.text(
        t('reports.pdfPeriodLabel', { period: monthText, semester: semesterLabel }),
        14,
        30
      );

      autoTable(doc, {
        startY: 36,
        head: [[t('reports.pdfColIndicator'), t('reports.pdfColValue')]],
        body: [
          [
            t('reports.pdfRowActiveStudents'),
            `${report.stats.totalActiveStudents} / ${report.stats.totalAllStudents}`,
          ],
          [t('reports.pdfRowTeachers'), String(report.stats.totalTeachers)],
          [
            t('reports.pdfRowAvgAttendance'),
            `${report.stats.averageAttendanceRate}% (${report.stats.totalAttendanceRecords} log)`,
          ],
          [
            t('reports.pdfRowAvgScore'),
            `${report.stats.averageAcademicScore} (${semesterLabel})`,
          ],
        ],
        theme: 'grid',
        headStyles: { fillColor: [5, 150, 105] },
      });

      const afterSummaryY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 75;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(t('reports.pdfSectionClassAttendance'), 14, afterSummaryY + 10);

      autoTable(doc, {
        startY: afterSummaryY + 14,
        head: [
          [
            t('reports.pdfColClass'),
            t('reports.pdfColStudents'),
            t('reports.pdfColPresent'),
            t('reports.pdfColLate'),
            t('reports.pdfColPermSick'),
            t('reports.pdfColAlpha'),
            t('reports.pdfColPresentPct'),
          ],
        ],
        body:
          report.attendanceByClass.length > 0
            ? report.attendanceByClass.map((row) => [
              row.className,
              String(row.totalStudents),
              String(row.hadirCount),
              String(row.terlambatCount),
              String(row.izinSakitCount),
              String(row.alpaCount),
              `${row.hadir}%`,
            ])
            : [[t('reports.pdfEmptyClassAttendance'), '-', '-', '-', '-', '-', '-']],
        theme: 'striped',
        headStyles: { fillColor: [5, 150, 105] },
      });

      const afterClassY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(t('reports.pdfSectionTopStudents'), 14, afterClassY + 10);

      autoTable(doc, {
        startY: afterClassY + 14,
        head: [
          [
            t('reports.pdfColRank'),
            t('reports.pdfColNis'),
            t('reports.pdfColStudentName'),
            t('reports.pdfColClass'),
            t('reports.pdfColGradedSubjects'),
            t('reports.pdfColAverage'),
          ],
        ],
        body:
          report.topStudents.length > 0
            ? report.topStudents.map((st, i) => [
              `#${i + 1}`,
              st.nis,
              st.name,
              st.className,
              String(st.subjectCount),
              String(st.averageScore),
            ])
            : [['-', '-', t('reports.pdfEmptyTopStudents'), '-', '-', '-']],
        theme: 'striped',
        headStyles: { fillColor: [13, 148, 136] },
      });

      const safeSchool = report.schoolName.replace(/[^a-zA-Z0-9_-]+/g, '_');
      doc.save(`${t('reports.pdfFilePrefix')}_${safeSchool}_${report.month}.pdf`);
      setExportMessage({ type: 'success', text: t('reports.toastPdfSuccess') });
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('reports.errPdfFailed');
      setExportMessage({ type: 'error', text: msg });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (!report) return;
    setIsExportingExcel(true);
    setExportMessage(null);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();

      const colIndicator = t('reports.pdfColIndicator');
      const colValue = t('reports.pdfColValue');

      const summarySheet = XLSX.utils.json_to_sheet([
        { [colIndicator]: t('reports.excelIndSchoolName'), [colValue]: report.schoolName },
        {
          [colIndicator]: t('reports.excelIndPeriod'),
          [colValue]: formatMonthLabel(report.month, dateLocale),
        },
        { [colIndicator]: t('reports.excelIndSemester'), [colValue]: semesterLabel },
        {
          [colIndicator]: t('reports.excelIndActiveStudents'),
          [colValue]: report.stats.totalActiveStudents,
        },
        {
          [colIndicator]: t('reports.excelIndTotalStudents'),
          [colValue]: report.stats.totalAllStudents,
        },
        { [colIndicator]: t('reports.excelIndTeachers'), [colValue]: report.stats.totalTeachers },
        {
          [colIndicator]: t('reports.excelIndAvgAttendance'),
          [colValue]: report.stats.averageAttendanceRate,
        },
        {
          [colIndicator]: t('reports.excelIndTotalRecords'),
          [colValue]: report.stats.totalAttendanceRecords,
        },
        {
          [colIndicator]: t('reports.excelIndAvgScore'),
          [colValue]: report.stats.averageAcademicScore,
        },
      ]);
      XLSX.utils.book_append_sheet(wb, summarySheet, t('reports.excelSheetSummary'));

      const classSheet = XLSX.utils.json_to_sheet(
        report.attendanceByClass.map((row) => ({
          [t('reports.pdfColClass')]: row.className,
          [t('reports.excelColGradeLevel')]: row.gradeLevel,
          [t('reports.kpiActiveStudents')]: row.totalStudents,
          [t('reports.pdfColPresent')]: row.hadirCount,
          [t('reports.pdfColLate')]: row.terlambatCount,
          [t('reports.pdfColPermSick')]: row.izinSakitCount,
          [t('reports.pdfColAlpha')]: row.alpaCount,
          [t('reports.excelColTotalLogs')]: row.totalLogs,
          [t('reports.excelColPresentPct')]: row.hadir,
        }))
      );
      XLSX.utils.book_append_sheet(wb, classSheet, t('reports.excelSheetClassAttendance'));

      const topSheet = XLSX.utils.json_to_sheet(
        report.topStudents.map((st, idx) => ({
          [t('reports.pdfColRank')]: idx + 1,
          [t('reports.pdfColNis')]: st.nis,
          [t('reports.pdfColStudentName')]: st.name,
          [t('reports.pdfColClass')]: st.className,
          [t('reports.excelColSubjectCount')]: st.subjectCount,
          [t('reports.excelColAvgScore')]: st.averageScore,
        }))
      );
      XLSX.utils.book_append_sheet(wb, topSheet, t('reports.excelSheetTopStudents'));

      const safeSchool = report.schoolName.replace(/[^a-zA-Z0-9_-]+/g, '_');
      XLSX.writeFile(wb, `${t('reports.pdfFilePrefix')}_${safeSchool}_${report.month}.xlsx`);
      setExportMessage({ type: 'success', text: t('reports.toastExcelSuccess') });
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('reports.errExcelFailed');
      setExportMessage({ type: 'error', text: msg });
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t('reports.pageTitle')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">{t('reports.pageSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {isSuperAdmin && schoolsList.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-sm">
              <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
              <select
                aria-label={t('reports.ariaSelectSchool')}
                value={selectedSchoolId}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
                className="bg-transparent text-sm font-medium focus:outline-none"
              >
                {schoolsList.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-sm">
            <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
            <input
              type="month"
              aria-label={t('reports.ariaSelectMonth')}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-sm font-medium focus:outline-none"
            />
          </div>

          {semesters.length > 0 && (
            <select
              aria-label={t('reports.ariaSelectSemester')}
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="rounded-lg border bg-background px-3 py-2 text-sm font-medium focus:outline-none"
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.academicYearName} - {formatSemesterType(sem.type)}
                </option>
              ))}
            </select>
          )}

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => refetch()}
            disabled={isFetching}
            title={t('reports.titleRefresh')}
          >
            <RefreshCw className={cn('w-4 h-4', isFetching && 'animate-spin')} />
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportPdf}
            disabled={!report || isLoading || isExportingPdf}
            className="gap-2 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800/50 dark:text-emerald-400"
          >
            <FileText className="w-4 h-4" />
            {isExportingPdf ? t('reports.btnPreparing') : t('reports.btnPdf')}
          </Button>

          <Button
            type="button"
            onClick={handleExportExcel}
            disabled={!report || isLoading || isExportingExcel}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {isExportingExcel ? t('reports.btnPreparing') : t('reports.btnExcel')}
          </Button>
        </div>
      </div>

      {exportMessage && (
        <div
          role="status"
          className={cn(
            'rounded-xl border px-4 py-3 text-sm font-medium',
            exportMessage.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300'
          )}
        >
          {exportMessage.text}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>
            {t('reports.errLoadReportPrefix')}{' '}
            {error instanceof Error ? error.message : t('reports.errNetworkFallback')}
          </span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {statCards.map((stat, idx) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
          >
            <Card className="border-none shadow-sm bg-linear-to-br from-card to-emerald-50/30 dark:to-emerald-950/10">
              <CardContent className="p-5 flex items-center gap-4">
                <div className={cn('p-3.5 rounded-xl shrink-0', stat.bg)}>
                  <stat.icon className={cn('w-6 h-6', stat.color)} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                  <p className="text-2xl font-bold tracking-tight">
                    {isLoading ? '...' : stat.value}
                  </p>
                  {stat.sub && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{stat.sub}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="border-none shadow-sm lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">{t('reports.chartAttendanceTitle')}</CardTitle>
            <CardDescription>
              {t('reports.chartAttendanceDesc', {
                period: formatMonthLabel(selectedMonth, dateLocale),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-75 flex items-center justify-center text-sm text-muted-foreground">
                {t('reports.chartAttendanceLoading')}
              </div>
            ) : !report || report.attendanceByClass.length === 0 ? (
              <div className="h-75 flex flex-col items-center justify-center text-center text-sm text-muted-foreground">
                <p className="font-medium">{t('reports.chartAttendanceEmptyTitle')}</p>
                <p className="text-xs mt-1">{t('reports.chartAttendanceEmptyDesc')}</p>
              </div>
            ) : (
              <div className="h-75 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.attendanceByClass}
                    margin={{ top: 16, right: 20, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="hsl(var(--border))"
                    />
                    <XAxis
                      dataKey="className"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted)/0.5)' }}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid hsl(var(--border))',
                        backgroundColor: 'hsl(var(--background))',
                      }}
                    />
                    <Legend iconType="circle" />
                    <Bar
                      dataKey="hadir"
                      name={t('reports.legendPresentLate')}
                      stackId="a"
                      fill="#10b981"
                      radius={[0, 0, 4, 4]}
                    />
                    <Bar
                      dataKey="izin"
                      name={t('reports.legendPermissionSick')}
                      stackId="a"
                      fill="#f59e0b"
                    />
                    <Bar
                      dataKey="alpa"
                      name={t('reports.legendAlpha')}
                      stackId="a"
                      fill="#ef4444"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">{t('reports.chartStatusTitle')}</CardTitle>
            <CardDescription>{t('reports.chartStatusDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center">
            {isLoading ? (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">
                {t('reports.chartStatusLoading')}
              </div>
            ) : !report || localizedStudentStatuses.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">
                {t('reports.chartStatusEmpty')}
              </div>
            ) : (
              <>
                <div className="h-50 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={localizedStudentStatuses}
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={80}
                        paddingAngle={4}
                        dataKey="value"
                        nameKey="displayName"
                      >
                        {localizedStudentStatuses.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: 'none',
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-3 w-full mt-4">
                  {localizedStudentStatuses.map((item) => (
                    <div key={item.name} className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-muted-foreground truncate">
                          {item.displayName}
                        </p>
                        <p className="font-semibold text-sm">{item.value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Top 5 Siswa Berprestasi */}
        <Card className="border-none shadow-sm lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              {t('reports.topStudentsTitle', { semester: semesterLabel })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground py-4">
                {t('reports.topStudentsLoading')}
              </p>
            ) : !report || report.topStudents.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                {t('reports.topStudentsEmpty')}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
                {report.topStudents.map((student, idx) => (
                  <div
                    key={student.studentId}
                    className="p-4 rounded-xl border bg-card hover:border-emerald-300 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <Badge
                        variant="secondary"
                        className={cn(
                          idx === 0
                            ? 'bg-amber-100 text-amber-800'
                            : idx === 1
                              ? 'bg-slate-200 text-slate-800'
                              : idx === 2
                                ? 'bg-orange-100 text-orange-800'
                                : 'bg-emerald-50 text-emerald-700'
                        )}
                      >
                        #{idx + 1}
                      </Badge>
                      <span className="text-sm font-bold text-emerald-600">
                        {student.averageScore}
                      </span>
                    </div>
                    <p className="font-semibold text-foreground truncate" title={student.name}>
                      {student.name}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {student.className} •{' '}
                      {t('reports.subjectCountUnit', { count: student.subjectCount })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}