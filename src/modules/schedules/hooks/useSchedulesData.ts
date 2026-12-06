// src/modules/schedules/hooks/useSchedulesData.ts
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '@/modules/auth/store/auth.store';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { useTranslation } from '@/hooks/useTranslation';
import type { TranslationKey } from '@/constants/translations';
import {
  getDayLabel,
  getJakartaNowInfo,
  schedulesService,
  timeToMinutes,
} from '../services/schedules.service';
import type {
  AutoScheduleOptions,
  AutoScheduleResult,
  DailySortField,
  DayOfWeekNumber,
  ScheduleClassOption,
  ScheduleEntryItem,
  ScheduleSchoolContext,
  ScheduleSubjectOption,
  ScheduleTeacherOption,
  ScheduleViewTab,
  SortDirection,
  TeacherLoadSortField,
} from '../types/schedules.types';

export interface UseSchedulesOptions {
  isId?: boolean;
  selectedSchoolId?: string | null;
  selectedAcademicYearId?: string | null;
}

export function useSchedulesData(options?: boolean | UseSchedulesOptions) {
  const { t, locale } = useTranslation();

  const optionIsId =
    typeof options === 'boolean' ? options : options?.isId;

  const isId = locale
    ? !locale.toLowerCase().startsWith('en')
    : optionIsId !== undefined
      ? optionIsId
      : true;

  const getLocalizedDay = useCallback(
    (day: DayOfWeekNumber): string => {
      const key = `schedules.days.${day}` as TranslationKey;
      const translated = t(key);
      return translated && translated !== key
        ? translated
        : getDayLabel(day, isId);
    },
    [t, isId]
  );

  const overrideSchoolId =
    typeof options === 'object' ? options?.selectedSchoolId ?? null : null;
  const overrideAcademicYearId =
    typeof options === 'object' ? options?.selectedAcademicYearId ?? null : null;

  const authUser = useAuthStore((state) => state.user);
  const activeSchool = useAuthStore((state) => state.school);

  const resolvedSchoolId = useMemo(
    () => overrideSchoolId ?? activeSchool?.id ?? authUser?.schoolId ?? null,
    [overrideSchoolId, activeSchool?.id, authUser?.schoolId]
  );

  const teacherScope = useTeacherScope(resolvedSchoolId);

  const [rawContext, setRawContext] = useState<ScheduleSchoolContext | null>(null);
  const [classes, setClasses] = useState<ScheduleClassOption[]>([]);
  const [subjects, setSubjects] = useState<ScheduleSubjectOption[]>([]);
  const [teachers, setTeachers] = useState<ScheduleTeacherOption[]>([]);
  const [entries, setEntries] = useState<ScheduleEntryItem[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const jakartaNow = useMemo(() => getJakartaNowInfo(), []);
  const [activeTab, setActiveTab] = useState<ScheduleViewTab>('TODAY');
  const [selectedDay, setSelectedDay] = useState<DayOfWeekNumber>(
    jakartaNow.dayOfWeek ?? 1
  );
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyMySchedule, setOnlyMySchedule] = useState<boolean>(false);

  // Sorting state — Daily Schedule
  const [dailySortField, setDailySortField] = useState<DailySortField>('time');
  const [dailySortDir, setDailySortDir] = useState<SortDirection>('asc');

  // Sorting state — Teacher Load
  const [teacherSortField, setTeacherSortField] =
    useState<TeacherLoadSortField>('fullName');
  const [teacherSortDir, setTeacherSortDir] = useState<SortDirection>('asc');

  // Pagination state — Daily Schedule
  const [dailyPage, setDailyPage] = useState<number>(1);
  const [dailyPageSize, setDailyPageSize] = useState<number>(10);

  // Pagination state — Teacher Load
  const [teacherPage, setTeacherPage] = useState<number>(1);
  const [teacherPageSize, setTeacherPageSize] = useState<number>(10);

  const reload = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const ctx = await schedulesService.getContext(
        resolvedSchoolId,
        overrideAcademicYearId
      );
      setRawContext(ctx);

      const bundle = await schedulesService.getBundle(ctx.schoolId, ctx.academicYearId);
      setClasses(bundle.classes);
      setSubjects(bundle.subjects);
      setTeachers(bundle.teachers);
      setEntries(bundle.entries);

      setSelectedClassId((prev) => {
        if (prev && bundle.classes.some((c) => c.id === prev)) return prev;
        if (
          ctx.linkedClassIds.length > 0 &&
          bundle.classes.some((c) => c.id === ctx.linkedClassIds[0])
        ) {
          return ctx.linkedClassIds[0];
        }
        return bundle.classes[0]?.id ?? '';
      });

      if (!ctx.canManageSchedule && ctx.currentTeacherId) {
        setOnlyMySchedule(true);
      } else {
        setOnlyMySchedule(false);
      }
    } catch (err) {
      setRawContext(null);
      setClasses([]);
      setSubjects([]);
      setTeachers([]);
      setEntries([]);
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat data modul jadwal.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [resolvedSchoolId, overrideAcademicYearId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const context = useMemo<ScheduleSchoolContext | null>(() => {
    if (!rawContext) return null;
    return {
      ...rawContext,
      canManageSchedule:
        rawContext.canManageSchedule || teacherScope.hasFullAcademicAccess,
      currentTeacherId: rawContext.currentTeacherId ?? teacherScope.teacherId,
    };
  }, [rawContext, teacherScope.hasFullAcademicAccess, teacherScope.teacherId]);

  const activeDays = useMemo<DayOfWeekNumber[]>(() => {
    if (context?.workDaysMode === 'FIVE_DAYS') return [1, 2, 3, 4, 5];
    return [1, 2, 3, 4, 5, 6];
  }, [context?.workDaysMode]);

  const visibleEntries = useMemo(() => {
    let list = entries;

    if (
      context &&
      ['ORANG_TUA', 'SISWA'].includes(context.primaryRole) &&
      context.linkedClassIds.length > 0
    ) {
      list = list.filter((e) => context.linkedClassIds.includes(e.classId));
    } else if (onlyMySchedule && context?.currentTeacherId) {
      list = list.filter((e) => e.teacherId === context.currentTeacherId);
    }

    return list;
  }, [entries, context, onlyMySchedule]);

  const kpiSummary = useMemo(() => {
    const todayDay = jakartaNow.dayOfWeek ?? 1;
    const todaySessions = visibleEntries.filter((e) => e.dayOfWeek === todayDay);
    const activeClassesCount = new Set(visibleEntries.map((e) => e.classId)).size;
    const teachingTodayTeachersCount = new Set(
      todaySessions.map((e) => e.teacherId).filter(Boolean)
    ).size;

    return {
      activeClassesCount,
      totalClassesCount: classes.length,
      totalWeeklySessions: visibleEntries.length,
      activeSubjectsCount: subjects.length,
      teachingTodayTeachersCount,
      todaySessionsCount: todaySessions.length,
      todayDayLabel: getLocalizedDay(todayDay),
    };
  }, [
    visibleEntries,
    classes.length,
    subjects.length,
    jakartaNow.dayOfWeek,
    getLocalizedDay,
  ]);

  const weeklyOverview = useMemo(() => {
    return activeDays.map((day) => ({
      dayOfWeek: day,
      label: getLocalizedDay(day),
      sessions: visibleEntries.filter((e) => e.dayOfWeek === day).length,
      isToday: jakartaNow.dayOfWeek === day,
      isSelected: selectedDay === day,
    }));
  }, [
    activeDays,
    visibleEntries,
    jakartaNow.dayOfWeek,
    selectedDay,
    getLocalizedDay,
  ]);

  // Filtered + Sorted Daily Schedule
  const filteredDaySchedule = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sortLocale = isId ? 'id' : 'en';
    const mult = dailySortDir === 'asc' ? 1 : -1;

    return visibleEntries
      .filter((e) => e.dayOfWeek === selectedDay)
      .filter((e) => {
        if (!q) return true;
        return (
          e.subjectName.toLowerCase().includes(q) ||
          e.className.toLowerCase().includes(q) ||
          e.teacherName.toLowerCase().includes(q) ||
          (e.room ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (dailySortField === 'time') {
          return (timeToMinutes(a.startTime) - timeToMinutes(b.startTime)) * mult;
        }
        if (dailySortField === 'subjectName') {
          return a.subjectName.localeCompare(b.subjectName, sortLocale) * mult;
        }
        if (dailySortField === 'className') {
          return (
            a.className.localeCompare(b.className, sortLocale, { numeric: true }) *
            mult
          );
        }
        return a.teacherName.localeCompare(b.teacherName, sortLocale) * mult;
      });
  }, [visibleEntries, selectedDay, searchQuery, dailySortField, dailySortDir, isId]);

  useEffect(() => {
    setDailyPage(1);
  }, [selectedDay, searchQuery, onlyMySchedule, dailySortField, dailySortDir, dailyPageSize]);

  const dailyTotalPages = useMemo(() => {
    if (dailyPageSize <= 0) return 1;
    return Math.max(1, Math.ceil(filteredDaySchedule.length / dailyPageSize));
  }, [filteredDaySchedule.length, dailyPageSize]);

  const safeDailyPage = Math.min(Math.max(1, dailyPage), dailyTotalPages);

  const paginatedDaySchedule = useMemo(() => {
    if (dailyPageSize <= 0) return filteredDaySchedule;
    const startIdx = (safeDailyPage - 1) * dailyPageSize;
    return filteredDaySchedule.slice(startIdx, startIdx + dailyPageSize);
  }, [filteredDaySchedule, safeDailyPage, dailyPageSize]);

  const toggleDailySort = useCallback((field: DailySortField) => {
    setDailySortField((prevField) => {
      if (prevField === field) {
        setDailySortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }
      setDailySortDir('asc');
      return field;
    });
  }, []);

  const weeklyClassMatrix = useMemo(() => {
    const classEntries = entries.filter((e) => e.classId === selectedClassId);
    return activeDays.map((day) => ({
      dayOfWeek: day,
      dayName: getLocalizedDay(day),
      items: classEntries
        .filter((e) => e.dayOfWeek === day)
        .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
    }));
  }, [entries, selectedClassId, activeDays, getLocalizedDay]);

  // Filtered + Sorted Teacher Load
  const teacherLoadList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sortLocale = isId ? 'id' : 'en';
    const mult = teacherSortDir === 'asc' ? 1 : -1;

    return teachers
      .filter((tch) => {
        if (!q) return true;
        return (
          tch.fullName.toLowerCase().includes(q) ||
          (tch.subjects ?? '').toLowerCase().includes(q)
        );
      })
      .map((teacher) => {
        const teacherSessions = entries.filter((e) => e.teacherId === teacher.id);
        const uniqueClasses = Array.from(new Set(teacherSessions.map((s) => s.className)));
        const totalMinutes = teacherSessions.reduce(
          (acc, s) => acc + (timeToMinutes(s.endTime) - timeToMinutes(s.startTime)),
          0
        );
        return {
          teacher,
          sessionCount: teacherSessions.length,
          totalMinutes,
          totalHoursFormatted: (totalMinutes / 60).toFixed(1),
          uniqueClasses,
        };
      })
      .sort((a, b) => {
        if (teacherSortField === 'fullName') {
          return a.teacher.fullName.localeCompare(b.teacher.fullName, sortLocale) * mult;
        }
        if (teacherSortField === 'subjects') {
          return (
            (a.teacher.subjects ?? '').localeCompare(
              b.teacher.subjects ?? '',
              sortLocale
            ) * mult
          );
        }
        if (teacherSortField === 'sessionCount') {
          return (a.sessionCount - b.sessionCount) * mult;
        }
        return (a.totalMinutes - b.totalMinutes) * mult;
      });
  }, [teachers, entries, searchQuery, teacherSortField, teacherSortDir, isId]);

  useEffect(() => {
    setTeacherPage(1);
  }, [searchQuery, teacherSortField, teacherSortDir, teacherPageSize]);

  const teacherTotalPages = useMemo(() => {
    if (teacherPageSize <= 0) return 1;
    return Math.max(1, Math.ceil(teacherLoadList.length / teacherPageSize));
  }, [teacherLoadList.length, teacherPageSize]);

  const safeTeacherPage = Math.min(Math.max(1, teacherPage), teacherTotalPages);

  const paginatedTeacherLoadList = useMemo(() => {
    if (teacherPageSize <= 0) return teacherLoadList;
    const startIdx = (safeTeacherPage - 1) * teacherPageSize;
    return teacherLoadList.slice(startIdx, startIdx + teacherPageSize);
  }, [teacherLoadList, safeTeacherPage, teacherPageSize]);

  const toggleTeacherSort = useCallback((field: TeacherLoadSortField) => {
    setTeacherSortField((prevField) => {
      if (prevField === field) {
        setTeacherSortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }
      setTeacherSortDir('asc');
      return field;
    });
  }, []);

  const removeEntry = useCallback(
    async (entry: ScheduleEntryItem) => {
      if (!context) return;
      try {
        setDeletingId(entry.id);
        setErrorMessage(null);
        await schedulesService.deleteEntry(entry.id, context.schoolId);
        await reload();
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal menghapus sesi jadwal.'
        );
      } finally {
        setDeletingId(null);
      }
    },
    [context, reload]
  );

  const runAutoGenerate = useCallback(
    async (genOptions: AutoScheduleOptions): Promise<AutoScheduleResult> => {
      if (!context) {
        throw new Error('Konteks sekolah belum siap.');
      }
      const result = await schedulesService.autoGenerateSchedule({
        context,
        classes,
        subjects,
        teachers,
        existingEntries: entries,
        options: genOptions,
      });
      await reload();
      return result;
    },
    [context, classes, subjects, teachers, entries, reload]
  );

  return {
    isId,
    getLocalizedDay,
    context,
    classes,
    subjects,
    teachers,
    entries,
    isLoading,
    errorMessage,
    deletingId,
    jakartaNow,
    activeTab,
    setActiveTab,
    selectedDay,
    setSelectedDay,
    selectedClassId,
    setSelectedClassId,
    searchQuery,
    setSearchQuery,
    onlyMySchedule,
    setOnlyMySchedule,
    kpiSummary,
    weeklyOverview,

    // Daily table + sorting + pagination
    filteredDaySchedule,
    paginatedDaySchedule,
    dailySortField,
    dailySortDir,
    toggleDailySort,
    dailyPage: safeDailyPage,
    setDailyPage,
    dailyPageSize,
    setDailyPageSize,
    dailyTotalPages,

    // Matrix
    weeklyClassMatrix,

    // Teacher load + sorting + pagination
    teacherLoadList,
    paginatedTeacherLoadList,
    teacherSortField,
    teacherSortDir,
    toggleTeacherSort,
    teacherPage: safeTeacherPage,
    setTeacherPage,
    teacherPageSize,
    setTeacherPageSize,
    teacherTotalPages,

    reload,
    removeEntry,
    runAutoGenerate,
  };
}