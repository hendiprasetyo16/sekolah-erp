// src/modules/teacher-attendance/components/TeacherMapTab.tsx
/**
 * ============================================================================
 * MENU 3: PETA PRESENSI GPS & SELFIE (TeacherMapTab)
 * ============================================================================
 * Menampilkan:
 * 1. Header fase aktif (Check-In / Check-Out / Selesai / Sedang Izin) & tombol GPS.
 * 2. Banner status & tombol eksekusi presensi terpadu dengan transisi halus
 *    (GPS locking, di luar/dalam radius, hari libur, sedang izin, atau selesai).
 * 3. Kanvas Peta Leaflet (titik sekolah, lingkaran radius, titik posisi guru),
 *    3 metrik utama (Jarak, Radius, Jam & Batas Waktu), serta Quote Harian.
 * ============================================================================
 */
import {
    useState,
    useEffect,
    useCallback,
    useMemo,
    memo,
    type RefObject,
} from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
    Menu,
    LocateFixed,
    AlertTriangle,
    MapPin,
    Clock,
    Sparkles,
    RefreshCw,
    CheckCircle2,
    FileCheck2,
    Lock,
    XCircle,
    Fingerprint,
    Loader2,
    Navigation,
} from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { DEFAULT_RADIUS_METERS } from '../constants/teacherAttendance.constants';
import {
    MAX_GPS_ACCURACY_METERS_V23,
    MIN_GPS_ACCURACY_METERS_V23,
} from '@/modules/attendance/services/gps.utils';
import type {
    AttendanceRecord,
    CheckOutTimingStatus,
    DailyQuoteItem,
    SchoolGeoAndSchedule,
    TeacherProfile,
} from '../types/teacherAttendance.types';

/* ============================================================================
 * SUB-KOMPONEN INTERNAL: PENUNJUK JAM:MENIT REAL-TIME PADA KARTU METRIK PETA
 * ============================================================================ */
