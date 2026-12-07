// src/modules/schedules/pages/ScheduleDashboardPage.tsx
import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Filter,
  LayoutGrid,
  ListChecks,
  Loader2,
  MapPin,
  MonitorPlay,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/hooks/useTranslation';
import { timeToMinutes } from '../services/schedules.service';
import { useSchedulesData } from '../hooks/useSchedulesData';
import { ScheduleFormModal } from '../components/ScheduleFormModal';
import { AutoScheduleModal } from '../components/AutoScheduleModal';
import type {
  DayOfWeekNumber,
  ScheduleEntryItem,
  SortDirection,
} from '../types/schedules.types';

interface ScheduleDashboardPageProps {
  isId?: boolean;
  selectedSchoolId?: string | null;
  selectedAcademicYearId?: string | null;
}

function getCategoryBadgeStyle(category: string): string {
  const norm = category.toUpperCase();
  if (norm.includes('KEJURUAN') || norm.includes('PRODUKTIF')) {
    return 'bg-emerald-500/10 text-emerald-700 border-emerald-200 dark:text-emerald-300 dark:border-emerald-800';
  }
  if (norm.includes('MUATAN') || norm.includes('LOKAL')) {
    return 'bg-amber-500/10 text-amber-700 border-amber-200 dark:text-amber-300 dark:border-amber-800';
  }
  if (norm.includes('PILIHAN') || norm.includes('INFORMATIKA')) {
    return 'bg-sky-500/10 text-sky-700 border-sky-200 dark:text-sky-300 dark:border-sky-800';
  }
  return 'bg-slate-500/10 text-slate-700 border-slate-200 dark:text-slate-300 dark:border-slate-700';
}

function SortIndicator({
  active,
  direction,
}: {
  active: boolean;
  direction: SortDirection;
}) {
  if (!active) {
    return <ArrowUpDown className="w-3.5 h-3.5 opacity-45 shrink-0" />;
  }
  return direction === 'asc' ? (
    <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
  ) : (
    <ArrowDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
  );
}

interface TablePaginationBarProps {
  totalItems: number;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

function TablePaginationBar({
  totalItems,
  pageSize,
  onPageSizeChange,
  currentPage,
  totalPages,
  onPageChange,
}: TablePaginationBarProps) {
  const { t } = useTranslation();
  const [pageInput, setPageInput] = useState<string>(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  if (totalItems === 0) return null;

  const effectiveSize = pageSize <= 0 ? totalItems : pageSize;
  const startItem = (currentPage - 1) * effectiveSize + 1;
  const endItem = Math.min(currentPage * effectiveSize, totalItems);

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isNaN(parsed)) {
      setPageInput(String(currentPage));
      return;
    }
    const clamped = Math.min(Math.max(1, parsed), totalPages);
    setPageInput(String(clamped));
    if (clamped !== currentPage) {
      onPageChange(clamped);
    }
  };

