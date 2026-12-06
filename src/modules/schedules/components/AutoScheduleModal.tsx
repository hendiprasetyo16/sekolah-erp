// src/modules/schedules/components/AutoScheduleModal.tsx
import React, { useState } from 'react';
import {
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    Loader2,
    Sparkles,
    X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/hooks/useTranslation';
import type {
    AutoScheduleMode,
    AutoScheduleOptions,
    AutoScheduleResult,
    ScheduleSchoolContext,
} from '../types/schedules.types';

interface AutoScheduleModalProps {
    isOpen: boolean;
    onClose: () => void;
    context: ScheduleSchoolContext;
    hasClassesAndSubjects: boolean;
    onGenerate: (options: AutoScheduleOptions) => Promise<AutoScheduleResult>;
}

const SELECT_CLASS =
    'appearance-none w-full h-10 rounded-lg border border-input bg-background text-foreground pl-3 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors';

export const AutoScheduleModal: React.FC<AutoScheduleModalProps> = ({
    isOpen,
    onClose,
    context,
    hasClassesAndSubjects,
    onGenerate,
}) => {
    const { t } = useTranslation();

    const [mode, setMode] = useState<AutoScheduleMode>('FILL_EMPTY');
    const [sessionDurationMinutes, setSessionDurationMinutes] = useState<number>(90);
    const [sessionsPerSubjectPerWeek, setSessionsPerSubjectPerWeek] = useState<number>(1);
    const [includeUnmatchedSubjects, setIncludeUnmatchedSubjects] = useState<boolean>(true);
    const [autoAssignRoom, setAutoAssignRoom] = useState<boolean>(true);

    const [isGenerating, setIsGenerating] = useState<boolean>(false);
    const [errorText, setErrorText] = useState<string | null>(null);
    const [result, setResult] = useState<AutoScheduleResult | null>(null);

    if (!isOpen) return null;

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
                sessionsPerSubjectPerWeek,
                includeUnmatchedSubjects,
                autoAssignRoom,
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

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label htmlFor="autogen-duration" className="text-sm font-medium block">
                                        {t('schedules.autoGenDurationLabel')}
                                    </label>
                                    <div className="relative">
                                        <select
                                            id="autogen-duration"
                                            value={sessionDurationMinutes}
                                            onChange={(e) => setSessionDurationMinutes(Number(e.target.value))}
                                            className={SELECT_CLASS}
                                        >
                                            <option value={45}>
                                                {t('schedules.autoGenDurationOption', { minutes: 45, jp: 1 })}
                                            </option>
                                            <option value={90}>
                                                {t('schedules.autoGenDurationOption', { minutes: 90, jp: 2 })}
                                            </option>
                                            <option value={135}>
                                                {t('schedules.autoGenDurationOption', { minutes: 135, jp: 3 })}
                                            </option>
                                        </select>
                                        <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="autogen-frequency" className="text-sm font-medium block">
                                        {t('schedules.autoGenSessionsPerWeekLabel')}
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

                            <div className="p-3 rounded-xl bg-muted/50 border text-xs text-muted-foreground leading-relaxed">
                                {t('schedules.autoGenRulesNote', {
                                    start: context.workStartTime,
                                    end: context.workEndTime,
                                })}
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