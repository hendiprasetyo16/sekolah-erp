// src/modules/schedules/components/ScheduleFormModal.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertTriangle,
    BookCheck,
    ChevronDown,
    Clock,
    Loader2,
    MapPin,
    RotateCcw,
    Save,
    X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/services/supabase.client';
import { useTranslation } from '@/hooks/useTranslation';
import type { TranslationKey } from '@/constants/translations';
import {
    detectScheduleConflicts,
    getDayLabel,
    matchTeachersForSubject,
    minutesToHHMM,
    resolveClassJpMinutes,
    sanitizeJpMinutes,
    schedulesService,
    timeToMinutes,
    type JpDurationMode,
    type TeacherSubjectAssignmentRecord,
} from '../services/schedules.service';
import type {
    DayOfWeekNumber,
    ScheduleClassOption,
    ScheduleEntryItem,
    ScheduleSubjectOption,
    ScheduleTeacherOption,
    WorkDaysMode,
} from '../types/schedules.types';

interface ScheduleFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSaved: () => Promise<void> | void;
    schoolId: string;
    academicYearId: string;
    workDaysMode: WorkDaysMode;
    jpDurationMode?: JpDurationMode;
    jpDurationMinutes?: number;
    classes: ScheduleClassOption[];
    subjects: ScheduleSubjectOption[];
    teachers: ScheduleTeacherOption[];
    existingEntries: ScheduleEntryItem[];
    editingEntry: ScheduleEntryItem | null;
    defaultClassId?: string;
    defaultDayOfWeek?: DayOfWeekNumber;
    isId?: boolean;
}

const SELECT_FIELD_CLASS =
    'appearance-none w-full h-10 rounded-lg border border-input bg-background text-foreground pl-3 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors';

const MAX_DAY_MINUTES = 23 * 60 + 59;

function computeEndTimeFromDuration(startHHMM: string, durationMinutes: number): string {
    const startMin = timeToMinutes(startHHMM);
    const safeDuration = Math.max(15, Math.trunc(durationMinutes));
    const endMin = Math.min(MAX_DAY_MINUTES, startMin + safeDuration);
    return minutesToHHMM(endMin);
}

function findAssignmentForSelection(
    assignments: TeacherSubjectAssignmentRecord[],
    targetClassId: string,
    targetSubjectId: string,
    targetTeacherId?: string
): TeacherSubjectAssignmentRecord | null {
    if (!targetClassId || !targetSubjectId || assignments.length === 0) {
        return null;
    }

    const pairMatches = assignments.filter(
        (a) => a.classId === targetClassId && a.subjectId === targetSubjectId
    );
    if (pairMatches.length === 0) return null;

    if (targetTeacherId) {
        const teacherMatch = pairMatches.find((a) => a.teacherId === targetTeacherId);
        if (teacherMatch) return teacherMatch;
    }

    return (
        [...pairMatches].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))[0] ??
        null
    );
}

