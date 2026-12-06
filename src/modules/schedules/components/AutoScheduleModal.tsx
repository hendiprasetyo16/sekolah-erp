// src/modules/schedules/components/AutoScheduleModal.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    BookCheck,
    CheckCircle2,
    ChevronDown,
    Clock,
    Layers,
    Loader2,
    SlidersHorizontal,
    Sparkles,
    X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/services/supabase.client';
import { useTranslation } from '@/hooks/useTranslation';
import {
    sanitizeJpMinutes,
    schedulesService,
    type TeacherSubjectAssignmentRecord,
} from '../services/schedules.service';
import type {
    AutoScheduleMode,
    AutoScheduleOptions,
    AutoScheduleResult,
    ScheduleSchoolContext,
} from '../types/schedules.types';

export type JpDurationMode = 'AUTO' | 'MANUAL';

interface AutoScheduleModalProps {
    isOpen: boolean;
    onClose: () => void;
    context: ScheduleSchoolContext & {
        jpDurationMode?: JpDurationMode;
    };
    hasClassesAndSubjects: boolean;
    onGenerate: (
        options: AutoScheduleOptions & { jpDurationMode?: JpDurationMode }
    ) => Promise<AutoScheduleResult>;
}

const SELECT_CLASS =
    'appearance-none w-full h-10 rounded-lg border border-input bg-background text-foreground pl-3 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors';

const JP_MINUTE_PRESETS = [30, 35, 40, 45, 50, 60];

