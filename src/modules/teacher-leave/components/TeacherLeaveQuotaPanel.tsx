// src/modules/teacher-leave/components/TeacherLeaveQuotaPanel.tsx
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    CalendarCheck2,
    CheckCircle2,
    Edit3,
    FilterX,
    Info,
    Loader2,
    RefreshCw,
    RotateCcw,
    Scale,
    Search,
    Sparkles,
    Users,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

import { useTranslation } from '@/hooks/useTranslation';
import { Button } from '@/components/ui/button';
import { teacherLeaveService } from '../services/teacher-leave.service';
import {
    DEFAULT_ANNUAL_LEAVE_QUOTA,
    MAX_CARRY_OVER_LEAVE_DAYS,
    type ApplyDefaultQuotaMode,
    type TeacherLeaveQuotaWithTeacher,
    type TeacherSummaryRef,
} from '../types/teacher-leave.types';
import {
    DEFAULT_PAGE_SIZE_OPTIONS,
    LeaveTablePagination,
} from './LeaveTablePagination';

interface TeacherLeaveQuotaPanelProps {
    schoolId: string;
    year: number;
    onYearChange: (year: number) => void;
    canManageQuotas: boolean;
    onQuotaUpdated?: () => void;
}

type QuotaSortKey =
    | 'fullName'
    | 'annualQuota'
    | 'carriedOver'
    | 'usedDays'
    | 'remainingDays';

type QuotaBalanceFilter = 'ALL' | 'AVAILABLE' | 'LOW' | 'EMPTY';

function TeacherQuotaAvatar({
    fullName,
    photoUrl,
}: {
    fullName: string;
    photoUrl?: string | null;
}) {
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
        setImgError(false);
    }, [photoUrl]);

    const initial = (fullName || 'P').trim().charAt(0).toUpperCase() || 'P';

    if (photoUrl && !imgError) {
        return (
            <img
                src={photoUrl}
                alt={fullName}
                onError={() => setImgError(true)}
                className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
            />
        );
    }

    return (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {initial}
        </div>
    );
}