const LiveMinuteBadge = memo(function LiveMinuteBadge({
    schoolTimezone,
}: {
    schoolTimezone: string;
}) {
    const getFormattedMinute = useCallback(() => {
        try {
            return new Intl.DateTimeFormat('en-GB', {
                timeZone: schoolTimezone,
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
            }).format(new Date());
        } catch {
            const now = new Date();
            return `${String(now.getHours()).padStart(2, '0')}:${String(
                now.getMinutes()
            ).padStart(2, '0')}`;
        }
    }, [schoolTimezone]);

    const [timeText, setTimeText] = useState(getFormattedMinute);

    const syncNow = useCallback(() => {
        setTimeText(getFormattedMinute());
    }, [getFormattedMinute]);

    useEffect(() => {
        syncNow();
        const timer = window.setInterval(syncNow, 1000);

        const handleVisibilityOrFocus = () => {
            if (document.visibilityState === 'visible') {
                syncNow();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        window.addEventListener('focus', handleVisibilityOrFocus);

        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
            window.removeEventListener('focus', handleVisibilityOrFocus);
        };
    }, [syncNow]);

    return (
        <div className="text-sm font-extrabold text-slate-900 font-mono">
            {timeText}
        </div>
    );
});

export interface MapSecurityState {
    isSuspectedMock?: boolean;
    flags?: string[];
}

interface TeacherMapTabProps {
    teacher: TeacherProfile | null;
    schoolGeo: SchoolGeoAndSchedule | null;
    schoolTimezone: string;
    todayRecord: AttendanceRecord | null;
    attendancePhase: 'CHECK_IN' | 'CHECK_OUT' | 'COMPLETED' | 'ON_LEAVE';
    formattedDateWithPasaran: string;
    onToggleSidebar: () => void;
    userCoords: { lat: number; lng: number; accuracy: number } | null;
    gpsError: string | null;
    isLocating: boolean;
    distanceMeters: number | null;
    isWithinRadius: boolean;
    onRefreshGps: () => void;
    mapContainerRef: RefObject<HTMLDivElement | null>;
    isCheckOutPhase: boolean;
    isSelfieRequiredForCurrentPhase: boolean;
    effectiveWorkEndTime: string;
    effectiveDeadlineStr: string;
    currentLateMinutes: number;
    activeQuotes: DailyQuoteItem[];
    activeQuoteItem: DailyQuoteItem;
    onNextQuote: () => void;
    isAdminOrSuperAdmin: boolean;
    onNavigateManageQuotes: () => void;
    isHolidayLocked: boolean;
    holidayReason: string;
    isSubmittingAttendance: boolean;
    todayCheckOutTimingInfo: {
        status: CheckOutTimingStatus;
        isEarly: boolean;
        isOvertime: boolean;
        diffMinutes: number;
    };
    onFingerprintAction: () => void;
    formatShortTime: (iso?: string | null) => string;
    formatDistanceLabel: (meters: number | null) => string;
    formatStatusLabel: (status?: string | null) => string;
    securityState?: MapSecurityState | null;
}

export const TeacherMapTab = memo(function TeacherMapTab({
    teacher,
    schoolGeo,
    schoolTimezone,
    todayRecord,
    attendancePhase,
    formattedDateWithPasaran,
    onToggleSidebar,
    userCoords,
    gpsError,
    isLocating,
    distanceMeters,
    isWithinRadius,
    onRefreshGps,
    mapContainerRef,
    isCheckOutPhase,
    isSelfieRequiredForCurrentPhase,
    effectiveWorkEndTime,
    effectiveDeadlineStr,
    currentLateMinutes,
    activeQuotes,
    activeQuoteItem,
    onNextQuote,
    isAdminOrSuperAdmin,
    onNavigateManageQuotes,
    isHolidayLocked,
    holidayReason,
    isSubmittingAttendance,
    todayCheckOutTimingInfo,
    onFingerprintAction,
    formatShortTime,
    formatDistanceLabel,
    formatStatusLabel,
    securityState,
}: TeacherMapTabProps) {
    const { t } = useTranslation();
    const prefersReducedMotion = useReducedMotion();

    const isAccuracyOutOfSafeRange = useMemo(() => {
        if (!userCoords) return false;
        return (
            userCoords.accuracy > MAX_GPS_ACCURACY_METERS_V23 ||
            userCoords.accuracy <= MIN_GPS_ACCURACY_METERS_V23
        );
    }, [userCoords]);

    const securityFlagsLabel = useMemo(() => {
        if (!securityState?.flags?.length) return '';
        return securityState.flags.join(', ');
    }, [securityState?.flags]);

    const bannerStateKey = useMemo(() => {
        if (!teacher) return 'unlinked';
        if (attendancePhase === 'COMPLETED') return 'completed';
        if (attendancePhase === 'ON_LEAVE') return 'on-leave';
        if (isHolidayLocked) return 'holiday';
        if (isLocating || distanceMeters === null) return 'locating';
        if (!isWithinRadius) return 'outside-radius';
        return isCheckOutPhase ? 'ready-checkout' : 'ready-checkin';
    }, [
        teacher,
        attendancePhase,
        isHolidayLocked,
        isLocating,
        distanceMeters,
        isWithinRadius,
        isCheckOutPhase,
    ]);

    const bannerMotionProps = prefersReducedMotion
        ? {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 },
            transition: { duration: 0.12 },
        }
        : {
            initial: { opacity: 0, y: -6, scale: 0.99 },
            animate: { opacity: 1, y: 0, scale: 1 },
            exit: { opacity: 0, y: 6, scale: 0.99 },
            transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
        };

    const quoteKey = activeQuoteItem.author
        ? `${activeQuoteItem.quote}::${activeQuoteItem.author}`
        : activeQuoteItem.quote;

    return (
        <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.22 }}
            className="space-y-3"
        >
            {/* ==================================================================
          BAGIAN 1: HEADER PETA & TOMBOL REFRESH LOKASI GPS
      ================================================================== */}
            <div className="rounded-2xl bg-linear-to-r from-[#1D3554] to-[#525B44] p-4 text-white flex items-center justify-between shadow-lg">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={onToggleSidebar}
                        className="p-2 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 transition shrink-0 cursor-pointer"
                        title={t('teacherAttendance.titleToggleSidebar')}
                        aria-label={t('teacherAttendance.titleToggleSidebar')}
                    >
                        <Menu size={17} />
                    </button>
                    <div>
                        <h2 className="font-bold text-base leading-tight">
                            {attendancePhase === 'CHECK_OUT'
                                ? t('teacherAttendance.mapHeaderCheckOut')
                                : attendancePhase === 'COMPLETED'
                                    ? t('teacherAttendance.mapHeaderCompleted')
                                    : attendancePhase === 'ON_LEAVE'
                                        ? t('teacherAttendance.mapHeaderOnLeave', {
                                            status: formatStatusLabel(todayRecord?.status),
                                        })
                                        : t('teacherAttendance.mapHeaderCheckIn')}
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide uppercase transition-colors ${attendancePhase === 'CHECK_OUT'
                                        ? 'bg-red-500/85 text-white'
                                        : 'bg-emerald-500/85 text-white'
                                    }`}
                            >
                                {attendancePhase === 'CHECK_OUT'
                                    ? t('teacherAttendance.cardCheckOutSub')
                                    : attendancePhase === 'COMPLETED'
                                        ? t('teacherAttendance.badgeCompleted')
                                        : attendancePhase === 'ON_LEAVE'
                                            ? t('teacherAttendance.badgeLeaveOrSick')
                                            : t('teacherAttendance.cardCheckInSub')}
                            </span>
                            <span className="text-[11px] text-white/90 font-medium">
                                - {formattedDateWithPasaran}
                            </span>
                        </div>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onRefreshGps}
                    disabled={isLocating || isSubmittingAttendance}
                    className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 transition shrink-0 cursor-pointer disabled:cursor-wait disabled:opacity-60"
                    title={t('teacherAttendance.titleRefreshGps')}
                    aria-label={t('teacherAttendance.titleRefreshGps')}
                >
                    <LocateFixed size={19} className={isLocating ? 'animate-spin' : ''} />
                </button>
            </div>

            {/* ==================================================================
          PERINGATAN KEAMANAN PERANGKAT / INDIKASI LOKASI
      ================================================================== */}
            <AnimatePresence>
                {securityState?.isSuspectedMock && (
                    <motion.div
                        role="alert"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] flex items-center gap-2"
                    >
                        <AlertTriangle size={15} className="shrink-0 text-amber-500" />
                        <span>
                            Terdeteksi indikasi manipulasi lokasi/perangkat
                            {securityFlagsLabel ? ` (${securityFlagsLabel})` : ''}.
                        </span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ==================================================================
          BAGIAN 2: BANNER STATUS & TOMBOL EKSEKUSI PRESENSI TERPADU
      ================================================================== */}
            <div aria-live="polite" className="min-h-14">
                <AnimatePresence mode="wait" initial={false}>
                    {bannerStateKey === 'unlinked' && (
                        <motion.div
                            key="unlinked"
                            {...bannerMotionProps}
                            className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-200 text-center font-medium"
                        >
                            {t('teacherAttendance.errTeacherUnlinked')}
                        </motion.div>
                    )}

                    {bannerStateKey === 'completed' && (
                        <motion.div
                            key="completed"
                            {...bannerMotionProps}
                            className="w-full py-3 px-4 rounded-2xl bg-emerald-600/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 text-center shadow-xs"
                        >
                            <CheckCircle2 size={17} className="shrink-0" />
                            <span>
                                {t('teacherAttendance.completedSummaryBanner', {
                                    checkIn: formatShortTime(todayRecord?.checkInTime),
                                    checkOut: formatShortTime(todayRecord?.checkOutTime),
                                    note: todayCheckOutTimingInfo.isEarly
                                        ? t('teacherAttendance.completedEarlySuffix')
                                        : todayCheckOutTimingInfo.isOvertime
                                            ? t('teacherAttendance.completedOvertimeSuffix')
                                            : '',
                                })}
                            </span>
                        </motion.div>
                    )}

                    {bannerStateKey === 'on-leave' && (
                        <motion.div
                            key="on-leave"
                            {...bannerMotionProps}
                            className="w-full py-3 px-4 rounded-2xl bg-blue-600/15 border border-blue-500/40 text-blue-700 dark:text-blue-300 font-semibold text-xs flex items-center justify-center gap-2 shadow-xs"
                        >
                            <FileCheck2 size={17} className="shrink-0" />
                            <span>
                                {t('teacherAttendance.onLeaveBanner', {
                                    status: formatStatusLabel(todayRecord?.status),
                                })}
                            </span>
                        </motion.div>
                    )}

                    {bannerStateKey === 'holiday' && (
                        <motion.div
                            key="holiday"
                            {...bannerMotionProps}
                            className="w-full py-3 px-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 font-semibold text-xs flex items-center justify-center gap-2 text-center shadow-xs"
                        >
                            <Lock size={15} className="shrink-0" />
                            <span>
                                {t('teacherAttendance.toastHolidayError', {
                                    reason: holidayReason,
                                })}
                            </span>
                        </motion.div>
                    )}

                    {bannerStateKey === 'locating' && (
                        <motion.button
                            key="locating"
                            {...bannerMotionProps}
                            type="button"
                            disabled
                            className="w-full py-3 px-4 rounded-2xl bg-blue-600/15 border border-blue-500/35 text-blue-700 dark:text-blue-200 font-semibold text-xs flex flex-col items-center justify-center gap-0.5 cursor-wait shadow-xs"
                        >
                            <div className="flex items-center gap-1.5">
                                <Loader2 size={16} className="animate-spin shrink-0" />
                                <span>{t('teacherAttendance.gpsLocking')}</span>
                            </div>
                            <span className="text-[10px] font-normal opacity-80">
                                {t('teacherAttendance.gpsEnsureActive')}
                            </span>
                        </motion.button>
                    )}

                    {bannerStateKey === 'outside-radius' && (
                        <motion.button
                            key="outside-radius"
                            {...bannerMotionProps}
                            type="button"
                            onClick={onRefreshGps}
                            disabled={isLocating || isSubmittingAttendance}
                            className="w-full py-3 px-4 rounded-2xl bg-[#F06464] hover:bg-[#e25555] active:scale-[0.99] text-white font-bold text-xs shadow-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer disabled:opacity-60"
                        >
                            <div className="flex items-center gap-1.5">
                                <XCircle size={16} className="shrink-0" />
                                <span>
                                    {t('teacherAttendance.outsideRadiusBtn', {
                                        distance: formatDistanceLabel(distanceMeters),
                                    })}
                                </span>
                            </div>
                            <span className="text-[10px] font-normal text-red-100">
                                {t('teacherAttendance.outsideRadiusHint')}
                                {userCoords ? ` • ±${Math.round(userCoords.accuracy)}m` : ''}
                            </span>
                        </motion.button>
                    )}

                    {(bannerStateKey === 'ready-checkin' ||
                        bannerStateKey === 'ready-checkout') && (
                            <motion.button
                                key={bannerStateKey}
                                {...bannerMotionProps}
                                type="button"
                                onClick={onFingerprintAction}
                                disabled={isSubmittingAttendance}
                                className={`w-full py-3 px-4 rounded-2xl font-bold text-white shadow-lg flex flex-col items-center justify-center transition-opacity active:scale-[0.99] cursor-pointer disabled:opacity-60 ${isCheckOutPhase
                                        ? 'bg-linear-to-r from-rose-600 to-red-700 hover:opacity-95'
                                        : 'bg-linear-to-r from-emerald-500 to-teal-600 hover:opacity-95'
                                    }`}
                            >
                                <span className="text-sm flex items-center gap-1.5">
                                    <Fingerprint size={17} className="shrink-0" />
                                    <span>
                                        {isSubmittingAttendance
                                            ? t('teacherAttendance.savingAttendance')
                                            : isCheckOutPhase
                                                ? t('teacherAttendance.mapHeaderCheckOut')
                                                : t('teacherAttendance.mapHeaderCheckIn')}
                                    </span>
                                    {attendancePhase === 'CHECK_IN' && currentLateMinutes > 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                                            {t('teacherAttendance.lateBadgeShort', {
                                                minutes: currentLateMinutes,
                                            })}
                                        </span>
                                    )}
                                </span>
                                <span className="text-[11px] font-medium text-white/90 mt-0.5">
                                    {isCheckOutPhase
                                        ? isSelfieRequiredForCurrentPhase
                                            ? t('teacherAttendance.hintCheckOutGpsSelfie')
                                            : t('teacherAttendance.hintCheckOutGpsOnly')
                                        : isSelfieRequiredForCurrentPhase
                                            ? t('teacherAttendance.hintCheckInGpsSelfie')
                                            : t('teacherAttendance.hintCheckInGpsOnly')}
                                    {userCoords ? ` • ±${Math.round(userCoords.accuracy)}m` : ''}
                                </span>
                            </motion.button>
                        )}
                </AnimatePresence>
            </div>

            {/* ==================================================================
          BAGIAN 3: KANVAS PETA LEAFLET, METRIK JARAK & QUOTE HARIAN
      ================================================================== */}
            <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-white/15 shadow-xl bg-slate-900">
                <div ref={mapContainerRef} className="w-full h-56 sm:h-72 z-10" />

                {/* Lencana Status Sinyal GPS Mengambang pada Pojok Kanan Atas Peta */}
                {userCoords && !gpsError && (
                    <div
                        className={`pointer-events-none absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-md border text-[10px] font-semibold shadow-sm ${isAccuracyOutOfSafeRange
                                ? 'bg-amber-950/85 text-amber-200 border-amber-400/40'
                                : 'bg-slate-950/75 text-white/95 border-white/15'
                            }`}
                    >
                        <Navigation
                            size={11}
                            className={
                                isAccuracyOutOfSafeRange
                                    ? 'text-amber-300'
                                    : isWithinRadius
                                        ? 'text-emerald-400'
                                        : 'text-rose-400'
                            }
                        />
                        <span>±{Math.round(userCoords.accuracy)}m</span>
                        {isAccuracyOutOfSafeRange && (
                            <AlertTriangle size={11} className="text-amber-300 shrink-0" />
                        )}
                    </div>
                )}

                {/* Banner Peringatan jika GPS Gagal / Terblokir */}
                <AnimatePresence>
                    {gpsError && (
                        <motion.div
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.18 }}
                            className="absolute inset-x-3 top-3 z-20 p-3 rounded-xl bg-red-950/90 border border-red-500/50 text-xs text-red-200 flex items-center justify-between gap-2 backdrop-blur-xs"
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                <AlertTriangle size={16} className="shrink-0 text-red-400" />
                                <span>{gpsError}</span>
                            </div>
                            <button
                                type="button"
                                onClick={onRefreshGps}
                                disabled={isLocating || isSubmittingAttendance}
                                className="px-2.5 py-1 rounded-lg bg-red-500/30 hover:bg-red-500/50 text-white text-[11px] font-semibold shrink-0 transition cursor-pointer disabled:opacity-60"
                            >
                                {t('teacherAttendance.btnRetake')}
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="p-3.5 sm:p-4 bg-white/95 text-slate-800 backdrop-blur-md">
                    {/* 3 Kolom Metrik: Jarak Saat Ini, Radius Sekolah, Jam & Tenggat */}
                    <div className="grid grid-cols-3 gap-2 text-center pb-3 border-b border-slate-200">
                        <div>
                            <div className="w-8 h-8 mx-auto mb-1 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                <MapPin size={16} />
                            </div>
                            <div className="text-sm font-extrabold text-slate-900">
                                {formatDistanceLabel(distanceMeters)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                                {t('teacherAttendance.metricDistance')}
                            </div>
                        </div>

                        <div>
                            <div className="w-8 h-8 mx-auto mb-1 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                                <LocateFixed size={16} />
                            </div>
                            <div className="text-sm font-extrabold text-slate-900">
                                {schoolGeo?.radius ?? DEFAULT_RADIUS_METERS} m
                            </div>
                            <div className="text-[11px] text-slate-500">
                                {t('teacherAttendance.metricSchoolRadius')}
                            </div>
                        </div>

                        <div>
                            <div className="w-8 h-8 mx-auto mb-1 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                <Clock size={16} />
                            </div>
                            <LiveMinuteBadge schoolTimezone={schoolTimezone} />
                            <div className="text-[11px] text-slate-500">
                                {isCheckOutPhase
                                    ? t('teacherAttendance.metricCheckOutAt', {
                                        time: effectiveWorkEndTime,
                                    })
                                    : t('teacherAttendance.metricDeadlineAt', {
                                        time: effectiveDeadlineStr,
                                    })}
                            </div>
                        </div>
                    </div>

                    {/* Kartu Kutipan Motivasi Harian */}
                    <div className="mt-3 rounded-2xl bg-linear-to-r from-[#1D4E7A] to-[#2B8A78] p-3 text-center text-white relative">
                        <div className="flex items-center justify-center gap-2 mb-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold">
                                <Sparkles size={11} />{' '}
                                {t('teacherAttendance.quoteOfTheDayBadge')}
                            </span>
                            {activeQuotes.length > 1 && (
                                <button
                                    type="button"
                                    onClick={onNextQuote}
                                    className="p-2 rounded-full bg-white/15 hover:bg-white/25 active:rotate-90 transition-all cursor-pointer"
                                    title={t('teacherAttendance.titleNextQuote')}
                                    aria-label={t('teacherAttendance.titleNextQuote')}
                                >
                                    <RefreshCw size={11} />
                                </button>
                            )}
                            {isAdminOrSuperAdmin && (
                                <button
                                    type="button"
                                    onClick={onNavigateManageQuotes}
                                    className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold hover:bg-amber-300 transition cursor-pointer"
                                    title={t('teacherAttendance.titleManageQuotes')}
                                >
                                    {t('teacherAttendance.btnManageQuotes')}
                                </button>
                            )}
                        </div>
                        <AnimatePresence mode="wait" initial={false}>
                            <motion.div
                                key={quoteKey}
                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                                transition={{ duration: 0.18 }}
                            >
                                <p className="text-xs italic leading-relaxed text-white/95">
                                    “{activeQuoteItem.quote}”
                                </p>
                                {activeQuoteItem.author && (
                                    <p className="text-[10px] text-amber-200 font-semibold mt-1">
                                        — {activeQuoteItem.author}
                                    </p>
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>
            </div>
        </motion.div>
    );
});