export const ScheduleFormModal: React.FC<ScheduleFormModalProps> = ({
    isOpen,
    onClose,
    onSaved,
    schoolId,
    academicYearId,
    workDaysMode,
    jpDurationMode,
    jpDurationMinutes,
    classes,
    subjects,
    teachers,
    existingEntries,
    editingEntry,
    defaultClassId,
    defaultDayOfWeek,
    isId: isIdProp,
}) => {
    const { t, locale } = useTranslation();

    const isId = locale
        ? !locale.toLowerCase().startsWith('en')
        : isIdProp !== undefined
            ? isIdProp
            : true;

    const [fetchedJpMode, setFetchedJpMode] = useState<JpDurationMode>(
        jpDurationMode === 'MANUAL' ? 'MANUAL' : 'AUTO'
    );
    const [fetchedSchoolJpMinutes, setFetchedSchoolJpMinutes] = useState<number>(
        sanitizeJpMinutes(jpDurationMinutes, 45)
    );

    useEffect(() => {
        if (jpDurationMode !== undefined) {
            setFetchedJpMode(jpDurationMode === 'MANUAL' ? 'MANUAL' : 'AUTO');
        }
    }, [jpDurationMode]);

    useEffect(() => {
        if (jpDurationMinutes !== undefined) {
            setFetchedSchoolJpMinutes(sanitizeJpMinutes(jpDurationMinutes, 45));
        }
    }, [jpDurationMinutes]);

    useEffect(() => {
        if (
            !isOpen ||
            !schoolId ||
            (jpDurationMode !== undefined && jpDurationMinutes !== undefined)
        ) {
            return;
        }
        let cancelled = false;

        supabase
            .from('schools')
            .select('jpDurationMode, jpDurationMinutes')
            .eq('id', schoolId)
            .maybeSingle()
            .then(({ data }) => {
                if (cancelled || !data) return;
                if (jpDurationMode === undefined && data.jpDurationMode != null) {
                    setFetchedJpMode(data.jpDurationMode === 'MANUAL' ? 'MANUAL' : 'AUTO');
                }
                if (jpDurationMinutes === undefined && data.jpDurationMinutes != null) {
                    setFetchedSchoolJpMinutes(sanitizeJpMinutes(data.jpDurationMinutes, 45));
                }
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, schoolId, jpDurationMode, jpDurationMinutes]);

    const effectiveJpMode: JpDurationMode =
        jpDurationMode !== undefined
            ? jpDurationMode === 'MANUAL'
                ? 'MANUAL'
                : 'AUTO'
            : fetchedJpMode;

    const getLocalizedDay = (day: DayOfWeekNumber): string => {
        const key = `schedules.days.${day}` as TranslationKey;
        const translated = t(key);
        return translated && translated !== key
            ? translated
            : getDayLabel(day, isId);
    };

    const allowedDays = useMemo<DayOfWeekNumber[]>(
        () => (workDaysMode === 'FIVE_DAYS' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6]),
        [workDaysMode]
    );

    const getMinutesPerJpForClass = useCallback(
        (targetClassId: string): number => {
            const baseSchoolJp =
                jpDurationMinutes !== undefined
                    ? sanitizeJpMinutes(jpDurationMinutes, 45)
                    : fetchedSchoolJpMinutes;
            const targetClass = classes.find((c) => c.id === targetClassId);
            return resolveClassJpMinutes(
                baseSchoolJp,
                targetClass?.gradeLevel,
                false,
                effectiveJpMode
            );
        },
        [jpDurationMinutes, fetchedSchoolJpMinutes, classes, effectiveJpMode]
    );

    const [classId, setClassId] = useState<string>('');
    const [subjectId, setSubjectId] = useState<string>('');
    const [teacherId, setTeacherId] = useState<string>('');
    const [dayOfWeek, setDayOfWeek] = useState<DayOfWeekNumber>(1);
    const [startTime, setStartTime] = useState<string>('07:30');
    const [endTime, setEndTime] = useState<string>('09:00');
    const [isEndTimeManual, setIsEndTimeManual] = useState<boolean>(false);
    const [room, setRoom] = useState<string>('');
    const [notes, setNotes] = useState<string>('');
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [showAllClasses, setShowAllClasses] = useState<boolean>(false);
    const [subjectAssignments, setSubjectAssignments] = useState<
        TeacherSubjectAssignmentRecord[]
    >([]);

    const hasSyncedAssignmentsRef = useRef<boolean>(false);

    useEffect(() => {
        if (!isOpen) {
            hasSyncedAssignmentsRef.current = false;
        }
    }, [isOpen]);

    const resolveDefaultTeacherId = useCallback(
        (
            targetClassId: string,
            targetSubjectId: string,
            assignmentsList: TeacherSubjectAssignmentRecord[]
        ): string => {
            if (!targetSubjectId) return '';

            const activeTeacherIds = new Set(
                teachers.filter((tch) => tch.isActive).map((tch) => tch.id)
            );

            if (targetClassId && assignmentsList.length > 0) {
                const classMatches = assignmentsList
                    .filter(
                        (a) =>
                            a.classId === targetClassId &&
                            a.subjectId === targetSubjectId &&
                            activeTeacherIds.has(a.teacherId)
                    )
                    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));

                if (classMatches.length > 0) {
                    return classMatches[0].teacherId;
                }
            }

            const sameClassSubjTeacher = existingEntries.find(
                (e) =>
                    e.isActive &&
                    e.classId === targetClassId &&
                    e.subjectId === targetSubjectId &&
                    Boolean(e.teacherId)
            )?.teacherId;

            if (sameClassSubjTeacher) {
                return sameClassSubjTeacher;
            }

            const subj = subjects.find((s) => s.id === targetSubjectId);
            if (!subj) return '';

            const matched = matchTeachersForSubject(subj, teachers);
            if (matched.length === 0) return '';
            if (matched.length === 1) return matched[0].id;

            const targetClass = classes.find((c) => c.id === targetClassId);
            if (targetClass?.homeroomTeacherId) {
                const homeroomMatch = matched.find(
                    (m) => m.id === targetClass.homeroomTeacherId
                );
                if (homeroomMatch) return homeroomMatch.id;
            }

            const sortedByLoad = [...matched].sort((a, b) => {
                const loadA = existingEntries.filter((e) => e.teacherId === a.id).length;
                const loadB = existingEntries.filter((e) => e.teacherId === b.id).length;
                return loadA - loadB;
            });

            return sortedByLoad[0]?.id ?? '';
        },
        [classes, subjects, teachers, existingEntries]
    );

    useEffect(() => {
        if (!isOpen) return;
        setSubmitError(null);
        setShowAllClasses(false);

        if (editingEntry) {
            setClassId(editingEntry.classId);
            setSubjectId(editingEntry.subjectId ?? subjects[0]?.id ?? '');
            setTeacherId(editingEntry.teacherId ?? '');
            setDayOfWeek(editingEntry.dayOfWeek);
            setStartTime(editingEntry.startTime);
            setEndTime(editingEntry.endTime);
            setIsEndTimeManual(true);
            setRoom(editingEntry.room ?? '');
            setNotes(editingEntry.notes ?? '');
        } else {
            const initialClassId = defaultClassId || classes[0]?.id || '';
            const initialSubjectId = subjects[0]?.id || '';
            const initialTeacherId = resolveDefaultTeacherId(
                initialClassId,
                initialSubjectId,
                subjectAssignments
            );
            const initialAssignment = findAssignmentForSelection(
                subjectAssignments,
                initialClassId,
                initialSubjectId,
                initialTeacherId
            );
            const minsPerJp = getMinutesPerJpForClass(initialClassId);
            const initialStart = '07:30';
            const initialDuration = initialAssignment
                ? initialAssignment.weeklyHours * minsPerJp
                : 2 * minsPerJp;

            setClassId(initialClassId);
            setSubjectId(initialSubjectId);
            setTeacherId(initialTeacherId);
            setDayOfWeek(
                defaultDayOfWeek && allowedDays.includes(defaultDayOfWeek)
                    ? defaultDayOfWeek
                    : 1
            );
            setStartTime(initialStart);
            setEndTime(computeEndTimeFromDuration(initialStart, initialDuration));
            setIsEndTimeManual(false);
            setRoom('');
            setNotes('');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, editingEntry]);

    useEffect(() => {
        if (!isOpen || editingEntry || isEndTimeManual || !classId) return;
        const minsPerJp = getMinutesPerJpForClass(classId);
        const assign = findAssignmentForSelection(
            subjectAssignments,
            classId,
            subjectId,
            teacherId
        );
        const durationMinutes = assign
            ? assign.weeklyHours * minsPerJp
            : 2 * minsPerJp;
        setEndTime(computeEndTimeFromDuration(startTime, durationMinutes));
    }, [
        isOpen,
        editingEntry,
        isEndTimeManual,
        classId,
        subjectId,
        teacherId,
        startTime,
        subjectAssignments,
        getMinutesPerJpForClass,
    ]);

    useEffect(() => {
        if (!isOpen || !schoolId || !academicYearId) return;
        let cancelled = false;

        schedulesService
            .getSubjectAssignments(schoolId, academicYearId)
            .then((records) => {
                if (cancelled) return;
                setSubjectAssignments(records);

                if (!editingEntry && !hasSyncedAssignmentsRef.current && records.length > 0) {
                    hasSyncedAssignmentsRef.current = true;

                    const activeClassIds = new Set(classes.map((c) => c.id));
                    const activeSubjectIds = new Set(subjects.map((s) => s.id));
                    const validRecords = records.filter(
                        (r) => activeClassIds.has(r.classId) && activeSubjectIds.has(r.subjectId)
                    );

                    if (validRecords.length > 0) {
                        const recordsForDefaultClass = defaultClassId
                            ? validRecords.filter((r) => r.classId === defaultClassId)
                            : [];

                        let resolvedSubjectId = subjects[0]?.id || '';
                        let resolvedClassId = defaultClassId || classes[0]?.id || '';

                        if (recordsForDefaultClass.length > 0 && defaultClassId) {
                            const assignedSubjIdsForClass = new Set(
                                recordsForDefaultClass.map((r) => r.subjectId)
                            );
                            const firstAssignedSubj = subjects.find((s) =>
                                assignedSubjIdsForClass.has(s.id)
                            );
                            resolvedSubjectId =
                                firstAssignedSubj?.id ?? recordsForDefaultClass[0].subjectId;
                            resolvedClassId = defaultClassId;
                        } else {
                            const assignedSubjIds = new Set(validRecords.map((r) => r.subjectId));
                            const firstAssignedSubj = subjects.find((s) =>
                                assignedSubjIds.has(s.id)
                            );
                            resolvedSubjectId =
                                firstAssignedSubj?.id ?? validRecords[0].subjectId;

                            const assignedClassIdsForSubj = new Set(
                                validRecords
                                    .filter((r) => r.subjectId === resolvedSubjectId)
                                    .map((r) => r.classId)
                            );
                            const firstAssignedClass = classes.find((c) =>
                                assignedClassIdsForSubj.has(c.id)
                            );
                            resolvedClassId =
                                firstAssignedClass?.id ?? validRecords[0].classId;
                        }

                        const resolvedTeacherId = resolveDefaultTeacherId(
                            resolvedClassId,
                            resolvedSubjectId,
                            validRecords
                        );
                        const matchedAssign = findAssignmentForSelection(
                            validRecords,
                            resolvedClassId,
                            resolvedSubjectId,
                            resolvedTeacherId
                        );
                        const minsPerJp = getMinutesPerJpForClass(resolvedClassId);

                        setSubjectId(resolvedSubjectId);
                        setClassId(resolvedClassId);
                        setTeacherId(resolvedTeacherId);

                        if (matchedAssign && !isEndTimeManual) {
                            setEndTime(
                                computeEndTimeFromDuration(
                                    startTime,
                                    matchedAssign.weeklyHours * minsPerJp
                                )
                            );
                        }
                    }
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setSubjectAssignments([]);
                }
            });

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        isOpen,
        schoolId,
        academicYearId,
        editingEntry,
        defaultClassId,
        classes,
        subjects,
        resolveDefaultTeacherId,
        getMinutesPerJpForClass,
    ]);

    const currentMinutesPerJp = useMemo(
        () => getMinutesPerJpForClass(classId),
        [getMinutesPerJpForClass, classId]
    );

    const matchedAssignment = useMemo(
        () =>
            findAssignmentForSelection(
                subjectAssignments,
                classId,
                subjectId,
                teacherId
            ),
        [subjectAssignments, classId, subjectId, teacherId]
    );

    const recommendedEndTimeFromJp = useMemo(() => {
        if (!matchedAssignment) return null;
        return computeEndTimeFromDuration(
            startTime,
            matchedAssignment.weeklyHours * currentMinutesPerJp
        );
    }, [matchedAssignment, startTime, currentMinutesPerJp]);

    const assignedClassIdsForSelectedSubject = useMemo(() => {
        const set = new Set<string>();
        if (!subjectId || subjectAssignments.length === 0) return set;
        for (const item of subjectAssignments) {
            if (item.subjectId === subjectId) {
                set.add(item.classId);
            }
        }
        return set;
    }, [subjectId, subjectAssignments]);

    const hasClassFilterAvailable =
        subjectAssignments.length > 0 && assignedClassIdsForSelectedSubject.size > 0;

    const displayedClasses = useMemo(() => {
        if (showAllClasses || !hasClassFilterAvailable) {
            return classes;
        }
        return classes.filter(
            (cls) =>
                assignedClassIdsForSelectedSubject.has(cls.id) ||
                editingEntry?.classId === cls.id
        );
    }, [
        classes,
        showAllClasses,
        hasClassFilterAvailable,
        assignedClassIdsForSelectedSubject,
        editingEntry?.classId,
    ]);

    const orderedSubjects = useMemo(() => {
        if (subjectAssignments.length === 0) {
            return subjects.map((s) => ({ ...s, hasAssignments: false }));
        }
        const assignedSubjectIds = new Set(subjectAssignments.map((a) => a.subjectId));
        const withAssign = subjects
            .filter((s) => assignedSubjectIds.has(s.id))
            .map((s) => ({ ...s, hasAssignments: true }));
        const withoutAssign = subjects
            .filter((s) => !assignedSubjectIds.has(s.id))
            .map((s) => ({ ...s, hasAssignments: false }));
        return [...withAssign, ...withoutAssign];
    }, [subjects, subjectAssignments]);

    const applyAutoEndTimeForSelection = (
        targetClassId: string,
        targetSubjectId: string,
        targetTeacherId: string,
        baseStartTime: string
    ) => {
        const minsPerJp = getMinutesPerJpForClass(targetClassId);
        const assign = findAssignmentForSelection(
            subjectAssignments,
            targetClassId,
            targetSubjectId,
            targetTeacherId
        );
        const durationMinutes = assign
            ? assign.weeklyHours * minsPerJp
            : 2 * minsPerJp;

        setIsEndTimeManual(false);
        setEndTime(computeEndTimeFromDuration(baseStartTime, durationMinutes));
    };

    const handleClassChange = (nextClassId: string) => {
        setClassId(nextClassId);
        if (!editingEntry) {
            const recommendedTeacher = resolveDefaultTeacherId(
                nextClassId,
                subjectId,
                subjectAssignments
            );
            const effectiveTeacher = recommendedTeacher || teacherId;
            if (recommendedTeacher) {
                setTeacherId(recommendedTeacher);
            }
            applyAutoEndTimeForSelection(
                nextClassId,
                subjectId,
                effectiveTeacher,
                startTime
            );
        }
    };

    const handleSubjectChange = (nextSubjectId: string) => {
        setSubjectId(nextSubjectId);

        const assignedIdsForNext = new Set(
            subjectAssignments
                .filter((a) => a.subjectId === nextSubjectId)
                .map((a) => a.classId)
        );

        let effectiveClassId = classId;
        if (
            !editingEntry &&
            !showAllClasses &&
            assignedIdsForNext.size > 0 &&
            !assignedIdsForNext.has(classId)
        ) {
            const firstValidClass = classes.find((c) => assignedIdsForNext.has(c.id));
            if (firstValidClass) {
                effectiveClassId = firstValidClass.id;
                setClassId(effectiveClassId);
            }
        }

        if (!editingEntry) {
            const nextTeacherId = resolveDefaultTeacherId(
                effectiveClassId,
                nextSubjectId,
                subjectAssignments
            );
            setTeacherId(nextTeacherId);
            applyAutoEndTimeForSelection(
                effectiveClassId,
                nextSubjectId,
                nextTeacherId,
                startTime
            );
        }
    };

    const handleTeacherChange = (nextTeacherId: string) => {
        setTeacherId(nextTeacherId);
        if (!editingEntry && !isEndTimeManual) {
            const assign = findAssignmentForSelection(
                subjectAssignments,
                classId,
                subjectId,
                nextTeacherId
            );
            if (assign) {
                setEndTime(
                    computeEndTimeFromDuration(
                        startTime,
                        assign.weeklyHours * currentMinutesPerJp
                    )
                );
            }
        }
    };

    const handleStartTimeChange = (nextStartTime: string) => {
        const prevDuration = Math.max(
            15,
            timeToMinutes(endTime) - timeToMinutes(startTime)
        );
        setStartTime(nextStartTime);

        if (!nextStartTime) return;

        if (!isEndTimeManual) {
            const duration = matchedAssignment
                ? matchedAssignment.weeklyHours * currentMinutesPerJp
                : prevDuration;
            setEndTime(computeEndTimeFromDuration(nextStartTime, duration));
        }
    };

    const handleEndTimeChange = (nextEndTime: string) => {
        setEndTime(nextEndTime);
        setIsEndTimeManual(true);
    };

    const handleApplyWeeklyHoursEndTime = () => {
        if (!recommendedEndTimeFromJp) return;
        setEndTime(recommendedEndTimeFromJp);
        setIsEndTimeManual(false);
    };

    const { assignedTeachers, matchedTeachers, otherTeachers } = useMemo(() => {
        const assignedIds = new Set(
            subjectAssignments
                .filter((a) => a.classId === classId && a.subjectId === subjectId)
                .map((a) => a.teacherId)
        );

        const assigned = teachers.filter((tch) => assignedIds.has(tch.id));
        const selectedSubj = subjects.find((s) => s.id === subjectId);

        if (!selectedSubj) {
            const others = teachers.filter((tch) => !assignedIds.has(tch.id));
            return { assignedTeachers: assigned, matchedTeachers: [], otherTeachers: others };
        }

        const matchedAll = matchTeachersForSubject(selectedSubj, teachers);
        const matched = matchedAll.filter((m) => !assignedIds.has(m.id));
        const matchedIds = new Set(matched.map((m) => m.id));
        const others = teachers.filter(
            (tch) => !assignedIds.has(tch.id) && !matchedIds.has(tch.id)
        );

        return {
            assignedTeachers: assigned,
            matchedTeachers: matched,
            otherTeachers: others,
        };
    }, [classId, subjectId, subjects, teachers, subjectAssignments]);

    const timeInvalid = useMemo(
        () => timeToMinutes(endTime) <= timeToMinutes(startTime),
        [startTime, endTime]
    );

    const liveConflicts = useMemo(() => {
        if (!classId || timeInvalid) return [];
        return detectScheduleConflicts(
            {
                id: editingEntry?.id,
                classId,
                teacherId: teacherId || null,
                dayOfWeek,
                startTime,
                endTime,
                room,
            },
            existingEntries,
            isId
        );
    }, [
        editingEntry?.id,
        classId,
        teacherId,
        dayOfWeek,
        startTime,
        endTime,
        room,
        existingEntries,
        timeInvalid,
        isId,
    ]);

    const teacherSessionCount = useMemo(() => {
        if (!teacherId) return 0;
        return existingEntries.filter(
            (e) => e.teacherId === teacherId && e.id !== editingEntry?.id
        ).length;
    }, [teacherId, existingEntries, editingEntry?.id]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitError(null);

        if (timeInvalid) {
            setSubmitError(t('schedules.errEndBeforeStart'));
            return;
        }

        if (liveConflicts.length > 0) {
            setSubmitError(liveConflicts[0].message);
            return;
        }

        try {
            setIsSubmitting(true);
            await schedulesService.saveEntry({
                id: editingEntry?.id,
                schoolId,
                academicYearId,
                classId,
                subjectId,
                teacherId: teacherId || null,
                dayOfWeek,
                startTime,
                endTime,
                room,
                notes,
            });
            await onSaved();
            onClose();
        } catch (err) {
            setSubmitError(
                err instanceof Error ? err.message : t('schedules.errSaveGeneric')
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const expectedTotalMinutes = matchedAssignment
        ? matchedAssignment.weeklyHours * currentMinutesPerJp
        : 0;

    const jpModeLabel =
        effectiveJpMode === 'MANUAL'
            ? isId
                ? 'Manual Sekolah'
                : 'School Manual'
            : isId
                ? 'Otomatis Jenjang'
                : 'Auto Stage';

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-modal-title"
        >
            <div className="w-full max-w-lg rounded-2xl border bg-card text-card-foreground shadow-xl overflow-hidden">
                <div className="flex items-center justify-between px-6 py-4 border-b bg-muted/30">
                    <div>
                        <h2 id="schedule-modal-title" className="text-lg font-semibold">
                            {editingEntry
                                ? t('schedules.modalEditTitle')
                                : t('schedules.modalCreateTitle')}
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            {t('schedules.modalSubtitle')}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        aria-label={t('schedules.closeModalAria')}
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
                    {submitError && (
                        <div className="flex items-start gap-2.5 p-3 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-sm">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{submitError}</span>
                        </div>
                    )}

                    {!submitError && liveConflicts.length > 0 && (
                        <div className="space-y-1.5 p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs">
                            <div className="font-semibold flex items-center gap-1.5">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                {t('schedules.conflictDetectedTitle')}
                            </div>
                            <ul className="list-disc pl-5 space-y-0.5">
                                {liveConflicts.map((c, i) => (
                                    <li key={i}>{c.message}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label htmlFor="sched-subject" className="text-sm font-medium block">
                            {t('schedules.labelSubject')}
                        </label>
                        <div className="relative">
                            <select
                                id="sched-subject"
                                value={subjectId}
                                onChange={(e) => handleSubjectChange(e.target.value)}
                                required
                                className={SELECT_FIELD_CLASS}
                            >
                                <option value="" disabled>
                                    {t('schedules.selectSubjectPlaceholder')}
                                </option>
                                {orderedSubjects.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.hasAssignments ? '✓ ' : ''}
                                        {s.code ? `[${s.code}] ` : ''}
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label htmlFor="sched-class" className="text-sm font-medium">
                                    {t('schedules.labelClass')}
                                </label>
                                {hasClassFilterAvailable &&
                                    classes.length > assignedClassIdsForSelectedSubject.size && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const nextShowAll = !showAllClasses;
                                                setShowAllClasses(nextShowAll);
                                                if (
                                                    !nextShowAll &&
                                                    !assignedClassIdsForSelectedSubject.has(classId)
                                                ) {
                                                    const firstAssigned = classes.find((c) =>
                                                        assignedClassIdsForSelectedSubject.has(c.id)
                                                    );
                                                    if (firstAssigned) {
                                                        handleClassChange(firstAssigned.id);
                                                    }
                                                }
                                            }}
                                            className="text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                        >
                                            {showAllClasses
                                                ? isId
                                                    ? `Filter penugasan (${assignedClassIdsForSelectedSubject.size})`
                                                    : `Assigned only (${assignedClassIdsForSelectedSubject.size})`
                                                : isId
                                                    ? `Semua kelas (${classes.length})`
                                                    : `All classes (${classes.length})`}
                                        </button>
                                    )}
                            </div>
                            <div className="relative">
                                <select
                                    id="sched-class"
                                    value={classId}
                                    onChange={(e) => handleClassChange(e.target.value)}
                                    required
                                    className={SELECT_FIELD_CLASS}
                                >
                                    <option value="" disabled>
                                        {t('schedules.selectClassPlaceholder')}
                                    </option>
                                    {displayedClasses.map((cls) => (
                                        <option key={cls.id} value={cls.id}>
                                            {cls.name} {cls.major ? `(${cls.major})` : ''}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="sched-day" className="text-sm font-medium block">
                                {t('schedules.labelDay')}
                            </label>
                            <div className="relative">
                                <select
                                    id="sched-day"
                                    value={dayOfWeek}
                                    onChange={(e) =>
                                        setDayOfWeek(Number(e.target.value) as DayOfWeekNumber)
                                    }
                                    required
                                    className={SELECT_FIELD_CLASS}
                                >
                                    {allowedDays.map((d) => (
                                        <option key={d} value={d}>
                                            {getLocalizedDay(d)}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label htmlFor="sched-teacher" className="text-sm font-medium">
                                {t('schedules.labelTeacher')}
                            </label>
                            {teacherId && (
                                <span className="text-[11px] text-muted-foreground">
                                    {t('schedules.teacherTotalScheduled')}{' '}
                                    <strong>
                                        {t('schedules.teacherSessionsPerWeek', {
                                            count: teacherSessionCount + 1,
                                        })}
                                    </strong>
                                </span>
                            )}
                        </div>
                        <div className="relative">
                            <select
                                id="sched-teacher"
                                value={teacherId}
                                onChange={(e) => handleTeacherChange(e.target.value)}
                                className={SELECT_FIELD_CLASS}
                            >
                                <option value="">{t('schedules.unassignedTeacherOption')}</option>
                                {assignedTeachers.map((tch) => (
                                    <option key={tch.id} value={tch.id}>
                                        ✓ [Penugasan Kelas] {tch.fullName}
                                    </option>
                                ))}
                                {matchedTeachers.map((tch) => (
                                    <option key={tch.id} value={tch.id}>
                                        ★ {tch.fullName} {tch.subjects ? `— ${tch.subjects}` : ''}
                                    </option>
                                ))}
                                {otherTeachers.map((tch) => (
                                    <option key={tch.id} value={tch.id}>
                                        {tch.fullName} {tch.subjects ? `— ${tch.subjects}` : ''}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label
                                    htmlFor="sched-start"
                                    className="text-sm font-medium flex items-center gap-1.5"
                                >
                                    <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                    {t('schedules.labelStartTime')}
                                </label>
                                <Input
                                    id="sched-start"
                                    type="time"
                                    value={startTime}
                                    onChange={(e) => handleStartTimeChange(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="sched-end"
                                    className="text-sm font-medium flex items-center gap-1.5"
                                >
                                    <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                    {t('schedules.labelEndTime')}
                                </label>
                                <Input
                                    id="sched-end"
                                    type="time"
                                    value={endTime}
                                    onChange={(e) => handleEndTimeChange(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        {matchedAssignment && recommendedEndTimeFromJp && (
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 text-xs">
                                <div className="flex items-center gap-1.5 text-muted-foreground">
                                    <BookCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <span>
                                        {isId ? (
                                            <>
                                                Penugasan resmi:{' '}
                                                <strong className="text-foreground">
                                                    {matchedAssignment.weeklyHours} JP
                                                </strong>{' '}
                                                ({expectedTotalMinutes} menit @ {currentMinutesPerJp} mnt/JP ·{' '}
                                                {jpModeLabel})
                                            </>
                                        ) : (
                                            <>
                                                Official assignment:{' '}
                                                <strong className="text-foreground">
                                                    {matchedAssignment.weeklyHours} JP
                                                </strong>{' '}
                                                ({expectedTotalMinutes} mins @ {currentMinutesPerJp} min/JP ·{' '}
                                                {jpModeLabel})
                                            </>
                                        )}
                                    </span>
                                </div>

                                {endTime !== recommendedEndTimeFromJp && (
                                    <button
                                        type="button"
                                        onClick={handleApplyWeeklyHoursEndTime}
                                        className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                                    >
                                        <RotateCcw className="w-3 h-3" />
                                        {isId
                                            ? `Atur ke ${recommendedEndTimeFromJp}`
                                            : `Set to ${recommendedEndTimeFromJp}`}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {timeInvalid && (
                        <p className="text-xs text-destructive">{t('schedules.errEndBeforeStart')}</p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label
                                htmlFor="sched-room"
                                className="text-sm font-medium flex items-center gap-1.5"
                            >
                                <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                                {t('schedules.labelRoom')}
                            </label>
                            <Input
                                id="sched-room"
                                placeholder={t('schedules.placeholderRoom')}
                                value={room}
                                onChange={(e) => setRoom(e.target.value)}
                                maxLength={80}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="sched-notes" className="text-sm font-medium block">
                                {t('schedules.labelNotes')}
                            </label>
                            <Input
                                id="sched-notes"
                                placeholder={t('schedules.placeholderNotes')}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                maxLength={150}
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-4 border-t">
                        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                            {t('schedules.btnCancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                isSubmitting ||
                                timeInvalid ||
                                liveConflicts.length > 0 ||
                                displayedClasses.length === 0 ||
                                subjects.length === 0
                            }
                            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                            {isSubmitting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Save className="w-4 h-4" />
                            )}
                            {editingEntry
                                ? t('schedules.btnSaveChanges')
                                : t('schedules.btnSaveSchedule')}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
};