export const AutoScheduleModal: React.FC<AutoScheduleModalProps> = ({
    isOpen,
    onClose,
    context,
    hasClassesAndSubjects,
    onGenerate,
}) => {
    const { t, locale } = useTranslation();
    const isId = locale ? !locale.toLowerCase().startsWith('en') : true;

    const defaultSchoolMode: JpDurationMode =
        context.jpDurationMode === 'MANUAL' ? 'MANUAL' : 'AUTO';
    const defaultSchoolJp = sanitizeJpMinutes(context.jpDurationMinutes, 45);

    const [mode, setMode] = useState<AutoScheduleMode>('FILL_EMPTY');
    const [jpDurationMode, setJpDurationMode] =
        useState<JpDurationMode>(defaultSchoolMode);
    const [jpDurationMinutes, setJpDurationMinutes] =
        useState<number>(defaultSchoolJp);
    const [preferredBlockJp, setPreferredBlockJp] = useState<number>(2);
    const [sessionsPerSubjectPerWeek, setSessionsPerSubjectPerWeek] =
        useState<number>(1);
    const [useAssignmentWeeklyHours, setUseAssignmentWeeklyHours] =
        useState<boolean>(true);
    const [includeUnmatchedSubjects, setIncludeUnmatchedSubjects] =
        useState<boolean>(true);
    const [autoAssignRoom, setAutoAssignRoom] = useState<boolean>(true);

    const [assignments, setAssignments] = useState<
        TeacherSubjectAssignmentRecord[]
    >([]);
    const [isLoadingAssignments, setIsLoadingAssignments] =
        useState<boolean>(false);

    const [isGenerating, setIsGenerating] = useState<boolean>(false);
    const [errorText, setErrorText] = useState<string | null>(null);
    const [result, setResult] = useState<AutoScheduleResult | null>(null);

    // Sinkronkan mode & durasi JP dari pengaturan sekolah terbaru saat modal dibuka
    useEffect(() => {
        if (!isOpen) return;

        const initialMode: JpDurationMode =
            context.jpDurationMode === 'MANUAL' ? 'MANUAL' : 'AUTO';
        const initialMinutes = sanitizeJpMinutes(context.jpDurationMinutes, 45);

        setJpDurationMode(initialMode);
        setJpDurationMinutes(initialMinutes);

        if (!context.schoolId) return;
        let cancelled = false;

        supabase
            .from('schools')
            .select('jpDurationMode, jpDurationMinutes')
            .eq('id', context.schoolId)
            .maybeSingle()
            .then(({ data }) => {
                if (cancelled || !data) return;
                if (data.jpDurationMode === 'AUTO' || data.jpDurationMode === 'MANUAL') {
                    setJpDurationMode(data.jpDurationMode);
                }
                if (data.jpDurationMinutes != null) {
                    setJpDurationMinutes(sanitizeJpMinutes(data.jpDurationMinutes, 45));
                }
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, context.schoolId, context.jpDurationMode, context.jpDurationMinutes]);

    useEffect(() => {
        if (!isOpen || !context.schoolId || !context.academicYearId) return;
        let cancelled = false;

        setIsLoadingAssignments(true);
        schedulesService
            .getSubjectAssignments(context.schoolId, context.academicYearId)
            .then((records) => {
                if (!cancelled) {
                    setAssignments(records);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setAssignments([]);
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setIsLoadingAssignments(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, context.schoolId, context.academicYearId]);

    const assignmentStats = useMemo(() => {
        const pairJpMap = new Map<string, number>();
        for (const item of assignments) {
            const key = `${item.classId}:${item.subjectId}`;
            if (!pairJpMap.has(key)) {
                pairJpMap.set(key, Math.max(1, Math.trunc(item.weeklyHours || 2)));
            }
        }

        let totalWeeklyJp = 0;
        for (const jp of pairJpMap.values()) {
            totalWeeklyJp += jp;
        }

        return {
            assignedPairCount: pairJpMap.size,
            totalWeeklyJp,
        };
    }, [assignments]);

    const jpPresetOptions = useMemo(() => {
        const set = new Set<number>([
            ...JP_MINUTE_PRESETS,
            defaultSchoolJp,
            jpDurationMinutes,
        ]);
        return Array.from(set).sort((a, b) => a - b);
    }, [defaultSchoolJp, jpDurationMinutes]);

    if (!isOpen) return null;

    const effectiveFallbackJp =
        jpDurationMode === 'MANUAL' ? jpDurationMinutes : 45;
    const sessionDurationMinutes = preferredBlockJp * effectiveFallbackJp;

    const handleClose = () => {
        if (isGenerating) return;
        setErrorText(null);
        setResult(null);
        onClose();
    };

    const handleRun = async () => {
        if (!hasClassesAndSubjects) {
            setErrorText(t('schedules.errAutoGenNoData'));
            return;
        }

        try {
            setIsGenerating(true);
            setErrorText(null);
            setResult(null);
            const res = await onGenerate({
                mode,
                sessionDurationMinutes,
                jpDurationMinutes: effectiveFallbackJp,
                jpDurationMode,
                sessionsPerSubjectPerWeek,
                includeUnmatchedSubjects,
                autoAssignRoom,
                useAssignmentWeeklyHours,
            });
            setResult(res);
        } catch (err) {
            setErrorText(
                err instanceof Error ? err.message : t('schedules.errSaveGeneric')
            );
        } finally {
            setIsGenerating(false);
        }
    };

    const formatJpLevelHint = (mins: number): string => {
        if (mins === 30)
            return isId
                ? '30 menit (TK / Ramadan)'
                : '30 mins (Kindergarten / Ramadan)';
        if (mins === 35)
            return isId
                ? '35 menit (Standar SD/MI)'
                : '35 mins (Elementary Standard)';
        if (mins === 40)
            return isId
                ? '40 menit (Standar SMP/MTs)'
                : '40 mins (Junior High Standard)';
        if (mins === 45)
            return isId
                ? '45 menit (Standar SMA/SMK)'
                : '45 mins (Senior High Standard)';
        if (mins === 50)
            return isId ? '50 menit (Jadwal Blok)' : '50 mins (Block Schedule)';
        return isId ? `${mins} menit / JP` : `${mins} mins / JP`;
    };

    const jpModeSummaryText =
        jpDurationMode === 'AUTO'
            ? isId
                ? 'Otomatis per Jenjang (35/40/45 menit)'
                : 'Auto by Grade Stage (35/40/45 mins)'
            : isId
                ? `Manual Seragam (1 JP = ${jpDurationMinutes} menit)`
                : `Manual Uniform (1 JP = ${jpDurationMinutes} mins)`;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auto-sched-title"
        >
            <div className="w-full max-w-xl rounded-2xl border bg-card text-card-foreground shadow-xl overflow-hidden">
                <div className="flex items-center justify-between px-6 py-4 border-b bg-muted/30">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 id="auto-sched-title" className="text-lg font-semibold">
                                {t('schedules.autoGenTitle')}
                            </h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {t('schedules.autoGenSubtitle')}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={isGenerating}
                        className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                        aria-label={t('schedules.closeModalAria')}
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
                    {errorText && (
                        <div className="flex items-start gap-2.5 p-3 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-sm">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{errorText}</span>
                        </div>
                    )}

                    {result ? (
                        <div className="space-y-4">
                            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 space-y-2">
                                <div className="flex items-center gap-2 font-semibold text-base">
                                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <span>{t('schedules.autoGenSuccessTitle')}</span>
                                </div>
                                <p className="text-sm">
                                    {t('schedules.autoGenSuccessSummary', {
                                        created: result.createdCount,
                                        skipped: result.skippedCount,
                                    })}
                                </p>

                                {(result.assignedByWeeklyHoursCount !== undefined ||
                                    result.fallbackSubjectCount !== undefined) && (
                                        <p className="text-xs text-emerald-800/90 dark:text-emerald-300/90 pt-0.5">
                                            {isId
                                                ? `Rincian alokasi: ${result.assignedByWeeklyHoursCount ?? 0} kombinasi kelas–mapel menggunakan JP/minggu penugasan resmi (${jpModeSummaryText}), ${result.fallbackSubjectCount ?? 0} menggunakan frekuensi bawaan.`
                                                : `Allocation breakdown: ${result.assignedByWeeklyHoursCount ?? 0} class–subject pairs used official weekly JP assignments (${jpModeSummaryText}), ${result.fallbackSubjectCount ?? 0} used default frequency.`}
                                        </p>
                                    )}

                                {result.unassignedTeacherCount > 0 && (
                                    <p className="text-xs text-amber-700 dark:text-amber-300 font-medium pt-1">
                                        {t('schedules.autoGenUnassignedWarning', {
                                            count: result.unassignedTeacherCount,
                                        })}
                                    </p>
                                )}
                            </div>

                            <div className="flex justify-end pt-2">
                                <Button
                                    type="button"
                                    onClick={handleClose}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                    {t('schedules.btnCloseAndView')}
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Status Sinkronisasi Penugasan Guru & Mapel (weeklyHours) */}
                            <div className="p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 flex items-start gap-3">
                                <BookCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                <div className="text-xs leading-relaxed space-y-0.5">
                                    <p className="font-semibold text-foreground">
                                        {isId
                                            ? 'Integrasi Penugasan Mengajar Guru (JP / Minggu)'
                                            : 'Teacher Subject Assignment Integration (Weekly JP)'}
                                    </p>
                                    {isLoadingAssignments ? (
                                        <p className="text-muted-foreground">
                                            {isId
                                                ? 'Memeriksa data penugasan guru & alokasi JP tahun ajaran aktif...'
                                                : 'Checking teacher assignments and weekly JP allocations...'}
                                        </p>
                                    ) : assignmentStats.assignedPairCount > 0 ? (
                                        <p className="text-muted-foreground">
                                            {isId ? (
                                                <>
                                                    Terdeteksi{' '}
                                                    <strong className="text-foreground">
                                                        {assignmentStats.assignedPairCount} kombinasi kelas–mapel
                                                    </strong>{' '}
                                                    dengan total{' '}
                                                    <strong className="text-foreground">
                                                        {assignmentStats.totalWeeklyJp} JP/minggu
                                                    </strong>{' '}
                                                    pada Tahun Ajaran {context.academicYearName}.
                                                </>
                                            ) : (
                                                <>
                                                    Detected{' '}
                                                    <strong className="text-foreground">
                                                        {assignmentStats.assignedPairCount} class–subject pairs
                                                    </strong>{' '}
                                                    totaling{' '}
                                                    <strong className="text-foreground">
                                                        {assignmentStats.totalWeeklyJp} weekly JP
                                                    </strong>{' '}
                                                    for Academic Year {context.academicYearName}.
                                                </>
                                            )}
                                        </p>
                                    ) : (
                                        <p className="text-muted-foreground">
                                            {isId
                                                ? 'Belum ada data penugasan resmi di tabel Penugasan Mengajar. Generator akan memakai pengaturan frekuensi sesi bawaan di bawah.'
                                                : 'No official subject assignments found yet. Generator will use the default weekly session frequency below.'}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium block">
                                    {t('schedules.autoGenModeLabel')}
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setMode('FILL_EMPTY')}
                                        className={`p-3.5 rounded-xl border text-left transition-all ${mode === 'FILL_EMPTY'
                                            ? 'border-emerald-600 bg-emerald-500/8 ring-1 ring-emerald-600/30'
                                            : 'border-border hover:bg-muted/40'
                                            }`}
                                    >
                                        <p className="text-sm font-semibold text-foreground">
                                            {t('schedules.autoGenModeFillTitle')}
                                        </p>
                                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                            {t('schedules.autoGenModeFillDesc')}
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setMode('REPLACE_ALL')}
                                        className={`p-3.5 rounded-xl border text-left transition-all ${mode === 'REPLACE_ALL'
                                            ? 'border-amber-600 bg-amber-500/8 ring-1 ring-amber-600/30'
                                            : 'border-border hover:bg-muted/40'
                                            }`}
                                    >
                                        <p className="text-sm font-semibold text-foreground">
                                            {t('schedules.autoGenModeReplaceTitle')}
                                        </p>
                                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                            {t('schedules.autoGenModeReplaceDesc')}
                                        </p>
                                    </button>
                                </div>
                            </div>

                            {/* Pengaturan Mode & Durasi Standar 1 JP */}
                            <div className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-3.5">
                                <label className="text-sm font-medium flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                                    {isId
                                        ? 'Mode Durasi 1 Jam Pelajaran (JP)'
                                        : '1 Lesson Period (JP) Duration Mode'}
                                </label>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setJpDurationMode('AUTO')}
                                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${jpDurationMode === 'AUTO'
                                            ? 'border-emerald-600 bg-emerald-500/10 ring-1 ring-emerald-600/30'
                                            : 'border-border bg-card hover:bg-muted/40'
                                            }`}
                                    >
                                        <Layers
                                            className={`w-4 h-4 shrink-0 mt-0.5 ${jpDurationMode === 'AUTO'
                                                ? 'text-emerald-600'
                                                : 'text-muted-foreground'
                                                }`}
                                        />
                                        <div>
                                            <p className="text-xs font-semibold text-foreground">
                                                {isId
                                                    ? 'Otomatis per Jenjang'
                                                    : 'Automatic by Grade Stage'}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                                {isId
                                                    ? 'SD/Paket A: 35m · SMP/B: 40m · SMA/C: 45m'
                                                    : 'Elem: 35m · Jr High: 40m · Sr High: 45m'}
                                            </p>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setJpDurationMode('MANUAL')}
                                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${jpDurationMode === 'MANUAL'
                                            ? 'border-emerald-600 bg-emerald-500/10 ring-1 ring-emerald-600/30'
                                            : 'border-border bg-card hover:bg-muted/40'
                                            }`}
                                    >
                                        <SlidersHorizontal
                                            className={`w-4 h-4 shrink-0 mt-0.5 ${jpDurationMode === 'MANUAL'
                                                ? 'text-emerald-600'
                                                : 'text-muted-foreground'
                                                }`}
                                        />
                                        <div>
                                            <p className="text-xs font-semibold text-foreground">
                                                {isId
                                                    ? 'Manual (Seragam Semua Kelas)'
                                                    : 'Manual (Uniform Across Classes)'}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                                {isId
                                                    ? `Semua kelas memakai ${jpDurationMinutes} mnt/JP`
                                                    : `All classes use ${jpDurationMinutes} mins/JP`}
                                            </p>
                                        </div>
                                    </button>
                                </div>

                                {jpDurationMode === 'MANUAL' && (
                                    <div className="pt-1 space-y-1.5">
                                        <label
                                            htmlFor="autogen-jp-minutes"
                                            className="text-xs font-medium text-muted-foreground block"
                                        >
                                            {isId
                                                ? 'Pilih Durasi Seragam per 1 JP:'
                                                : 'Select Uniform Duration per 1 JP:'}
                                        </label>
                                        <div className="relative">
                                            <select
                                                id="autogen-jp-minutes"
                                                value={jpDurationMinutes}
                                                onChange={(e) =>
                                                    setJpDurationMinutes(Number(e.target.value))
                                                }
                                                className={SELECT_CLASS}
                                            >
                                                {jpPresetOptions.map((mins) => (
                                                    <option key={mins} value={mins}>
                                                        {formatJpLevelHint(mins)}
                                                    </option>
                                                ))}
                                            </select>
                                            <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label htmlFor="autogen-duration" className="text-sm font-medium block">
                                        {t('schedules.autoGenDurationLabel')}
                                    </label>
                                    <div className="relative">
                                        <select
                                            id="autogen-duration"
                                            value={preferredBlockJp}
                                            onChange={(e) => setPreferredBlockJp(Number(e.target.value))}
                                            className={SELECT_CLASS}
                                        >
                                            {[1, 2, 3].map((jpCount) => (
                                                <option key={jpCount} value={jpCount}>
                                                    {jpDurationMode === 'AUTO'
                                                        ? isId
                                                            ? `${jpCount} JP (${jpCount * 35}/${jpCount * 40}/${jpCount * 45} menit)`
                                                            : `${jpCount} JP (${jpCount * 35}/${jpCount * 40}/${jpCount * 45} mins)`
                                                        : t('schedules.autoGenDurationOption', {
                                                            minutes: jpCount * jpDurationMinutes,
                                                            jp: jpCount,
                                                        })}
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="autogen-frequency" className="text-sm font-medium block">
                                        {useAssignmentWeeklyHours && assignmentStats.assignedPairCount > 0
                                            ? isId
                                                ? 'Sesi / Minggu (Fallback Non-Penugasan)'
                                                : 'Sessions / Week (Unassigned Fallback)'
                                            : t('schedules.autoGenSessionsPerWeekLabel')}
                                    </label>
                                    <div className="relative">
                                        <select
                                            id="autogen-frequency"
                                            value={sessionsPerSubjectPerWeek}
                                            onChange={(e) =>
                                                setSessionsPerSubjectPerWeek(Number(e.target.value))
                                            }
                                            className={SELECT_CLASS}
                                        >
                                            <option value={1}>
                                                {t('schedules.autoGenSessionsOption', { count: 1 })}
                                            </option>
                                            <option value={2}>
                                                {t('schedules.autoGenSessionsOption', { count: 2 })}
                                            </option>
                                        </select>
                                        <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2.5 pt-1">
                                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={useAssignmentWeeklyHours}
                                        onChange={(e) => setUseAssignmentWeeklyHours(e.target.checked)}
                                        className="mt-1 rounded border-input text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <span className="text-foreground/90">
                                        {isId
                                            ? 'Gunakan beban JP/minggu resmi dari Penugasan Mengajar Guru (otomatis memecah alokasi JP menjadi blok sesi bebas istirahat)'
                                            : 'Use official weekly JP allocations from Teacher Subject Assignments (automatically splits JP into break-safe blocks)'}
                                    </span>
                                </label>

                                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={includeUnmatchedSubjects}
                                        onChange={(e) => setIncludeUnmatchedSubjects(e.target.checked)}
                                        className="mt-1 rounded border-input text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <span className="text-foreground/90">
                                        {t('schedules.autoGenIncludeUnmatchedLabel')}
                                    </span>
                                </label>

                                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={autoAssignRoom}
                                        onChange={(e) => setAutoAssignRoom(e.target.checked)}
                                        className="mt-1 rounded border-input text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <span className="text-foreground/90">
                                        {t('schedules.autoGenAutoRoomLabel')}
                                    </span>
                                </label>
                            </div>

                            <div className="p-3 rounded-xl bg-muted/50 border text-xs text-muted-foreground leading-relaxed space-y-1">
                                <p>
                                    {t('schedules.autoGenRulesNote', {
                                        start: context.workStartTime,
                                        end: context.workEndTime,
                                    })}
                                </p>
                                {useAssignmentWeeklyHours && preferredBlockJp >= 2 && (
                                    <p className="text-foreground/80">
                                        {jpDurationMode === 'AUTO'
                                            ? isId
                                                ? `Catatan JP ganjil: dengan durasi maks. ${preferredBlockJp} JP per sesi, mapel 3 JP otomatis dipecah menjadi 1 sesi 2 JP + 1 sesi 1 JP mengikuti standar jenjang masing-masing kelas (35/40/45 menit).`
                                                : `Odd JP note: with a ${preferredBlockJp}-JP max session block, a 3-JP subject is automatically split into one 2-JP session + one 1-JP session based on each class's grade stage (35/40/45 mins).`
                                            : isId
                                                ? `Catatan JP ganjil: dengan durasi maks. ${preferredBlockJp} JP (${preferredBlockJp * jpDurationMinutes} menit) per sesi, mapel 3 JP otomatis dijadwalkan sebagai 1 sesi ${2 * jpDurationMinutes} menit + 1 sesi ${jpDurationMinutes} menit.`
                                                : `Odd JP note: with a ${preferredBlockJp}-JP (${preferredBlockJp * jpDurationMinutes} min) max session block, a 3-JP subject is automatically split into one ${2 * jpDurationMinutes}-min session + one ${jpDurationMinutes}-min session.`}
                                    </p>
                                )}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-3 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleClose}
                                    disabled={isGenerating}
                                >
                                    {t('schedules.btnCancel')}
                                </Button>
                                <Button
                                    type="button"
                                    onClick={() => void handleRun()}
                                    disabled={isGenerating || !hasClassesAndSubjects}
                                    className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                    {isGenerating ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Sparkles className="w-4 h-4" />
                                    )}
                                    {isGenerating
                                        ? t('schedules.btnGenerating')
                                        : t('schedules.btnRunAutoGen')}
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};