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
import { reportsService } from '../services/reports.service';

function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(monthStr: string): string {
  const [yearPart, monthPart] = monthStr.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  if (!year || !month) return monthStr;
  return new Date(year, month - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

export default function ReportsDashboardPage() {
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

  const semesterLabel = activeSemesterObj
    ? `${activeSemesterObj.academicYearName} (${activeSemesterObj.type})`
    : 'Belum ada semester';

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

  const statCards = useMemo(
    () => [
      {
        label: 'Siswa Aktif',
        value: report ? String(report.stats.totalActiveStudents) : '-',
        sub: report ? `Total terdaftar: ${report.stats.totalAllStudents}` : '',
        icon: Users,
        color: 'text-emerald-600',
        bg: 'bg-emerald-500/10',
      },
      {
        label: 'Kehadiran Rata-rata',
        value: report ? `${report.stats.averageAttendanceRate}%` : '-',
        sub: report ? `${report.stats.totalAttendanceRecords} catatan presensi` : '',
        icon: TrendingUp,
        color: 'text-teal-600',
        bg: 'bg-teal-500/10',
      },
      {
        label: 'Rata-rata Nilai',
        value: report ? String(report.stats.averageAcademicScore) : '-',
        sub: semesterLabel,
        icon: Award,
        color: 'text-amber-600',
        bg: 'bg-amber-500/10',
      },
      {
        label: 'Guru & Staf',
        value: report ? String(report.stats.totalTeachers) : '-',
        sub: 'Tenaga pendidik & kependidikan',
        icon: UserCheck,
        color: 'text-sky-600',
        bg: 'bg-sky-500/10',
      },
    ],
    [report, semesterLabel]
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
      const monthText = formatMonthLabel(report.month);

      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(`LAPORAN ANALITIK AKADEMIK & PRESENSI`, 14, 18);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Sekolah : ${report.schoolName}`, 14, 25);
      doc.text(`Periode Presensi : ${monthText} | Semester : ${report.semesterLabel}`, 14, 30);

      autoTable(doc, {
        startY: 36,
        head: [['Indikator', 'Nilai']],
        body: [
          ['Siswa Aktif / Total Terdaftar', `${report.stats.totalActiveStudents} / ${report.stats.totalAllStudents}`],
          ['Guru & Staf Terdaftar', String(report.stats.totalTeachers)],
          ['Kehadiran Rata-rata Bulan Ini', `${report.stats.averageAttendanceRate}% (${report.stats.totalAttendanceRecords} log)`],
          ['Rata-rata Nilai Semester', `${report.stats.averageAcademicScore} (${report.semesterLabel})`],
        ],
        theme: 'grid',
        headStyles: { fillColor: [5, 150, 105] },
      });

      const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 75;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Rekap Kehadiran Siswa Per Kelas', 14, afterSummaryY + 10);

      autoTable(doc, {
        startY: afterSummaryY + 14,
        head: [['Kelas', 'Siswa', 'Hadir', 'Terlambat', 'Izin/Sakit', 'Alpa', '% Hadir']],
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
            : [['Belum ada data presensi pada periode ini', '-', '-', '-', '-', '-', '-']],
        theme: 'striped',
        headStyles: { fillColor: [5, 150, 105] },
      });

      const afterClassY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Top 5 Siswa Berprestasi', 14, afterClassY + 10);

      autoTable(doc, {
        startY: afterClassY + 14,
        head: [['Peringkat', 'NIS', 'Nama Siswa', 'Kelas', 'Mapel Dinilai', 'Rata-rata']],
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
            : [['-', '-', 'Belum ada data nilai pada semester ini', '-', '-', '-']],
        theme: 'striped',
        headStyles: { fillColor: [13, 148, 136] },
      });

      const safeSchool = report.schoolName.replace(/[^a-zA-Z0-9_-]+/g, '_');
      doc.save(`Laporan_Sekolah_${safeSchool}_${report.month}.pdf`);
      setExportMessage({ type: 'success', text: 'File laporan PDF berhasil diunduh.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file PDF.';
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

      const summarySheet = XLSX.utils.json_to_sheet([
        { Indikator: 'Nama Sekolah', Nilai: report.schoolName },
        { Indikator: 'Periode Presensi', Nilai: formatMonthLabel(report.month) },
        { Indikator: 'Semester', Nilai: report.semesterLabel },
        { Indikator: 'Siswa Aktif', Nilai: report.stats.totalActiveStudents },
        { Indikator: 'Total Siswa Terdaftar', Nilai: report.stats.totalAllStudents },
        { Indikator: 'Guru & Staf', Nilai: report.stats.totalTeachers },
        { Indikator: 'Kehadiran Rata-rata (%)', Nilai: report.stats.averageAttendanceRate },
        { Indikator: 'Total Catatan Presensi', Nilai: report.stats.totalAttendanceRecords },
        { Indikator: 'Rata-rata Nilai Semester', Nilai: report.stats.averageAcademicScore },
      ]);
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan');

      const classSheet = XLSX.utils.json_to_sheet(
        report.attendanceByClass.map((row) => ({
          Kelas: row.className,
          Tingkat: row.gradeLevel,
          'Siswa Aktif': row.totalStudents,
          Hadir: row.hadirCount,
          Terlambat: row.terlambatCount,
          'Izin / Sakit': row.izinSakitCount,
          Alpa: row.alpaCount,
          'Total Log': row.totalLogs,
          'Persentase Hadir (%)': row.hadir,
        }))
      );
      XLSX.utils.book_append_sheet(wb, classSheet, 'Kehadiran Per Kelas');

      const topSheet = XLSX.utils.json_to_sheet(
        report.topStudents.map((st, idx) => ({
          Peringkat: idx + 1,
          NIS: st.nis,
          'Nama Siswa': st.name,
          Kelas: st.className,
          'Jumlah Mapel': st.subjectCount,
          'Nilai Rata-rata': st.averageScore,
        }))
      );
      XLSX.utils.book_append_sheet(wb, topSheet, 'Siswa Berprestasi');

      const safeSchool = report.schoolName.replace(/[^a-zA-Z0-9_-]+/g, '_');
      XLSX.writeFile(wb, `Laporan_Sekolah_${safeSchool}_${report.month}.xlsx`);
      setExportMessage({ type: 'success', text: 'File laporan Excel (.xlsx) berhasil diunduh.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file Excel.';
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
            Laporan & Analitik
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Statistik presensi dan performa akademik nyata per unit sekolah
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {isSuperAdmin && schoolsList.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-sm">
              <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
              <select
                aria-label="Pilih Sekolah"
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
              aria-label="Pilih Bulan Laporan"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-sm font-medium focus:outline-none"
            />
          </div>

          {semesters.length > 0 && (
            <select
              aria-label="Pilih Semester"
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="rounded-lg border bg-background px-3 py-2 text-sm font-medium focus:outline-none"
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.academicYearName} - {sem.type}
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
            title="Muat ulang data"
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
            {isExportingPdf ? 'Menyiapkan...' : 'PDF'}
          </Button>

          <Button
            type="button"
            onClick={handleExportExcel}
            disabled={!report || isLoading || isExportingExcel}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {isExportingExcel ? 'Menyiapkan...' : 'Excel'}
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
            Gagal memuat laporan sekolah:{' '}
            {error instanceof Error ? error.message : 'Terjadi kesalahan jaringan.'}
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
            <CardTitle className="text-lg">Rekap Kehadiran Per Kelas</CardTitle>
            <CardDescription>
              Persentase kehadiran siswa periode {formatMonthLabel(selectedMonth)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-75 flex items-center justify-center text-sm text-muted-foreground">
                Memuat grafik kehadiran...
              </div>
            ) : !report || report.attendanceByClass.length === 0 ? (
              <div className="h-75 flex flex-col items-center justify-center text-center text-sm text-muted-foreground">
                <p className="font-medium">Belum ada catatan presensi siswa pada bulan ini</p>
                <p className="text-xs mt-1">
                  Data otomatis muncul setelah siswa melakukan scan Kiosk atau presensi kelas.
                </p>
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
                      name="Hadir & Terlambat (%)"
                      stackId="a"
                      fill="#10b981"
                      radius={[0, 0, 4, 4]}
                    />
                    <Bar dataKey="izin" name="Izin & Sakit (%)" stackId="a" fill="#f59e0b" />
                    <Bar
                      dataKey="alpa"
                      name="Alpa (%)"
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
            <CardTitle className="text-lg">Distribusi Status Siswa</CardTitle>
            <CardDescription>Komposisi data induk siswa sekolah</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center">
            {isLoading ? (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">
                Memuat distribusi siswa...
              </div>
            ) : !report || report.studentStatuses.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">
                Belum ada data siswa terdaftar
              </div>
            ) : (
              <>
                <div className="h-50 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={report.studentStatuses}
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={80}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {report.studentStatuses.map((entry) => (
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
                  {report.studentStatuses.map((item) => (
                    <div key={item.name} className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-muted-foreground truncate">{item.name}</p>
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
              Top 5 Siswa Berprestasi ({semesterLabel})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground py-4">Menghitung peringkat nilai...</p>
            ) : !report || report.topStudents.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                Belum ada nilai akademik yang diinput untuk semester terpilih.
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
                      {student.className} • {student.subjectCount} mapel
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