  return (
    <div className="px-4 py-3 border-t bg-muted/20 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
      <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
        <span>
          {t('schedules.paginationSummary', {
            start: startItem,
            end: endItem,
            total: totalItems,
          })}
        </span>

        <select
          aria-label={t('schedules.rowsPerPageAria')}
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="h-8 rounded-lg border border-input bg-background text-foreground px-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        >
          <option value={10}>{t('schedules.rowsPerPageOption', { count: 10 })}</option>
          <option value={20}>{t('schedules.rowsPerPageOption', { count: 20 })}</option>
          <option value={50}>{t('schedules.rowsPerPageOption', { count: 50 })}</option>
          <option value={0}>{t('schedules.showAllOption')}</option>
        </select>
      </div>

      {pageSize > 0 && totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            className="h-8 px-2.5 gap-1 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('schedules.prevPageBtn')}</span>
          </Button>

          <div className="inline-flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
            <span>{t('schedules.pageLabel')}</span>
            <input
              type="number"
              min={1}
              max={totalPages}
              aria-label={t('schedules.manualPageInputAria')}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={commitPageInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitPageInput();
                }
              }}
              className="w-14 h-8 rounded-lg border border-input bg-background text-foreground text-center text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
            />
            <span>{t('schedules.pageOfTotal', { total: totalPages })}</span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            className="h-8 px-2.5 gap-1 text-xs"
          >
            <span className="hidden sm:inline">{t('schedules.nextPageBtn')}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

export default function ScheduleDashboardPage({
  isId: isIdProp,
  selectedSchoolId = null,
  selectedAcademicYearId = null,
}: ScheduleDashboardPageProps) {
  const { t, locale } = useTranslation();

  const {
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
    filteredDaySchedule,
    paginatedDaySchedule,
    dailySortField,
    dailySortDir,
    toggleDailySort,
    dailyPage,
    setDailyPage,
    dailyPageSize,
    setDailyPageSize,
    dailyTotalPages,
    weeklyClassMatrix,
    teacherLoadList,
    paginatedTeacherLoadList,
    teacherSortField,
    teacherSortDir,
    toggleTeacherSort,
    teacherPage,
    setTeacherPage,
    teacherPageSize,
    setTeacherPageSize,
    teacherTotalPages,
    reload,
    removeEntry,
    runAutoGenerate,
  } = useSchedulesData({
    isId: isIdProp,
    selectedSchoolId,
    selectedAcademicYearId,
  });

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isAutoGenOpen, setIsAutoGenOpen] = useState<boolean>(false);
  const [editingEntry, setEditingEntry] = useState<ScheduleEntryItem | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<ScheduleEntryItem | null>(null);
  const [modalDefaultDay, setModalDefaultDay] = useState<DayOfWeekNumber>(1);