export function TeacherLeaveQuotaPanel({
    schoolId,
    year,
    onYearChange,
    canManageQuotas,
    onQuotaUpdated,
}: TeacherLeaveQuotaPanelProps) {
    const { t, locale } = useTranslation();
    const isId = locale === 'id';

    const [quotas, setQuotas] = useState<TeacherLeaveQuotaWithTeacher[]>([]);
    const [activeTeachers, setActiveTeachers] = useState<TeacherSummaryRef[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [isSyncing, setIsSyncing] = useState<boolean>(false);

    // Filter, Sorting & Pagination State
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [balanceFilter, setBalanceFilter] = useState<QuotaBalanceFilter>('ALL');
    const [sortKey, setSortKey] = useState<QuotaSortKey>('fullName');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [pageSize, setPageSize] = useState<number>(10);

    // Modal Isi Jatah Default Regulasi (Bulk)
    const [isDefaultModalOpen, setIsDefaultModalOpen] = useState<boolean>(false);
    const [defaultApplyMode, setDefaultApplyMode] =
        useState<ApplyDefaultQuotaMode>('MISSING_OR_ZERO');
    const [includeCarryOver, setIncludeCarryOver] = useState<boolean>(false);
    const [isApplyingDefault, setIsApplyingDefault] = useState<boolean>(false);

    // Modal Edit Kuota Perorangan
    const [editingQuota, setEditingQuota] =
        useState<TeacherLeaveQuotaWithTeacher | null>(null);
    const [annualQuotaInput, setAnnualQuotaInput] = useState<string>(
        String(DEFAULT_ANNUAL_LEAVE_QUOTA)
    );
    const [carriedOverInput, setCarriedOverInput] = useState<string>('0');
    const [notesInput, setNotesInput] = useState<string>('');
    const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

    // Mencegah auto-inisialisasi berulang pada sekolah & tahun yang sama
    const autoInitializedKeysRef = useRef<Set<string>>(new Set());

    const currentYear = new Date().getFullYear();
    const availableYears = useMemo(
        () => [currentYear - 1, currentYear, currentYear + 1],
        [currentYear]
    );

    const loadQuotas = useCallback(async (): Promise<void> => {
        if (!schoolId) return;
        setIsLoading(true);
        try {
            const [initialList, teachersList] = await Promise.all([
                teacherLeaveService.getSchoolQuotas(schoolId, year),
                teacherLeaveService.getActiveSchoolTeachers(schoolId),
            ]);

            setActiveTeachers(teachersList);
            let finalList = initialList;

            // Auto-isi jatah default regulasi (12 hari) bila tahun terpilih belum memiliki data kuota sama sekali
            const autoKey = `${schoolId}:${year}`;
            if (
                finalList.length === 0 &&
                teachersList.length > 0 &&
                canManageQuotas &&
                !autoInitializedKeysRef.current.has(autoKey)
            ) {
                autoInitializedKeysRef.current.add(autoKey);
                const initializedCount =
                    await teacherLeaveService.initializeSchoolQuotasForYear(
                        schoolId,
                        year
                    );
                if (initializedCount > 0) {
                    finalList = await teacherLeaveService.getSchoolQuotas(
                        schoolId,
                        year
                    );
                    toast.success(
                        isId
                            ? `Jatah cuti default regulasi (${DEFAULT_ANNUAL_LEAVE_QUOTA} hari) otomatis diisi untuk ${initializedCount} PTK aktif.`
                            : `Default regulatory leave quota (${DEFAULT_ANNUAL_LEAVE_QUOTA} days) auto-populated for ${initializedCount} active staff.`
                    );
                    onQuotaUpdated?.();
                }
            }

            setQuotas(finalList);
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : isId
                        ? 'Gagal memuat daftar kuota cuti PTK.'
                        : 'Failed to load staff leave quotas.'
            );
        } finally {
            setIsLoading(false);
        }
    }, [schoolId, year, canManageQuotas, isId, onQuotaUpdated]);

    useEffect(() => {
        void loadQuotas();
    }, [loadQuotas]);

    // Tutup modal dengan tombol Escape
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (editingQuota && !isSavingEdit) {
                setEditingQuota(null);
            } else if (isDefaultModalOpen && !isApplyingDefault) {
                setIsDefaultModalOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [editingQuota, isSavingEdit, isDefaultModalOpen, isApplyingDefault]);

    // Reset ke halaman 1 setiap kali filter/search/sorting/pageSize/tahun berubah
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, balanceFilter, sortKey, sortDirection, pageSize, year, schoolId]);

    const handleSyncAllActiveTeachers = async (): Promise<void> => {
        if (!schoolId || !canManageQuotas) return;
        setIsSyncing(true);
        try {
            const syncedCount = await teacherLeaveService.initializeSchoolQuotasForYear(
                schoolId,
                year
            );
            toast.success(
                t('teacherLeave.toastQuotasSynced')
                    .replace('{year}', String(year))
                    .replace('{count}', String(syncedCount))
            );
            await loadQuotas();
            onQuotaUpdated?.();
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : isId
                        ? 'Gagal menyinkronkan kuota PTK.'
                        : 'Failed to sync staff quotas.'
            );
        } finally {
            setIsSyncing(false);
        }
    };

    const handleApplyDefaultRegulation = async (
        e: React.FormEvent
    ): Promise<void> => {
        e.preventDefault();
        if (!schoolId || !canManageQuotas) return;

        setIsApplyingDefault(true);
        try {
            const result = await teacherLeaveService.applyDefaultRegulatoryQuotas({
                schoolId,
                year,
                mode: defaultApplyMode,
                includeCarryOverFromPrevYear: includeCarryOver,
            });

            if (result.totalActiveTeachers === 0) {
                toast.info(
                    isId
                        ? 'Belum ada data PTK aktif pada sekolah ini.'
                        : 'No active staff records found in this school.'
                );
            } else {
                const baseMsg = isId
                    ? `Jatah default ${DEFAULT_ANNUAL_LEAVE_QUOTA} hari diterapkan (${result.updatedCount} diperbarui dari ${result.totalActiveTeachers} PTK aktif).`
                    : `Default ${DEFAULT_ANNUAL_LEAVE_QUOTA}-day quota applied (${result.updatedCount} updated out of ${result.totalActiveTeachers} active staff).`;

                const skippedMsg =
                    result.skippedProtectedCount > 0
                        ? isId
                            ? ` ${result.skippedProtectedCount} PTK dilewati karena hari terpakai melebihi kuota default.`
                            : ` ${result.skippedProtectedCount} staff skipped because used days exceed default quota.`
                        : '';

                toast.success(`${baseMsg}${skippedMsg}`);
            }

            setIsDefaultModalOpen(false);
            await loadQuotas();
            onQuotaUpdated?.();
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : isId
                        ? 'Gagal menerapkan jatah cuti default.'
                        : 'Failed to apply default leave quota.'
            );
        } finally {
            setIsApplyingDefault(false);
        }
    };

    const openEditModal = (item: TeacherLeaveQuotaWithTeacher): void => {
        setEditingQuota(item);
        setAnnualQuotaInput(String(item.annualQuota));
        setCarriedOverInput(String(item.carriedOver));
        setNotesInput(item.notes ?? '');
    };

    const handleSaveQuotaEdit = async (event: React.FormEvent): Promise<void> => {
        event.preventDefault();
        if (!editingQuota) return;

        const parsedAnnual = Math.max(0, Math.floor(Number(annualQuotaInput) || 0));
        const parsedCarry = Math.max(0, Math.floor(Number(carriedOverInput) || 0));
        const totalAvailable = parsedAnnual + parsedCarry;

        if (totalAvailable < editingQuota.usedDays) {
            toast.error(
                t('teacherLeave.errQuotaBelowUsed')
                    .replace('{total}', String(totalAvailable))
                    .replace('{used}', String(editingQuota.usedDays))
            );
            return;
        }

        setIsSavingEdit(true);
        try {
            await teacherLeaveService.updateTeacherQuota({
                quotaId: editingQuota.id,
                schoolId,
                annualQuota: parsedAnnual,
                carriedOver: parsedCarry,
                notes: notesInput.trim() || null,
            });

            toast.success(t('teacherLeave.toastQuotaUpdated'));
            setEditingQuota(null);
            await loadQuotas();
            onQuotaUpdated?.();
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : isId
                        ? 'Gagal memperbarui kuota cuti PTK.'
                        : 'Failed to update staff leave quota.'
            );
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleSortColumn = (key: QuotaSortKey) => {
        if (sortKey === key) {
            setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortKey(key);
            setSortDirection(key === 'fullName' ? 'asc' : 'desc');
        }
    };

    const renderSortIcon = (key: QuotaSortKey) => {
        if (sortKey !== key) {
            return <ArrowUpDown size={13} className="ml-1 inline opacity-45" />;
        }
        return sortDirection === 'asc' ? (
            <ArrowUp
                size={13}
                className="ml-1 inline text-emerald-600 dark:text-emerald-400"
            />
        ) : (
            <ArrowDown
                size={13}
                className="ml-1 inline text-emerald-600 dark:text-emerald-400"
            />
        );
    };

    // Ringkasan Statistik & Deteksi PTK Belum Terdaftar Kuota
    const summaryStats = useMemo(() => {
        const totalStaff = quotas.length;
        const totalAllocated = quotas.reduce(
            (sum, q) => sum + q.annualQuota + q.carriedOver,
            0
        );
        const totalUsed = quotas.reduce((sum, q) => sum + q.usedDays, 0);
        const totalRemaining = quotas.reduce((sum, q) => sum + q.remainingDays, 0);
        const zeroAnnualCount = quotas.filter((q) => q.annualQuota <= 0).length;

        const existingTeacherIds = new Set(quotas.map((q) => q.teacherId));
        const missingActiveTeachersCount = activeTeachers.filter(
            (teacher) => !existingTeacherIds.has(teacher.id)
        ).length;

        return {
            totalStaff,
            totalAllocated,
            totalUsed,
            totalRemaining,
            zeroAnnualCount,
            missingActiveTeachersCount,
        };
    }, [quotas, activeTeachers]);

    // Estimasi dampak saat Modal Isi Jatah Default terbuka
    const bulkApplyPreview = useMemo(() => {
        const activeIds = new Set(activeTeachers.map((t) => t.id));
        const activeQuotaRows = quotas.filter((q) => activeIds.has(q.teacherId));

        let willBeAffectedCount = summaryStats.missingActiveTeachersCount;
        let protectedSkipCount = 0;

        for (const row of activeQuotaRows) {
            const targetAnnual =
                defaultApplyMode === 'ALL_ACTIVE'
                    ? DEFAULT_ANNUAL_LEAVE_QUOTA
                    : row.annualQuota <= 0
                        ? DEFAULT_ANNUAL_LEAVE_QUOTA
                        : row.annualQuota;

            if (targetAnnual + row.carriedOver < row.usedDays) {
                protectedSkipCount += 1;
            } else if (targetAnnual !== row.annualQuota || includeCarryOver) {
                willBeAffectedCount += 1;
            }
        }

        return {
            totalActiveCount: activeTeachers.length,
            willBeAffectedCount,
            protectedSkipCount,
        };
    }, [
        activeTeachers,
        quotas,
        summaryStats.missingActiveTeachersCount,
        defaultApplyMode,
        includeCarryOver,
    ]);

    // Simulasi perhitungan sisa kuota di Modal Edit Perorangan
    const editModalPreview = useMemo(() => {
        if (!editingQuota) return null;
        const parsedAnnual = Math.max(0, Math.floor(Number(annualQuotaInput) || 0));
        const parsedCarry = Math.max(0, Math.floor(Number(carriedOverInput) || 0));
        const totalAvailable = parsedAnnual + parsedCarry;
        const newRemaining = totalAvailable - editingQuota.usedDays;
        return {
            parsedAnnual,
            parsedCarry,
            totalAvailable,
            newRemaining,
            isInvalid: newRemaining < 0,
        };
    }, [editingQuota, annualQuotaInput, carriedOverInput]);

    // Filter + Urutkan Data
    const processedQuotas = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();

        const filtered = quotas.filter((item) => {
            if (balanceFilter === 'AVAILABLE' && item.remainingDays <= 3) return false;
            if (
                balanceFilter === 'LOW' &&
                (item.remainingDays <= 0 || item.remainingDays > 3)
            ) {
                return false;
            }
            if (balanceFilter === 'EMPTY' && item.remainingDays > 0) return false;

            if (!q) return true;
            const name = item.teacher?.fullName?.toLowerCase() ?? '';
            const nip = item.teacher?.nip?.toLowerCase() ?? '';
            const nuptk = item.teacher?.nuptk?.toLowerCase() ?? '';
            const notes = item.notes?.toLowerCase() ?? '';
            return (
                name.includes(q) ||
                nip.includes(q) ||
                nuptk.includes(q) ||
                notes.includes(q)
            );
        });

        const dir = sortDirection === 'asc' ? 1 : -1;

        return [...filtered].sort((a, b) => {
            if (sortKey === 'fullName') {
                return (
                    (a.teacher?.fullName ?? '').localeCompare(
                        b.teacher?.fullName ?? '',
                        'id'
                    ) * dir
                );
            }
            const diff = a[sortKey] - b[sortKey];
            if (diff !== 0) return diff * dir;
            return (a.teacher?.fullName ?? '').localeCompare(
                b.teacher?.fullName ?? '',
                'id'
            );
        });
    }, [quotas, searchTerm, balanceFilter, sortKey, sortDirection]);

    // Kalkulasi Pagination
    const totalItems = processedQuotas.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const startIndex = (safeCurrentPage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalItems);

    const paginatedQuotas = useMemo(
        () => processedQuotas.slice(startIndex, endIndex),
        [processedQuotas, startIndex, endIndex]
    );

    const hasActiveFilters = searchTerm.trim().length > 0 || balanceFilter !== 'ALL';
    const unconfiguredStaffTotal =
        summaryStats.zeroAnnualCount + summaryStats.missingActiveTeachersCount;

    return (
        <div className="space-y-4">
            {/* Header & Aksi Regulasi */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 lg:flex-row lg:items-center">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-foreground">
                            {t('teacherLeave.quotaPanelTitle')}
                        </h2>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <Scale size={11} />
                            {isId
                                ? `Standar Regulasi: ${DEFAULT_ANNUAL_LEAVE_QUOTA} Hari/Tahun`
                                : `Regulatory Standard: ${DEFAULT_ANNUAL_LEAVE_QUOTA} Days/Year`}
                        </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {t('teacherLeave.quotaPanelSubtitle')}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        aria-label={isId ? 'Tahun Kuota Cuti' : 'Leave Quota Year'}
                        value={year}
                        onChange={(e) => onYearChange(Number(e.target.value))}
                        className="h-9 rounded-lg border border-border bg-background px-3 text-xs font-semibold tabular-nums text-foreground focus:border-emerald-500 focus:outline-none"
                    >
                        {availableYears.map((yr) => (
                            <option key={yr} value={yr}>
                                {isId ? `Tahun ${yr}` : `Year ${yr}`}
                            </option>
                        ))}
                    </select>

                    {canManageQuotas && (
                        <>
                            <Button
                                type="button"
                                size="sm"
                                disabled={isLoading || isSyncing || isApplyingDefault}
                                onClick={() => setIsDefaultModalOpen(true)}
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <Sparkles size={14} className="mr-1.5" />
                                {isId
                                    ? `Isi Jatah Default (${DEFAULT_ANNUAL_LEAVE_QUOTA} Hari)`
                                    : `Fill Default Quota (${DEFAULT_ANNUAL_LEAVE_QUOTA} Days)`}
                            </Button>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isLoading || isSyncing}
                                onClick={() => void handleSyncAllActiveTeachers()}
                            >
                                {isSyncing ? (
                                    <Loader2 size={14} className="mr-1.5 animate-spin" />
                                ) : (
                                    <RefreshCw size={14} className="mr-1.5" />
                                )}
                                {isSyncing
                                    ? t('teacherLeave.btnSyncingQuotas')
                                    : t('teacherLeave.btnSyncAllQuotas')}
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {/* Peringatan bila ada PTK aktif yang belum terdata atau jatah tahunannya masih 0 */}
            {!isLoading && canManageQuotas && unconfiguredStaffTotal > 0 && (
                <div className="flex flex-col justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-2">
                        <Info size={16} className="mt-0.5 shrink-0" />
                        <span>
                            {isId ? (
                                <>
                                    Terdapat{' '}
                                    <strong className="font-bold">
                                        {unconfiguredStaffTotal} PTK aktif
                                    </strong>{' '}
                                    pada tahun {year} yang belum terdata atau jatah cuti
                                    tahunannya masih 0 hari
                                    {summaryStats.missingActiveTeachersCount > 0 &&
                                        ` (${summaryStats.missingActiveTeachersCount} belum terdaftar kuota, ${summaryStats.zeroAnnualCount} kuota 0 hari)`}
                                    .
                                </>
                            ) : (
                                <>
                                    There are{' '}
                                    <strong className="font-bold">
                                        {unconfiguredStaffTotal} active staff
                                    </strong>{' '}
                                    in {year} without quota records or with 0 annual leave
                                    days.
                                </>
                            )}
                        </span>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                            setDefaultApplyMode('MISSING_OR_ZERO');
                            setIsDefaultModalOpen(true);
                        }}
                        className="shrink-0 border-amber-500/40 bg-background/80 text-amber-800 hover:bg-background dark:text-amber-200"
                    >
                        {isId
                            ? `Lengkapi ${DEFAULT_ANNUAL_LEAVE_QUOTA} Hari`
                            : `Fill ${DEFAULT_ANNUAL_LEAVE_QUOTA} Days`}
                    </Button>
                </div>
            )}

            {/* Kartu Ringkasan Kuota Sekolah */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-card p-3.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                        {isId ? 'Total PTK Terdata' : 'Total Staff Listed'}
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                        {summaryStats.totalStaff}{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                            / {activeTeachers.length} PTK
                        </span>
                    </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-3.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                        {isId ? 'Total Hak Cuti Tersedia' : 'Total Allocated Days'}
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-sky-600 dark:text-sky-400">
                        {summaryStats.totalAllocated}{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                            {t('teacherLeave.daysUnit')}
                        </span>
                    </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-3.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                        {isId ? 'Total Hari Terpakai' : 'Total Used Days'}
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
                        {summaryStats.totalUsed}{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                            {t('teacherLeave.daysUnit')}
                        </span>
                    </p>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                    <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        {isId ? 'Total Sisa Saldo Cuti' : 'Total Remaining Balance'}
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {summaryStats.totalRemaining}{' '}
                        <span className="text-xs font-normal">
                            {t('teacherLeave.daysUnit')}
                        </span>
                    </p>
                </div>
            </div>

            {/* Bar Pencarian, Filter Status Kuota & Ukuran Halaman */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative flex-1 sm:max-w-xs">
                        <Search
                            size={15}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder={t('teacherLeave.searchQuotaPlaceholder')}
                            className="h-9 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-xs text-foreground focus:border-emerald-500 focus:outline-none"
                        />
                    </div>

                    <select
                        aria-label={
                            isId ? 'Filter Status Sisa Kuota' : 'Filter Quota Status'
                        }
                        value={balanceFilter}
                        onChange={(e) =>
                            setBalanceFilter(e.target.value as QuotaBalanceFilter)
                        }
                        className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground focus:border-emerald-500 focus:outline-none"
                    >
                        <option value="ALL">
                            {isId ? 'Semua Status Kuota' : 'All Quota Statuses'}
                        </option>
                        <option value="AVAILABLE">
                            {isId ? 'Sisa Aman (> 3 Hari)' : 'Healthy Balance (> 3 Days)'}
                        </option>
                        <option value="LOW">
                            {isId ? 'Sisa Menipis (1–3 Hari)' : 'Low Balance (1–3 Days)'}
                        </option>
                        <option value="EMPTY">
                            {isId ? 'Kuota Habis (0 Hari)' : 'Exhausted (0 Days)'}
                        </option>
                    </select>

                    {hasActiveFilters && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                setSearchTerm('');
                                setBalanceFilter('ALL');
                            }}
                            className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                        >
                            <FilterX size={14} className="mr-1" />
                            {isId ? 'Reset' : 'Reset'}
                        </Button>
                    )}
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{isId ? 'Baris:' : 'Rows:'}</span>
                    <select
                        aria-label={isId ? 'Jumlah baris per halaman' : 'Rows per page'}
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        className="h-9 rounded-xl border border-border bg-card px-2.5 text-xs font-semibold tabular-nums text-foreground focus:border-emerald-500 focus:outline-none"
                    >
                        {DEFAULT_PAGE_SIZE_OPTIONS.map((size) => (
                            <option key={size} value={size}>
                                {size}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Tabel Kuota Cuti PTK */}
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                {isLoading ? (
                    <div className="flex items-center justify-center py-14 text-xs text-muted-foreground">
                        <Loader2 size={18} className="mr-2 animate-spin text-emerald-600" />
                        {t('common.loading')}
                    </div>
                ) : paginatedQuotas.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
                        <Users size={28} className="text-muted-foreground/60" />
                        <p className="mt-2 max-w-md text-xs text-muted-foreground">
                            {quotas.length === 0
                                ? t('teacherLeave.emptyQuotas').replace('{year}', String(year))
                                : isId
                                    ? 'Tidak ada data PTK yang sesuai dengan filter atau pencarian.'
                                    : 'No staff records match your current search or filter.'}
                        </p>
                        {quotas.length === 0 && canManageQuotas && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => setIsDefaultModalOpen(true)}
                                className="mt-4 bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <Sparkles size={14} className="mr-1.5" />
                                {isId
                                    ? `Isi Jatah Default (${DEFAULT_ANNUAL_LEAVE_QUOTA} Hari)`
                                    : `Fill Default Quota (${DEFAULT_ANNUAL_LEAVE_QUOTA} Days)`}
                            </Button>
                        )}
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-xs">
                                <thead>
                                    <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        <th className="w-12 px-3 py-3 text-center">No</th>
                                        <th
                                            aria-sort={
                                                sortKey === 'fullName'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-4 py-3"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleSortColumn('fullName')}
                                                className="inline-flex items-center uppercase hover:text-foreground"
                                            >
                                                <span>{t('teacherLeave.colTeacher')}</span>
                                                {renderSortIcon('fullName')}
                                            </button>
                                        </th>
                                        <th
                                            aria-sort={
                                                sortKey === 'annualQuota'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-4 py-3 text-right"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleSortColumn('annualQuota')}
                                                className="inline-flex items-center justify-end uppercase hover:text-foreground"
                                            >
                                                <span>{t('teacherLeave.colBaseQuota')}</span>
                                                {renderSortIcon('annualQuota')}
                                            </button>
                                        </th>
                                        <th
                                            aria-sort={
                                                sortKey === 'carriedOver'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-4 py-3 text-right"
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleSortColumn('carriedOver')
                                                }
                                                className="inline-flex items-center justify-end uppercase hover:text-foreground"
                                            >
                                                <span>{t('teacherLeave.colCarryOver')}</span>
                                                {renderSortIcon('carriedOver')}
                                            </button>
                                        </th>
                                        <th
                                            aria-sort={
                                                sortKey === 'usedDays'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-4 py-3 text-right"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleSortColumn('usedDays')}
                                                className="inline-flex items-center justify-end uppercase hover:text-foreground"
                                            >
                                                <span>{t('teacherLeave.colUsedDays')}</span>
                                                {renderSortIcon('usedDays')}
                                            </button>
                                        </th>
                                        <th
                                            aria-sort={
                                                sortKey === 'remainingDays'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-4 py-3 text-right"
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleSortColumn('remainingDays')
                                                }
                                                className="inline-flex items-center justify-end uppercase hover:text-foreground"
                                            >
                                                <span>
                                                    {t('teacherLeave.colRemainingDays')}
                                                </span>
                                                {renderSortIcon('remainingDays')}
                                            </button>
                                        </th>
                                        <th className="px-4 py-3">
                                            {t('teacherLeave.colQuotaNotes')}
                                        </th>
                                        {canManageQuotas && (
                                            <th className="px-4 py-3 text-right">
                                                {t('teacherLeave.colActions')}
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {paginatedQuotas.map((item, idx) => {
                                        const rowNumber = startIndex + idx + 1;
                                        const teacherName = item.teacher?.fullName || 'PTK';

                                        const badgeStyle =
                                            item.remainingDays <= 0
                                                ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                                : item.remainingDays <= 3
                                                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';

                                        return (
                                            <tr
                                                key={item.id}
                                                className="transition-colors hover:bg-muted/25"
                                            >
                                                <td className="px-3 py-3 text-center font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                                                    {rowNumber}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <TeacherQuotaAvatar
                                                            fullName={teacherName}
                                                            photoUrl={item.teacher?.photoUrl}
                                                        />
                                                        <div className="min-w-0">
                                                            <p className="truncate font-semibold text-foreground">
                                                                {teacherName}
                                                            </p>
                                                            <p className="font-mono text-[11px] text-muted-foreground">
                                                                {item.teacher?.nip
                                                                    ? `NIP ${item.teacher.nip}`
                                                                    : item.teacher?.nuptk
                                                                        ? `NUPTK ${item.teacher.nuptk}`
                                                                        : '-'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                                                    {item.annualQuota}
                                                </td>
                                                <td className="px-4 py-3 text-right font-medium tabular-nums text-sky-600 dark:text-sky-400">
                                                    +{item.carriedOver}
                                                </td>
                                                <td className="px-4 py-3 text-right font-medium tabular-nums text-amber-600 dark:text-amber-400">
                                                    {item.usedDays}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <span
                                                        className={`inline-flex rounded-md border px-2 py-0.5 font-bold tabular-nums ${badgeStyle}`}
                                                    >
                                                        {item.remainingDays}{' '}
                                                        {t('teacherLeave.daysUnit')}
                                                    </span>
                                                </td>
                                                <td className="max-w-xs truncate px-4 py-3 text-muted-foreground">
                                                    {item.notes || '-'}
                                                </td>
                                                {canManageQuotas && (
                                                    <td className="px-4 py-3 text-right">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => openEditModal(item)}
                                                        >
                                                            <Edit3 size={13} className="mr-1" />
                                                            {t('teacherLeave.btnEditQuota')}
                                                        </Button>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Footer Pagination dengan Input Halaman Manual */}
                        <LeaveTablePagination
                            currentPage={safeCurrentPage}
                            totalPages={totalPages}
                            totalItems={totalItems}
                            pageSize={pageSize}
                            startIndex={startIndex}
                            endIndex={endIndex}
                            itemLabelId="PTK"
                            itemLabelEn="staff"
                            onPageChange={setCurrentPage}
                            onPageSizeChange={setPageSize}
                        />
                    </>
                )}
            </div>

            {/* Modal Pengisian Jatah Default Sesuai Peraturan */}
            {isDefaultModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="default-quota-modal-title"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
                    onClick={() => {
                        if (!isApplyingDefault) setIsDefaultModalOpen(false);
                    }}
                >
                    <div
                        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                    <CalendarCheck2 size={18} />
                                </div>
                                <div>
                                    <h3
                                        id="default-quota-modal-title"
                                        className="text-base font-bold text-foreground"
                                    >
                                        {isId
                                            ? `Isi Jatah Cuti Default Peraturan (${year})`
                                            : `Apply Regulatory Default Leave Quota (${year})`}
                                    </h3>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        {isId
                                            ? `Standar ketenagakerjaan & kepegawaian: ${DEFAULT_ANNUAL_LEAVE_QUOTA} hari kerja per tahun.`
                                            : `Labor & civil service standard: ${DEFAULT_ANNUAL_LEAVE_QUOTA} working days per year.`}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                disabled={isApplyingDefault}
                                onClick={() => setIsDefaultModalOpen(false)}
                                aria-label={t('common.close')}
                                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <form
                            onSubmit={(e) => void handleApplyDefaultRegulation(e)}
                            className="mt-4 space-y-3.5 text-xs"
                        >
                            <div className="space-y-2">
                                <label
                                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${defaultApplyMode === 'MISSING_OR_ZERO'
                                        ? 'border-emerald-500/50 bg-emerald-500/10'
                                        : 'border-border bg-background hover:bg-muted/30'
                                        }`}
                                >
                                    <input
                                        type="radio"
                                        name="defaultApplyMode"
                                        checked={defaultApplyMode === 'MISSING_OR_ZERO'}
                                        disabled={isApplyingDefault}
                                        onChange={() =>
                                            setDefaultApplyMode('MISSING_OR_ZERO')
                                        }
                                        className="mt-0.5 accent-emerald-600"
                                    />
                                    <div>
                                        <p className="font-semibold text-foreground">
                                            {isId
                                                ? `Lengkapi PTK Belum Terdata / Kuota 0 Hari (Direkomendasikan)`
                                                : `Fill Missing or 0-Day Staff Quotas (Recommended)`}
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                                            {isId
                                                ? `Mengisi ${DEFAULT_ANNUAL_LEAVE_QUOTA} hari untuk PTK aktif yang belum punya kuota atau masih 0, tanpa mengubah penyesuaian manual PTK lain.`
                                                : `Sets ${DEFAULT_ANNUAL_LEAVE_QUOTA} days for active staff without quotas or with 0 days, preserving manual adjustments on others.`}
                                        </p>
                                    </div>
                                </label>

                                <label
                                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${defaultApplyMode === 'ALL_ACTIVE'
                                        ? 'border-emerald-500/50 bg-emerald-500/10'
                                        : 'border-border bg-background hover:bg-muted/30'
                                        }`}
                                >
                                    <input
                                        type="radio"
                                        name="defaultApplyMode"
                                        checked={defaultApplyMode === 'ALL_ACTIVE'}
                                        disabled={isApplyingDefault}
                                        onChange={() => setDefaultApplyMode('ALL_ACTIVE')}
                                        className="mt-0.5 accent-emerald-600"
                                    />
                                    <div>
                                        <p className="font-semibold text-foreground">
                                            {isId
                                                ? `Terapkan Standar ${DEFAULT_ANNUAL_LEAVE_QUOTA} Hari ke Seluruh PTK Aktif`
                                                : `Apply ${DEFAULT_ANNUAL_LEAVE_QUOTA}-Day Standard to All Active Staff`}
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                                            {isId
                                                ? `Mengatur ulang kolom Jatah Tahunan menjadi ${DEFAULT_ANNUAL_LEAVE_QUOTA} hari untuk seluruh PTK aktif tahun ${year}.`
                                                : `Resets Annual Quota to ${DEFAULT_ANNUAL_LEAVE_QUOTA} days for all active staff in ${year}.`}
                                        </p>
                                    </div>
                                </label>
                            </div>

                            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
                                <input
                                    type="checkbox"
                                    checked={includeCarryOver}
                                    disabled={isApplyingDefault}
                                    onChange={(e) => setIncludeCarryOver(e.target.checked)}
                                    className="mt-0.5 rounded accent-sky-600"
                                />
                                <div>
                                    <p className="font-semibold text-foreground">
                                        {isId
                                            ? `Tarik Sisa Cuti Tahun ${year - 1} (Maksimal ${MAX_CARRY_OVER_LEAVE_DAYS} Hari)`
                                            : `Carry Over Unused ${year - 1} Leave (Max ${MAX_CARRY_OVER_LEAVE_DAYS} Days)`}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                        {isId
                                            ? `Menghitung otomatis sisa saldo cuti tahun ${year - 1} dan membatasinya maksimal ${MAX_CARRY_OVER_LEAVE_DAYS} hari sesuai ketentuan.`
                                            : `Automatically calculates remaining ${year - 1} leave balance and caps carry-over at ${MAX_CARRY_OVER_LEAVE_DAYS} days.`}
                                    </p>
                                </div>
                            </label>

                            {/* Ringkasan Simulasi Dampak sebelum Eksekusi */}
                            <div className="rounded-xl border border-border bg-muted/30 p-3 text-[11px]">
                                <div className="flex items-center justify-between">
                                    <span className="text-muted-foreground">
                                        {isId
                                            ? 'Total PTK Aktif Sekolah:'
                                            : 'Total Active School Staff:'}
                                    </span>
                                    <span className="font-bold tabular-nums text-foreground">
                                        {bulkApplyPreview.totalActiveCount} PTK
                                    </span>
                                </div>
                                <div className="mt-1 flex items-center justify-between">
                                    <span className="text-muted-foreground">
                                        {isId
                                            ? 'Estimasi PTK Diisi / Diperbarui:'
                                            : 'Estimated Staff Updated:'}
                                    </span>
                                    <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                        {bulkApplyPreview.willBeAffectedCount} PTK
                                    </span>
                                </div>
                                {bulkApplyPreview.protectedSkipCount > 0 && (
                                    <div className="mt-1 flex items-center justify-between text-amber-700 dark:text-amber-300">
                                        <span>
                                            {isId
                                                ? 'Dilewati (hari terpakai > kuota default):'
                                                : 'Skipped (used days > default quota):'}
                                        </span>
                                        <span className="font-bold tabular-nums">
                                            {bulkApplyPreview.protectedSkipCount} PTK
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-2 border-t border-border pt-3">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isApplyingDefault}
                                    onClick={() => setIsDefaultModalOpen(false)}
                                >
                                    {t('common.cancel')}
                                </Button>
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={isApplyingDefault}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                    {isApplyingDefault ? (
                                        <Loader2 size={14} className="mr-1.5 animate-spin" />
                                    ) : (
                                        <Sparkles size={14} className="mr-1.5" />
                                    )}
                                    {isId ? 'Terapkan Sekarang' : 'Apply Now'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Edit Kuota Perorangan + Kalkulator Sisa Kuota Langsung */}
            {editingQuota && editModalPreview && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="edit-quota-modal-title"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
                    onClick={() => {
                        if (!isSavingEdit) setEditingQuota(null);
                    }}
                >
                    <div
                        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <h3
                                    id="edit-quota-modal-title"
                                    className="text-base font-bold text-foreground"
                                >
                                    {t('teacherLeave.modalEditQuotaTitle')}
                                </h3>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    {editingQuota.teacher?.fullName || 'PTK'} • Tahun {year}
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={isSavingEdit}
                                onClick={() => setEditingQuota(null)}
                                aria-label={t('common.close')}
                                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <form
                            onSubmit={(e) => void handleSaveQuotaEdit(e)}
                            className="mt-4 space-y-3.5 text-xs"
                        >
                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label
                                        htmlFor="edit-annual-quota"
                                        className="font-semibold text-foreground"
                                    >
                                        {t('teacherLeave.labelBaseQuota')}
                                    </label>
                                    <button
                                        type="button"
                                        disabled={isSavingEdit}
                                        onClick={() =>
                                            setAnnualQuotaInput(
                                                String(DEFAULT_ANNUAL_LEAVE_QUOTA)
                                            )
                                        }
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                                    >
                                        <RotateCcw size={11} />
                                        {isId
                                            ? `Set Default (${DEFAULT_ANNUAL_LEAVE_QUOTA} Hari)`
                                            : `Set Default (${DEFAULT_ANNUAL_LEAVE_QUOTA} Days)`}
                                    </button>
                                </div>
                                <input
                                    id="edit-annual-quota"
                                    type="number"
                                    min={0}
                                    max={60}
                                    required
                                    value={annualQuotaInput}
                                    disabled={isSavingEdit}
                                    onChange={(e) => setAnnualQuotaInput(e.target.value)}
                                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground focus:border-emerald-500 focus:outline-none"
                                />
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                    {isId
                                        ? `Standar peraturan: ${DEFAULT_ANNUAL_LEAVE_QUOTA} hari kerja per tahun.`
                                        : `Regulatory standard: ${DEFAULT_ANNUAL_LEAVE_QUOTA} working days per year.`}
                                </p>
                            </div>

                            <div>
                                <label
                                    htmlFor="edit-carry-over"
                                    className="mb-1 block font-semibold text-foreground"
                                >
                                    {t('teacherLeave.labelCarryOver')}
                                </label>
                                <input
                                    id="edit-carry-over"
                                    type="number"
                                    min={0}
                                    max={30}
                                    required
                                    value={carriedOverInput}
                                    disabled={isSavingEdit}
                                    onChange={(e) => setCarriedOverInput(e.target.value)}
                                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground focus:border-emerald-500 focus:outline-none"
                                />
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                    {isId
                                        ? `Ketentuan carry-over maksimal ${MAX_CARRY_OVER_LEAVE_DAYS} hari kerja dari sisa tahun sebelumnya.`
                                        : `Maximum carry-over guideline is ${MAX_CARRY_OVER_LEAVE_DAYS} working days from the previous year.`}
                                </p>
                            </div>

                            {/* Kalkulator Sisa Kuota Langsung */}
                            <div
                                className={`rounded-xl border p-3 text-[11px] ${editModalPreview.isInvalid
                                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                                    : 'border-emerald-500/30 bg-emerald-500/5 text-foreground'
                                    }`}
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-muted-foreground">
                                        {isId
                                            ? 'Total Hak Cuti (Tahunan + Carry-over):'
                                            : 'Total Leave Rights (Annual + Carry-over):'}
                                    </span>
                                    <span className="font-semibold tabular-nums">
                                        {editModalPreview.totalAvailable}{' '}
                                        {t('teacherLeave.daysUnit')}
                                    </span>
                                </div>
                                <div className="mt-1 flex items-center justify-between">
                                    <span className="text-muted-foreground">
                                        {isId ? 'Sudah Terpakai:' : 'Already Used:'}
                                    </span>
                                    <span className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                                        − {editingQuota.usedDays}{' '}
                                        {t('teacherLeave.daysUnit')}
                                    </span>
                                </div>
                                <div className="mt-1.5 flex items-center justify-between border-t border-border/70 pt-1.5 font-bold">
                                    <span className="flex items-center gap-1">
                                        {editModalPreview.isInvalid ? (
                                            <AlertTriangle
                                                size={13}
                                                className="text-rose-600 dark:text-rose-400"
                                            />
                                        ) : (
                                            <CheckCircle2
                                                size={13}
                                                className="text-emerald-600 dark:text-emerald-400"
                                            />
                                        )}
                                        <span>
                                            {isId
                                                ? 'Sisa Kuota Baru:'
                                                : 'New Remaining Balance:'}
                                        </span>
                                    </span>
                                    <span
                                        className={`tabular-nums ${editModalPreview.isInvalid
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-emerald-700 dark:text-emerald-300'
                                            }`}
                                    >
                                        {editModalPreview.newRemaining}{' '}
                                        {t('teacherLeave.daysUnit')}
                                    </span>
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="edit-quota-notes"
                                    className="mb-1 block font-semibold text-foreground"
                                >
                                    {t('teacherLeave.labelQuotaNotes')}
                                </label>
                                <input
                                    id="edit-quota-notes"
                                    type="text"
                                    maxLength={250}
                                    value={notesInput}
                                    disabled={isSavingEdit}
                                    placeholder={t('teacherLeave.placeholderQuotaNotes')}
                                    onChange={(e) => setNotesInput(e.target.value)}
                                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground focus:border-emerald-500 focus:outline-none"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-3">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isSavingEdit}
                                    onClick={() => setEditingQuota(null)}
                                >
                                    {t('common.cancel')}
                                </Button>
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={isSavingEdit || editModalPreview.isInvalid}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                    {isSavingEdit && (
                                        <Loader2 size={14} className="mr-1.5 animate-spin" />
                                    )}
                                    {t('common.save')}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}