  useEffect(() => {
    if (!deletingEntry) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingId) {
        setDeletingEntry(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deletingEntry, deletingId]);

  const formattedTodayDate = useMemo(() => {
    return new Intl.DateTimeFormat(
      locale?.toLowerCase().startsWith('en') ? 'en-US' : 'id-ID',
      {
        timeZone: 'Asia/Jakarta',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }
    ).format(new Date());
  }, [locale]);

  const statCards = useMemo(
    () => [
      {
        label: t('schedules.kpiScheduledClasses'),
        value: `${kpiSummary.activeClassesCount} / ${kpiSummary.totalClassesCount}`,
        sub: t('schedules.kpiActiveClassesSub'),
        icon: Users,
        color: 'text-blue-600 dark:text-blue-400',
        bg: 'bg-blue-500/10',
      },
      {
        label: t('schedules.kpiWeeklySessions'),
        value: String(kpiSummary.totalWeeklySessions),
        sub: t('schedules.kpiActiveSubjectsSub', {
          count: kpiSummary.activeSubjectsCount,
        }),
        icon: BookOpen,
        color: 'text-emerald-600 dark:text-emerald-400',
        bg: 'bg-emerald-500/10',
      },
      {
        label: t('schedules.kpiTeachersToday'),
        value: String(kpiSummary.teachingTodayTeachersCount),
        sub: t('schedules.kpiTodaySessionsSub', {
          count: kpiSummary.todaySessionsCount,
          day: kpiSummary.todayDayLabel,
        }),
        icon: MonitorPlay,
        color: 'text-amber-600 dark:text-amber-400',
        bg: 'bg-amber-500/10',
      },
    ],
    [kpiSummary, t]
  );

  const handleOpenCreate = (dayPreset?: DayOfWeekNumber) => {
    setEditingEntry(null);
    setModalDefaultDay(dayPreset ?? selectedDay);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (entry: ScheduleEntryItem) => {
    setEditingEntry(entry);
    setIsModalOpen(true);
  };

  const handleRequestDelete = (entry: ScheduleEntryItem) => {
    setDeletingEntry(entry);
  };

  const handleExecuteDelete = async () => {
    if (!deletingEntry) return;
    try {
      await removeEntry(deletingEntry);
      setDeletingEntry(null);
    } catch {
      // Error ditangani oleh hook useSchedulesData
    }
  };

  if (isLoading && !context) {
    return (
      <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
        <div className="h-10 w-64 rounded-lg bg-muted animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-muted animate-pulse" />
          ))}
        </div>
        <div className="h-96 rounded-2xl bg-muted animate-pulse" />
      </div>
    );
  }

  const dailyRowOffset = dailyPageSize <= 0 ? 0 : (dailyPage - 1) * dailyPageSize;
  const teacherRowOffset =
    teacherPageSize <= 0 ? 0 : (teacherPage - 1) * teacherPageSize;

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto min-w-0">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t('schedules.title')}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground mt-1.5">
            <span className="font-medium text-foreground/80">
              {context?.schoolName ?? t('schedules.defaultSchoolName')}
            </span>
            <span>•</span>
            {context && (
              <>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-emerald-500/10 text-emerald-700 border-emerald-200 dark:text-emerald-300 dark:border-emerald-800"
                >
                  {t('schedules.academicYearPrefix', {
                    year: context.academicYearName,
                  })}
                </Badge>
                <span>•</span>
              </>
            )}
            <span>{formattedTodayDate}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {context?.currentTeacherId && (
            <Button
              type="button"
              variant={onlyMySchedule ? 'default' : 'outline'}
              size="sm"
              onClick={() => setOnlyMySchedule((v) => !v)}
              className={`gap-1.5 ${onlyMySchedule
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : ''
                }`}
            >
              <UserCheck className="w-4 h-4" />
              {onlyMySchedule
                ? t('schedules.mySchedule')
                : t('schedules.allSchedules')}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void reload()}
            disabled={isLoading}
            className="gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            {t('schedules.refresh')}
          </Button>

          {context?.canManageSchedule && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAutoGenOpen(true)}
                className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
              >
                <Sparkles className="w-4 h-4" />
                {t('schedules.generate')}
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => handleOpenCreate()}
                className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
              >
                <Plus className="w-4 h-4" />
                {t('schedules.addSchedule')}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">{t('schedules.errorTitle')}</p>
            <p className="mt-0.5">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
        {statCards.map((stat, idx) => (
          <div
            key={idx}
            className="rounded-2xl border bg-card text-card-foreground shadow-xs p-4 sm:p-5 flex items-center gap-4 min-w-0"
          >
            <div className={`p-3 rounded-xl shrink-0 ${stat.bg}`}>
              <stat.icon className={`w-6 h-6 ${stat.color}`} />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-muted-foreground truncate">
                {stat.label}
              </p>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
                {stat.value}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{stat.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Navigation Tabs & Fixed-Width Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t('schedules.tabListAria')}
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-muted/60 border border-border/80 overflow-x-auto max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'TODAY'}
            onClick={() => setActiveTab('TODAY')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-all ${activeTab === 'TODAY'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-background/60'
              }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>{t('schedules.tabDaily')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'WEEKLY_CLASS'}
            onClick={() => setActiveTab('WEEKLY_CLASS')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-all ${activeTab === 'WEEKLY_CLASS'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-background/60'
              }`}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            <span>{t('schedules.tabWeeklyClass')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'TEACHER_LOAD'}
            onClick={() => setActiveTab('TEACHER_LOAD')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-all ${activeTab === 'TEACHER_LOAD'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-background/60'
              }`}
          >
            <ListChecks className="w-4 h-4 shrink-0" />
            <span>{t('schedules.tabTeacherLoad')}</span>
          </button>
        </div>

        {activeTab !== 'WEEKLY_CLASS' && (
          <div className="relative min-w-0 max-w-full" style={{ width: '260px' }}>
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'TODAY'
                  ? t('schedules.searchDailyPlaceholder')
                  : t('schedules.searchTeacherPlaceholder')
              }
              className="pl-9 pr-8 h-9 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t('schedules.clearSearchAria')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: DAILY SCHEDULE & WEEKLY OVERVIEW */}
      {activeTab === 'TODAY' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 rounded-2xl border bg-card text-card-foreground shadow-xs overflow-hidden min-w-0">
            <div className="p-5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    {t('schedules.dailyHeaderTitle', {
                      day: getLocalizedDay(selectedDay),
                    })}
                  </span>
                  {jakartaNow.dayOfWeek === selectedDay && (
                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600 text-[11px]">
                      {t('schedules.todayBadge')}
                    </Badge>
                  )}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  {t('schedules.showingSessionsCount', {
                    count: filteredDaySchedule.length,
                  })}
                </p>
              </div>

              {context?.canManageSchedule && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenCreate(selectedDay)}
                  className="gap-1.5 self-start sm:self-auto shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('schedules.addOnDayBtn', {
                    day: getLocalizedDay(selectedDay),
                  })}
                </Button>
              )}
            </div>

            {filteredDaySchedule.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-muted/60 flex items-center justify-center mx-auto">
                  <Calendar className="w-6 h-6 text-muted-foreground/60" />
                </div>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">
                    {t('schedules.emptyDayTitle', {
                      day: getLocalizedDay(selectedDay),
                    })}
                  </p>
                  <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
                    {searchQuery
                      ? t('schedules.emptyDaySearchDesc')
                      : t('schedules.emptyDayDefaultDesc')}
                  </p>
                </div>
                {context?.canManageSchedule && !searchQuery && (
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsAutoGenOpen(true)}
                      className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                    >
                      <Sparkles className="w-4 h-4" />
                      {t('schedules.generate')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleOpenCreate(selectedDay)}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <Plus className="w-4 h-4" />
                      {t('schedules.addLessonSessionBtn')}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-muted-foreground uppercase bg-muted/40 border-b">
                      <tr>
                        <th className="px-3.5 py-3 font-medium w-12 text-center whitespace-nowrap">
                          {t('schedules.colNo')}
                        </th>
                        <th className="px-4 py-3 font-medium whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleDailySort('time')}
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase"
                          >
                            <span>{t('schedules.colTime')}</span>
                            <SortIndicator
                              active={dailySortField === 'time'}
                              direction={dailySortDir}
                            />
                          </button>
                        </th>
                        <th className="px-4 py-3 font-medium">
                          <button
                            type="button"
                            onClick={() => toggleDailySort('subjectName')}
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase"
                          >
                            <span>{t('schedules.colSubject')}</span>
                            <SortIndicator
                              active={dailySortField === 'subjectName'}
                              direction={dailySortDir}
                            />
                          </button>
                        </th>
                        <th className="px-4 py-3 font-medium whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleDailySort('className')}
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase"
                          >
                            <span>{t('schedules.colClass')}</span>
                            <SortIndicator
                              active={dailySortField === 'className'}
                              direction={dailySortDir}
                            />
                          </button>
                        </th>
                        <th className="px-4 py-3 font-medium">
                          <button
                            type="button"
                            onClick={() => toggleDailySort('teacherName')}
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase"
                          >
                            <span>{t('schedules.colTeacher')}</span>
                            <SortIndicator
                              active={dailySortField === 'teacherName'}
                              direction={dailySortDir}
                            />
                          </button>
                        </th>
                        <th className="px-4 py-3 font-medium whitespace-nowrap">
                          {t('schedules.colRoom')}
                        </th>
                        {context?.canManageSchedule && (
                          <th className="px-4 py-3 font-medium text-right whitespace-nowrap">
                            {t('schedules.colActions')}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedDaySchedule.map((item, idx) => {
                        const isLiveNow =
                          jakartaNow.dayOfWeek === item.dayOfWeek &&
                          jakartaNow.minutesNow >= timeToMinutes(item.startTime) &&
                          jakartaNow.minutesNow < timeToMinutes(item.endTime);

                        return (
                          <tr
                            key={item.id}
                            className={`border-b last:border-0 transition-colors ${isLiveNow
                              ? 'bg-emerald-500/5 hover:bg-emerald-500/10'
                              : 'hover:bg-muted/30'
                              }`}
                          >
                            <td className="px-3.5 py-3.5 text-center text-xs font-medium text-muted-foreground whitespace-nowrap">
                              {dailyRowOffset + idx + 1}
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-medium text-foreground">
                                <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                <span>
                                  {item.startTime} - {item.endTime}
                                </span>
                              </div>
                              {isLiveNow && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  {t('schedules.inProgressBadge')}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="font-medium text-foreground">
                                {item.subjectName}
                              </div>
                              {item.notes && (
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {item.notes}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <Badge
                                variant="outline"
                                className={`font-medium ${getCategoryBadgeStyle(
                                  item.subjectCategory
                                )}`}
                              >
                                {item.className}
                              </Badge>
                            </td>

                            <td className="px-4 py-3.5 text-muted-foreground">
                              {item.teacherName}
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap text-muted-foreground">
                              <div className="flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>{item.room || '-'}</span>
                              </div>
                            </td>

                            {context?.canManageSchedule && (
                              <td className="px-4 py-3.5 whitespace-nowrap text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(item)}
                                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                                    title={t('schedules.editSessionTitle')}
                                    aria-label={t('schedules.editSessionTitle')}
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDelete(item)}
                                    disabled={deletingId === item.id}
                                    className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-50"
                                    title={t('schedules.deleteSessionTitle')}
                                    aria-label={t('schedules.deleteSessionTitle')}
                                  >
                                    {deletingId === item.id ? (
                                      <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                                    ) : (
                                      <Trash2 className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <TablePaginationBar
                  totalItems={filteredDaySchedule.length}
                  pageSize={dailyPageSize}
                  onPageSizeChange={setDailyPageSize}
                  currentPage={dailyPage}
                  totalPages={dailyTotalPages}
                  onPageChange={setDailyPage}
                />
              </>
            )}
          </div>

          {/* Sidebar: Weekly Day Selector */}
          <div className="rounded-2xl border bg-card text-card-foreground shadow-xs p-5 space-y-4 min-w-0">
            <div>
              <h2 className="text-base sm:text-lg font-semibold">
                {t('schedules.weeklySummaryTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                {t('schedules.weeklySummarySub', {
                  mode:
                    context?.workDaysMode === 'FIVE_DAYS'
                      ? t('schedules.workDays5')
                      : t('schedules.workDays6'),
                })}
              </p>
            </div>

            <div className="space-y-2">
              {weeklyOverview.map((day) => (
                <button
                  key={day.dayOfWeek}
                  type="button"
                  onClick={() => setSelectedDay(day.dayOfWeek)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl border text-left transition-all ${day.isSelected
                    ? 'bg-emerald-500/8 border-emerald-600/40 shadow-xs ring-1 ring-emerald-600/20'
                    : 'bg-card border-border hover:bg-muted/50'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${day.isToday
                        ? 'bg-emerald-500 animate-pulse'
                        : day.isSelected
                          ? 'bg-emerald-600'
                          : 'bg-muted-foreground/30'
                        }`}
                    />
                    <div>
                      <span
                        className={`text-sm font-medium block ${day.isSelected
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-foreground'
                          }`}
                      >
                        {day.label}
                      </span>
                      {day.isToday && (
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          {t('schedules.todayBadge')}
                        </span>
                      )}
                    </div>
                  </div>

                  <Badge
                    variant={day.isSelected ? 'default' : 'secondary'}
                    className={
                      day.isSelected
                        ? 'bg-emerald-600 text-white hover:bg-emerald-600'
                        : ''
                    }
                  >
                    {t('schedules.sessionsUnit', { count: day.sessions })}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WEEKLY MATRIX BY CLASS */}
      {activeTab === 'WEEKLY_CLASS' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border bg-card shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Filter className="w-4 h-4 text-emerald-600 shrink-0" />
                <label htmlFor="class-matrix-filter" className="whitespace-nowrap">
                  {t('schedules.classFilterLabel')}
                </label>
              </div>

              <div className="relative min-w-0 max-w-full" style={{ width: '260px' }}>
                <select
                  id="class-matrix-filter"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="appearance-none w-full h-9 rounded-lg border border-input bg-background text-foreground pl-3 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors"
                >
                  {classes.length === 0 && (
                    <option value="">{t('schedules.noClassesOption')}</option>
                  )}
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} {cls.major ? `— ${cls.major}` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {context?.canManageSchedule && selectedClassId && (
              <Button
                type="button"
                size="sm"
                onClick={() => handleOpenCreate(1)}
                className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Plus className="w-4 h-4" />
                {t('schedules.addSessionToClassBtn')}
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {weeklyClassMatrix.map((col) => (
              <div
                key={col.dayOfWeek}
                className="rounded-2xl border bg-card text-card-foreground shadow-xs flex flex-col overflow-hidden min-w-0"
              >
                <div className="py-3 px-4 border-b bg-muted/30 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-semibold">{col.dayName}</h3>
                    <Badge variant="secondary" className="text-xs">
                      {t('schedules.sessionsUnit', { count: col.items.length })}
                    </Badge>
                  </div>
                  {context?.canManageSchedule && selectedClassId && (
                    <button
                      type="button"
                      onClick={() => handleOpenCreate(col.dayOfWeek)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                      title={t('schedules.addScheduleOnDayTitle', {
                        day: col.dayName,
                      })}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="p-3.5 space-y-2.5 flex-1">
                  {col.items.length === 0 ? (
                    <div className="py-8 text-center text-xs text-muted-foreground border border-dashed rounded-xl">
                      {t('schedules.emptyMatrixSlot')}
                    </div>
                  ) : (
                    col.items.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border bg-background hover:border-emerald-500/40 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <Clock className="w-3.5 h-3.5" />
                            {item.startTime} - {item.endTime}
                          </span>

                          {context?.canManageSchedule && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(item)}
                                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                                title={t('schedules.editShort')}
                                aria-label={t('schedules.editShort')}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestDelete(item)}
                                disabled={deletingId === item.id}
                                className="p-1 rounded text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-50"
                                title={t('schedules.deleteShort')}
                                aria-label={t('schedules.deleteShort')}
                              >
                                {deletingId === item.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="font-semibold text-sm text-foreground leading-snug">
                          {item.subjectName}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                          <span className="truncate max-w-45">{item.teacherName}</span>
                          {item.room && (
                            <span className="inline-flex items-center gap-1 bg-muted px-2 py-0.5 rounded-md">
                              <MapPin className="w-3 h-3" />
                              {item.room}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: TEACHER TEACHING LOAD */}
      {activeTab === 'TEACHER_LOAD' && (
        <div className="rounded-2xl border bg-card text-card-foreground shadow-xs overflow-hidden min-w-0">
          <div className="p-5 border-b flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-semibold">
                {t('schedules.teacherLoadTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                {t('schedules.teacherLoadSubtitle')}
              </p>
            </div>
            <Badge variant="outline" className="text-xs">
              {t('schedules.activeTeachersBadge', {
                count: teacherLoadList.length,
              })}
            </Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground uppercase bg-muted/40 border-b">
                <tr>
                  <th className="px-3.5 py-3.5 font-medium w-12 text-center whitespace-nowrap">
                    {t('schedules.colNo')}
                  </th>
                  <th className="px-4 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleTeacherSort('fullName')}
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase"
                    >
                      <span>{t('schedules.colTeacherName')}</span>
                      <SortIndicator
                        active={teacherSortField === 'fullName'}
                        direction={teacherSortDir}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleTeacherSort('subjects')}
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase"
                    >
                      <span>{t('schedules.colTeacherSubjects')}</span>
                      <SortIndicator
                        active={teacherSortField === 'subjects'}
                        direction={teacherSortDir}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-3.5 font-medium">
                    {t('schedules.colAssignedClasses')}
                  </th>
                  <th className="px-4 py-3.5 font-medium text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleTeacherSort('sessionCount')}
                      className="inline-flex items-center justify-end gap-1 hover:text-foreground transition-colors uppercase ml-auto"
                    >
                      <span>{t('schedules.colTotalSessions')}</span>
                      <SortIndicator
                        active={teacherSortField === 'sessionCount'}
                        direction={teacherSortDir}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-3.5 font-medium text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleTeacherSort('totalMinutes')}
                      className="inline-flex items-center justify-end gap-1 hover:text-foreground transition-colors uppercase ml-auto"
                    >
                      <span>{t('schedules.colWeeklyHours')}</span>
                      <SortIndicator
                        active={teacherSortField === 'totalMinutes'}
                        direction={teacherSortDir}
                      />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginatedTeacherLoadList.map(
                  (
                    { teacher, sessionCount, totalHoursFormatted, uniqueClasses },
                    idx
                  ) => (
                    <tr
                      key={teacher.id}
                      className="border-b last:border-0 hover:bg-muted/30"
                    >
                      <td className="px-3.5 py-3.5 text-center text-xs font-medium text-muted-foreground whitespace-nowrap">
                        {teacherRowOffset + idx + 1}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-foreground">
                        {teacher.fullName}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {teacher.subjects || '-'}
                      </td>
                      <td className="px-4 py-3.5">
                        {uniqueClasses.length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            {t('schedules.notScheduledYet')}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {uniqueClasses.map((clsName) => (
                              <Badge key={clsName} variant="outline" className="text-xs">
                                {clsName}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <Badge
                          variant={sessionCount > 0 ? 'default' : 'secondary'}
                          className={
                            sessionCount > 0
                              ? 'bg-emerald-600 text-white hover:bg-emerald-600'
                              : ''
                          }
                        >
                          {t('schedules.sessionsUnit', { count: sessionCount })}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right text-muted-foreground whitespace-nowrap font-medium">
                        {t('schedules.hoursUnit', {
                          hours: totalHoursFormatted,
                        })}
                      </td>
                    </tr>
                  )
                )}
                {teacherLoadList.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-muted-foreground"
                    >
                      {t('schedules.emptyTeacherLoad')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePaginationBar
            totalItems={teacherLoadList.length}
            pageSize={teacherPageSize}
            onPageSizeChange={setTeacherPageSize}
            currentPage={teacherPage}
            totalPages={teacherTotalPages}
            onPageChange={setTeacherPage}
          />
        </div>
      )}

      {/* Create / Edit Modal */}
      {context && (
        <ScheduleFormModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSaved={reload}
          schoolId={context.schoolId}
          academicYearId={context.academicYearId}
          workDaysMode={context.workDaysMode}
          classes={classes}
          subjects={subjects}
          teachers={teachers}
          existingEntries={entries}
          editingEntry={editingEntry}
          defaultClassId={selectedClassId}
          defaultDayOfWeek={modalDefaultDay}
          isId={isId}
        />
      )}

      {/* Auto-Generate Schedule Modal */}
      {context && (
        <AutoScheduleModal
          isOpen={isAutoGenOpen}
          onClose={() => setIsAutoGenOpen(false)}
          context={context}
          hasClassesAndSubjects={classes.length > 0 && subjects.length > 0}
          onGenerate={runAutoGenerate}
        />
      )}

      {/* Modern Delete Confirmation Modal */}
      {deletingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-schedule-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!deletingId) setDeletingEntry(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="delete-schedule-modal-title"
                  className="text-base font-bold text-foreground"
                >
                  {isId ? 'Konfirmasi Hapus Jadwal' : 'Confirm Delete Schedule'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {t('schedules.confirmDeleteSession', {
                    subject: deletingEntry.subjectName,
                    className: deletingEntry.className,
                    day: getLocalizedDay(deletingEntry.dayOfWeek),
                    start: deletingEntry.startTime,
                    end: deletingEntry.endTime,
                  })}
                </p>

                <div className="mt-3 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 text-xs space-y-1">
                  <div className="font-semibold text-foreground truncate">
                    {deletingEntry.subjectName}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground">
                    <span>{deletingEntry.className}</span>
                    <span>•</span>
                    <span>
                      {getLocalizedDay(deletingEntry.dayOfWeek)},{' '}
                      {deletingEntry.startTime} - {deletingEntry.endTime}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={Boolean(deletingId)}
                onClick={() => setDeletingEntry(null)}
              >
                {isId ? 'Batal' : 'Cancel'}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={deletingId === deletingEntry.id}
                className="gap-1.5 bg-rose-600 text-white hover:bg-rose-700"
                onClick={() => void handleExecuteDelete()}
              >
                {deletingId === deletingEntry.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isId ? 'Menghapus...' : 'Deleting...'}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isId ? 'Ya, Hapus' : 'Yes, Delete'}</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}