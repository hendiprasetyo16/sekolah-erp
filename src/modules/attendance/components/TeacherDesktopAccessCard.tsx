// src/modules/attendance/components/TeacherDesktopAccessCard.tsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Monitor,
    Smartphone,
    Search,
    Users,
    RefreshCw,
    Loader2,
    CheckCircle2,
    AlertTriangle,
    ChevronDown,
    ChevronUp,
    ChevronLeft,
    ChevronRight,
    Briefcase,
    BadgeCheck,
    ShieldCheck,
    ShieldAlert,
    Lock,
    Trash2,
    Star,
    Ban,
    Check,
    Save,
    X,
    Info,
} from 'lucide-react';
import { supabase } from '@/services/supabase.client';
import { useTranslation } from '@/hooks/useTranslation';
import {
    securityAuditService,
    type DeviceLockMode,
    type SchoolDevicePolicy,
    type TeacherRegisteredDeviceItem,
    type ManageDeviceAction,
} from '@/services/securityAudit.service';
import { parseUserAgentSummary } from '@/utils/deviceFingerprint';

// ============================================================================
// PARAMETER KONFIGURASI TAMPILAN, BADGE & PAGINATION
// ============================================================================
const DEFAULT_LIST_EXPANDED = true;
const DEFAULT_TEACHER_PAGE_SIZE = 10;
const TEACHER_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

// Tampilkan badge status keaktifan (misal: Aktif / Non-Aktif) selain status kepegawaian
const SHOW_ACTIVE_STATUS_BADGE = true;

// Kata kunci jabatan/tugas tambahan yang diberi warna sorotan khusus
const HIGHLIGHT_DUTY_KEYWORDS = [
    'kepala sekolah',
    'wakil kepala',
    'wakasek',
    'bendahara',
    'operator',
    'kepala lab',
    'kepala perpustakaan',
] as const;

const GENERIC_DEVICE_LABELS = new Set([
    'k',
    'unknown',
    'perangkat tidak dikenal',
    'android device',
    'mobile device',
    'device',
    'browser',
    'wv',
    'linux',
    'mobile',
]);

// ============================================================================
// TIPE DATA STRICT (TANPA `any`)
// ============================================================================
export interface TeacherDesktopAccessItem {
    id: string;
    fullName: string;
    nip: string | null;
    additionalDuties: string[];
    employmentStatus: string | null;
    activeStatus: string | null;
    allowDesktopAttendance: boolean;
}

export interface TeacherDesktopAccessCardProps {
    schoolId: string;
}

type FilterMode = 'ALL' | 'ALLOWED' | 'BLOCKED' | 'HAS_DEVICE' | 'PENDING_DEVICE';

interface FeedbackState {
    status: 'success' | 'error';
    text: string;
}

interface RawSchoolPolicyRow {
    allowDesktopAttendanceGlobal: boolean | null;
    teacherDeviceLockMode?: DeviceLockMode | null;
    maxTeacherDevices?: number | null;
    allowOneDeviceMultiTeacher?: boolean | null;
    requireAdminApprovalNewDevice?: boolean | null;
}

interface RawUserRoleRow {
    id: string;
    role: string | null;
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error && error.message.trim().length > 0) {
        return error.message;
    }
    if (typeof error === 'object' && error !== null) {
        const record = error as Record<string, unknown>;
        if (typeof record.message === 'string' && record.message.trim().length > 0) {
            return record.message;
        }
    }
    return fallback;
}

function isMissingColumnError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false;
    const record = error as Record<string, unknown>;
    const code = typeof record.code === 'string' ? record.code : '';
    const message =
        typeof record.message === 'string' ? record.message.toLowerCase() : '';

    return (
        code === 'PGRST204' ||
        code === '42703' ||
        message.includes('schema cache') ||
        (message.includes('column') && message.includes('does not exist'))
    );
}

function parseDutyValues(raw: unknown): string[] {
    if (!raw) return [];
    if (Array.isArray(raw)) {
        return raw
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter((item) => item.length > 0 && item !== '-');
    }
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === '-') return [];
        return trimmed
            .split(/[,;|]+/)
            .map((part) => part.trim())
            .filter((part) => part.length > 0 && part !== '-');
    }
    return [];
}

function extractAdditionalDuties(
    row: Record<string, unknown>,
    linkedUserRole?: string | null
): string[] {
    const candidateKeys = [
        'additionalDuty',
        'additionalDuties',
        'tugasTambahan',
        'tugas_tambahan',
        'position',
        'jabatan',
        'ptkType',
        'jenisPtk',
        'jenis_ptk',
    ];

    const collected: string[] = [];

    if (linkedUserRole === 'KEPALA_SEKOLAH') {
        collected.push('Kepala Sekolah');
    }

    for (const key of candidateKeys) {
        const parsed = parseDutyValues(row[key]);
        for (const duty of parsed) {
            const alreadyExists = collected.some(
                (existing) => existing.toLowerCase() === duty.toLowerCase()
            );
            if (!alreadyExists) {
                collected.push(duty);
            }
        }
    }

    return collected;
}

function extractTeacherStatuses(row: Record<string, unknown>): {
    employmentStatus: string | null;
    activeStatus: string | null;
} {
    const employmentKeys = [
        'employmentStatus',
        'statusKepegawaian',
        'status_kepegawaian',
        'ptkStatus',
        'teacherStatus',
    ];

    let employmentStatus: string | null = null;
    for (const key of employmentKeys) {
        const val = row[key];
        if (typeof val === 'string' && val.trim().length > 0 && val.trim() !== '-') {
            employmentStatus = val.trim();
            break;
        }
    }

    let activeStatus: string | null = null;
    const rawStatus = row.status ?? row.activeStatus ?? row.statusAktif;
    if (typeof rawStatus === 'string' && rawStatus.trim().length > 0) {
        const upper = rawStatus.trim().toUpperCase();
        if (upper === 'ACTIVE' || upper === 'AKTIF') {
            activeStatus = 'Aktif';
        } else if (
            upper === 'INACTIVE' ||
            upper === 'NONAKTIF' ||
            upper === 'NON_AKTIF' ||
            upper === 'NON-AKTIF'
        ) {
            activeStatus = 'Non-Aktif';
        } else {
            activeStatus = rawStatus.trim();
        }
    } else if (typeof row.isActive === 'boolean') {
        activeStatus = row.isActive ? 'Aktif' : 'Non-Aktif';
    } else if (typeof row.is_active === 'boolean') {
        activeStatus = row.is_active ? 'Aktif' : 'Non-Aktif';
    }

    return { employmentStatus, activeStatus };
}

function isHighlightedDuty(duty: string): boolean {
    const lower = duty.toLowerCase();
    return HIGHLIGHT_DUTY_KEYWORDS.some((keyword) => lower.includes(keyword));
}

function formatShortDateTime(iso: string | null): string {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function isGenericDeviceLabel(label?: string | null): boolean {
    if (!label || typeof label !== 'string') return true;
    const cleaned = label
        .replace(/\s*\(menunggu\)\s*$/i, '')
        .trim()
        .toLowerCase();
    if (!cleaned) return true;
    if (GENERIC_DEVICE_LABELS.has(cleaned)) return true;
    if (/^(k|unknown)\s*•/i.test(cleaned)) return true;
    return false;
}

function resolveDeviceDisplayName(
    device: Pick<TeacherRegisteredDeviceItem, 'deviceName' | 'lastUserAgent'>
): string {
    const storedName = (device.deviceName ?? '').trim();
    const parsedSummary = device.lastUserAgent
        ? parseUserAgentSummary(device.lastUserAgent)
        : null;
    const parsedName = parsedSummary?.deviceName.trim() ?? '';
    const parsedBrowser = parsedSummary?.browser.trim() ?? '';

    const isStoredGeneric = isGenericDeviceLabel(storedName);
    const isParsedGeneric = isGenericDeviceLabel(parsedName);

    let resolvedModel = !isStoredGeneric
        ? storedName
        : !isParsedGeneric
            ? parsedName
            : '';

    if (!resolvedModel && device.lastUserAgent) {
        if (/android/i.test(device.lastUserAgent)) resolvedModel = 'Android';
        else if (/iphone/i.test(device.lastUserAgent)) resolvedModel = 'iPhone';
        else if (/ipad/i.test(device.lastUserAgent)) resolvedModel = 'iPad';
        else if (/cros/i.test(device.lastUserAgent)) resolvedModel = 'ChromeOS';
        else if (/windows/i.test(device.lastUserAgent)) resolvedModel = 'Windows PC';
        else if (/macintosh|mac os x/i.test(device.lastUserAgent)) resolvedModel = 'Mac';
        else if (/linux/i.test(device.lastUserAgent)) resolvedModel = 'Linux';
    }

    if (!resolvedModel) {
        return 'Perangkat Mobile';
    }

    if (
        parsedBrowser &&
        parsedBrowser !== 'Browser' &&
        !resolvedModel.toLowerCase().includes(parsedBrowser.toLowerCase())
    ) {
        return `${resolvedModel} • ${parsedBrowser}`;
    }

    return resolvedModel;
}

function hasRegisteredPhone(devices: TeacherRegisteredDeviceItem[]): boolean {
    return devices.some(
        (d) => d.status === 'ACTIVE' || d.status === 'PENDING'
    );
}

/**
 * Kartu Pengaturan Perangkat Presensi PTK:
 * 1. Kebijakan Pengikatan Perangkat Mobile (Device Binding: OFF / WARN_ONLY / STRICT)
 * 2. Izin Presensi via Komputer / Laptop (Desktop: Global & Individual)
 * 3. Manajemen HP Terdaftar per Guru (Approve, Primary, Revoke, Reset/Delete)
 */
export function TeacherDesktopAccessCard({
    schoolId,
}: TeacherDesktopAccessCardProps) {
    const { t } = useTranslation();
    const isEnglish = t('common.language') === 'Language';

    const [allowDesktopGlobal, setAllowDesktopGlobal] = useState<boolean>(false);
    const [teachersList, setTeachersList] = useState<TeacherDesktopAccessItem[]>(
        []
    );
    const [registeredDevices, setRegisteredDevices] = useState<
        TeacherRegisteredDeviceItem[]
    >([]);

    // Kebijakan Device Binding Sekolah
    const [devicePolicy, setDevicePolicy] = useState<SchoolDevicePolicy>({
        teacherDeviceLockMode: 'WARN_ONLY',
        maxTeacherDevices: 1,
        allowOneDeviceMultiTeacher: false,
        requireAdminApprovalNewDevice: false,
    });
    const [isSavingPolicy, setIsSavingPolicy] = useState<boolean>(false);
    const [isPolicyDirty, setIsPolicyDirty] = useState<boolean>(false);

    // Modal / Panel Manajemen HP per Guru & Konfirmasi Reset Perangkat
    const [selectedTeacherForDevices, setSelectedTeacherForDevices] =
        useState<TeacherDesktopAccessItem | null>(null);
    const [deviceToDelete, setDeviceToDelete] =
        useState<TeacherRegisteredDeviceItem | null>(null);
    const [managingDeviceId, setManagingDeviceId] = useState<string | null>(null);

    const [isLoadingTeachers, setIsLoadingTeachers] = useState<boolean>(false);
    const [isUpdatingGlobal, setIsUpdatingGlobal] = useState<boolean>(false);
    const [updatingTeacherIds, setUpdatingTeacherIds] = useState<
        Record<string, boolean>
    >({});

    const [searchQuery, setSearchQuery] = useState<string>('');
    const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
    const [isListExpanded, setIsListExpanded] = useState<boolean>(
        DEFAULT_LIST_EXPANDED
    );
    const [feedback, setFeedback] = useState<FeedbackState | null>(null);

    // State Pagination
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [pageSize, setPageSize] = useState<number>(DEFAULT_TEACHER_PAGE_SIZE);

    useEffect(() => {
        setSelectedTeacherForDevices(null);
        setDeviceToDelete(null);
        setIsPolicyDirty(false);
    }, [schoolId]);

    useEffect(() => {
        if (!deviceToDelete && !selectedTeacherForDevices) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !managingDeviceId) {
                if (deviceToDelete) {
                    setDeviceToDelete(null);
                } else if (selectedTeacherForDevices) {
                    setSelectedTeacherForDevices(null);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [deviceToDelete, selectedTeacherForDevices, managingDeviceId]);

    const loadTeachersDesktopAccess = useCallback(async () => {
        if (!schoolId) return;
        setIsLoadingTeachers(true);
        setFeedback(null);

        try {
            const [teachersRes, schoolRes, usersRes, devicesData] = await Promise.all([
                supabase
                    .from('teachers')
                    .select('*')
                    .eq('schoolId', schoolId)
                    .order('fullName', { ascending: true }),
                supabase
                    .from('schools')
                    .select(
                        'allowDesktopAttendanceGlobal, teacherDeviceLockMode, maxTeacherDevices, allowOneDeviceMultiTeacher, requireAdminApprovalNewDevice'
                    )
                    .eq('id', schoolId)
                    .maybeSingle(),
                supabase
                    .from('users')
                    .select('id, role')
                    .eq('schoolId', schoolId)
                    .eq('role', 'KEPALA_SEKOLAH'),
                securityAuditService
                    .getTeacherRegisteredDevices({ schoolId })
                    .catch(() => [] as TeacherRegisteredDeviceItem[]),
            ]);

            if (teachersRes.error) throw teachersRes.error;
            if (schoolRes.error && !isMissingColumnError(schoolRes.error)) {
                throw schoolRes.error;
            }

            setRegisteredDevices(devicesData);

            const userRoleMap = new Map<string, string>();
            if (!usersRes.error && Array.isArray(usersRes.data)) {
                for (const u of usersRes.data as RawUserRoleRow[]) {
                    if (u.id && u.role) {
                        userRoleMap.set(String(u.id), String(u.role));
                    }
                }
            }

            const rawTeachers = (teachersRes.data ?? []) as Record<
                string,
                unknown
            >[];

            const mapped: TeacherDesktopAccessItem[] = rawTeachers.map((row) => {
                const rawName =
                    typeof row.fullName === 'string'
                        ? row.fullName
                        : typeof row.name === 'string'
                            ? row.name
                            : '';
                const rawNip = typeof row.nip === 'string' ? row.nip.trim() : '';
                const linkedUserId =
                    typeof row.userId === 'string'
                        ? row.userId
                        : typeof row.user_id === 'string'
                            ? row.user_id
                            : null;
                const linkedRole = linkedUserId
                    ? userRoleMap.get(String(linkedUserId)) ?? null
                    : null;

                const additionalDuties = extractAdditionalDuties(row, linkedRole);
                const { employmentStatus, activeStatus } =
                    extractTeacherStatuses(row);

                return {
                    id: String(row.id ?? ''),
                    fullName:
                        rawName.trim().length > 0
                            ? rawName.trim()
                            : t('attendanceSettings.unnamedTeacher'),
                    nip: rawNip.length > 0 ? rawNip : null,
                    additionalDuties,
                    employmentStatus,
                    activeStatus,
                    allowDesktopAttendance: Boolean(row.allowDesktopAttendance),
                };
            });

            setTeachersList(mapped);
            setCurrentPage(1);

            const schoolRow = schoolRes.data as RawSchoolPolicyRow | null;
            if (schoolRow) {
                setDevicePolicy({
                    teacherDeviceLockMode:
                        schoolRow.teacherDeviceLockMode ?? 'WARN_ONLY',
                    maxTeacherDevices:
                        typeof schoolRow.maxTeacherDevices === 'number' &&
                            schoolRow.maxTeacherDevices >= 1
                            ? schoolRow.maxTeacherDevices
                            : 1,
                    allowOneDeviceMultiTeacher: Boolean(
                        schoolRow.allowOneDeviceMultiTeacher
                    ),
                    requireAdminApprovalNewDevice: Boolean(
                        schoolRow.requireAdminApprovalNewDevice
                    ),
                });
                setIsPolicyDirty(false);
            }

            if (
                mapped.length > 0 &&
                mapped.every((teacher) => teacher.allowDesktopAttendance)
            ) {
                setAllowDesktopGlobal(true);
            } else if (
                mapped.length > 0 &&
                mapped.every((teacher) => !teacher.allowDesktopAttendance)
            ) {
                setAllowDesktopGlobal(false);
            } else if (typeof schoolRow?.allowDesktopAttendanceGlobal === 'boolean') {
                setAllowDesktopGlobal(schoolRow.allowDesktopAttendanceGlobal);
            } else {
                setAllowDesktopGlobal(false);
            }
        } catch (err: unknown) {
            setFeedback({
                status: 'error',
                text: getErrorMessage(err, t('attendanceSettings.errLoadTeachers')),
            });
        } finally {
            setIsLoadingTeachers(false);
        }
    }, [schoolId, t]);

    useEffect(() => {
        void loadTeachersDesktopAccess();
    }, [loadTeachersDesktopAccess]);

    const devicesByTeacherId = useMemo(() => {
        const map = new Map<string, TeacherRegisteredDeviceItem[]>();
        for (const dev of registeredDevices) {
            const list = map.get(dev.teacherId) ?? [];
            list.push(dev);
            map.set(dev.teacherId, list);
        }
        return map;
    }, [registeredDevices]);

    const hasDeviceTeachersCount = useMemo(
        () =>
            teachersList.filter((teacher) =>
                hasRegisteredPhone(devicesByTeacherId.get(teacher.id) ?? [])
            ).length,
        [teachersList, devicesByTeacherId]
    );

    const totalPendingDevicesCount = useMemo(
        () => registeredDevices.filter((d) => d.status === 'PENDING').length,
        [registeredDevices]
    );

    const allowedCount = useMemo(
        () => teachersList.filter((teacher) => teacher.allowDesktopAttendance).length,
        [teachersList]
    );

    const isAllAllowed =
        teachersList.length > 0 && allowedCount === teachersList.length;
    const isMixedState =
        teachersList.length > 0 &&
        allowedCount > 0 &&
        allowedCount < teachersList.length;
    const effectiveGlobalActive =
        isAllAllowed || (teachersList.length === 0 && allowDesktopGlobal);

    const handleSaveDevicePolicy = async () => {
        if (!schoolId || isSavingPolicy) return;
        setIsSavingPolicy(true);
        setFeedback(null);

        try {
            const updated = await securityAuditService.setSchoolDevicePolicy(
                schoolId,
                devicePolicy
            );
            setDevicePolicy(updated);
            setIsPolicyDirty(false);
            setFeedback({
                status: 'success',
                text: isEnglish
                    ? 'Teacher mobile device binding policy has been saved.'
                    : 'Kebijakan pembatasan perangkat presensi guru berhasil disimpan.',
            });
        } catch (err: unknown) {
            setFeedback({
                status: 'error',
                text: getErrorMessage(
                    err,
                    isEnglish
                        ? 'Failed to save device binding policy.'
                        : 'Gagal menyimpan kebijakan pembatasan perangkat.'
                ),
            });
        } finally {
            setIsSavingPolicy(false);
        }
    };

    const handleManageDeviceAction = async (
        device: TeacherRegisteredDeviceItem,
        action: ManageDeviceAction
    ) => {
        if (managingDeviceId) return;

        const resolvedName = resolveDeviceDisplayName(device);
        setManagingDeviceId(device.id);
        setFeedback(null);

        try {
            await securityAuditService.manageTeacherDevice({
                deviceId: device.id,
                action,
                reason:
                    action === 'REVOKE'
                        ? 'Dicabut melalui Pengaturan Presensi'
                        : undefined,
            });

            const refreshed = await securityAuditService.getTeacherRegisteredDevices({
                schoolId,
            });
            setRegisteredDevices(refreshed);

            setFeedback({
                status: 'success',
                text: isEnglish
                    ? `Device "${resolvedName}" updated (${action}).`
                    : `Status perangkat "${resolvedName}" berhasil diperbarui.`,
            });
        } catch (err: unknown) {
            setFeedback({
                status: 'error',
                text: getErrorMessage(
                    err,
                    isEnglish
                        ? 'Failed to update teacher device.'
                        : 'Gagal memperbarui perangkat guru.'
                ),
            });
        } finally {
            setManagingDeviceId(null);
            if (action === 'DELETE') {
                setDeviceToDelete(null);
            }
        }
    };

    const handleToggleGlobal = async () => {
        if (!schoolId || isUpdatingGlobal) return;
        const nextAllow = !effectiveGlobalActive;
        setIsUpdatingGlobal(true);
        setFeedback(null);

        try {
            const { error: rpcError } = await supabase.rpc(
                'set_school_desktop_attendance_global',
                {
                    p_school_id: schoolId,
                    p_allow: nextAllow,
                }
            );

            if (rpcError) {
                const { error: teachersErr } = await supabase
                    .from('teachers')
                    .update({ allowDesktopAttendance: nextAllow })
                    .eq('schoolId', schoolId);

                if (teachersErr) throw teachersErr;

                const { error: schoolErr } = await supabase
                    .from('schools')
                    .update({ allowDesktopAttendanceGlobal: nextAllow })
                    .eq('id', schoolId);

                if (schoolErr && !isMissingColumnError(schoolErr)) {
                    throw schoolErr;
                }
            }

            setAllowDesktopGlobal(nextAllow);
            setTeachersList((prev) =>
                prev.map((teacher) => ({
                    ...teacher,
                    allowDesktopAttendance: nextAllow,
                }))
            );

            setFeedback({
                status: 'success',
                text: nextAllow
                    ? t('attendanceSettings.feedbackGlobalDesktopOn', {
                        count: teachersList.length,
                    })
                    : t('attendanceSettings.feedbackGlobalDesktopOff'),
            });
        } catch (err: unknown) {
            setFeedback({
                status: 'error',
                text: getErrorMessage(
                    err,
                    t('attendanceSettings.errToggleGlobalDesktop')
                ),
            });
        } finally {
            setIsUpdatingGlobal(false);
        }
    };

    const handleToggleSingleTeacher = async (
        teacher: TeacherDesktopAccessItem
    ) => {
        if (!schoolId || updatingTeacherIds[teacher.id]) return;
        const nextAllow = !teacher.allowDesktopAttendance;

        setUpdatingTeacherIds((prev) => ({ ...prev, [teacher.id]: true }));
        setFeedback(null);

        try {
            const { error: rpcError } = await supabase.rpc(
                'set_teacher_desktop_attendance',
                {
                    p_teacher_id: teacher.id,
                    p_allow: nextAllow,
                }
            );

            if (rpcError) {
                const { error: updErr } = await supabase
                    .from('teachers')
                    .update({ allowDesktopAttendance: nextAllow })
                    .eq('id', teacher.id)
                    .eq('schoolId', schoolId);
                if (updErr) throw updErr;
            }

            setTeachersList((prev) => {
                const updated = prev.map((item) =>
                    item.id === teacher.id
                        ? { ...item, allowDesktopAttendance: nextAllow }
                        : item
                );
                const allAllowed =
                    updated.length > 0 &&
                    updated.every((item) => item.allowDesktopAttendance);
                setAllowDesktopGlobal(allAllowed);
                return updated;
            });

            setFeedback({
                status: 'success',
                text: nextAllow
                    ? t('attendanceSettings.feedbackSingleDesktopOn', {
                        name: teacher.fullName,
                    })
                    : t('attendanceSettings.feedbackSingleDesktopOff', {
                        name: teacher.fullName,
                    }),
            });
        } catch (err: unknown) {
            setFeedback({
                status: 'error',
                text: getErrorMessage(
                    err,
                    t('attendanceSettings.errToggleSingleDesktop', {
                        name: teacher.fullName,
                    })
                ),
            });
        } finally {
            setUpdatingTeacherIds((prev) => {
                const nextMap = { ...prev };
                delete nextMap[teacher.id];
                return nextMap;
            });
        }
    };

    const filteredTeachers = useMemo(() => {
        const keyword = searchQuery.trim().toLowerCase();
        return teachersList.filter((teacher) => {
            const teacherDevices = devicesByTeacherId.get(teacher.id) ?? [];

            if (filterMode === 'ALLOWED' && !teacher.allowDesktopAttendance) {
                return false;
            }
            if (filterMode === 'BLOCKED' && teacher.allowDesktopAttendance) {
                return false;
            }
            if (
                filterMode === 'HAS_DEVICE' &&
                !hasRegisteredPhone(teacherDevices)
            ) {
                return false;
            }
            if (
                filterMode === 'PENDING_DEVICE' &&
                !teacherDevices.some((d) => d.status === 'PENDING')
            ) {
                return false;
            }

            if (!keyword) return true;
            const matchName = teacher.fullName.toLowerCase().includes(keyword);
            const matchNip = (teacher.nip ?? '').toLowerCase().includes(keyword);
            const matchDuty = teacher.additionalDuties.some((d) =>
                d.toLowerCase().includes(keyword)
            );
            const matchEmployment = (teacher.employmentStatus ?? '')
                .toLowerCase()
                .includes(keyword);
            const matchActive = (teacher.activeStatus ?? '')
                .toLowerCase()
                .includes(keyword);
            const matchDevice = teacherDevices.some((d) =>
                resolveDeviceDisplayName(d).toLowerCase().includes(keyword)
            );

            return (
                matchName ||
                matchNip ||
                matchDuty ||
                matchEmployment ||
                matchActive ||
                matchDevice
            );
        });
    }, [teachersList, searchQuery, filterMode, devicesByTeacherId]);

    // Kalkulasi Pagination
    const totalPages = Math.max(1, Math.ceil(filteredTeachers.length / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);

    const paginatedTeachers = useMemo(() => {
        const startIdx = (safeCurrentPage - 1) * pageSize;
        return filteredTeachers.slice(startIdx, startIdx + pageSize);
    }, [filteredTeachers, pageSize, safeCurrentPage]);

    const startItemNumber =
        filteredTeachers.length === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
    const endItemNumber = Math.min(
        safeCurrentPage * pageSize,
        filteredTeachers.length
    );

    const activeModalDevices = useMemo(() => {
        if (!selectedTeacherForDevices) return [];
        return devicesByTeacherId.get(selectedTeacherForDevices.id) ?? [];
    }, [selectedTeacherForDevices, devicesByTeacherId]);

    const activeModalActiveDeviceCount = useMemo(
        () => activeModalDevices.filter((d) => d.status === 'ACTIVE').length,
        [activeModalDevices]
    );

    const activeModalPendingDeviceCount = useMemo(
        () => activeModalDevices.filter((d) => d.status === 'PENDING').length,
        [activeModalDevices]
    );

    const isLockEnabled = devicePolicy.teacherDeviceLockMode !== 'OFF';
    const isModalQuotaFull =
        isLockEnabled &&
        activeModalActiveDeviceCount >= devicePolicy.maxTeacherDevices;

    const policyModeDisplayLabel = useMemo(() => {
        if (devicePolicy.teacherDeviceLockMode === 'OFF') {
            return isEnglish ? 'Disabled (OFF)' : 'Nonaktif (OFF)';
        }
        if (devicePolicy.teacherDeviceLockMode === 'STRICT') {
            return isEnglish ? 'Strict Lock (STRICT)' : 'Kunci Ketat (STRICT)';
        }
        return isEnglish ? 'Log & Flag (WARN_ONLY)' : 'Catat & Tandai (WARN_ONLY)';
    }, [devicePolicy.teacherDeviceLockMode, isEnglish]);

    const registrationRuleSummary = useMemo(() => {
        if (!isLockEnabled) {
            return isEnglish
                ? 'Device binding is currently disabled: smartphones are not automatically registered or restricted during GPS attendance.'
                : 'Pengikatan HP sedang nonaktif: perangkat guru tidak otomatis didaftarkan maupun dibatasi saat presensi GPS.';
        }

        const quotaPart = isEnglish
            ? `Quota up to ${devicePolicy.maxTeacherDevices} active phone(s) per teacher.`
            : `Kuota maksimal ${devicePolicy.maxTeacherDevices} HP aktif per guru.`;

        const approvalPart = devicePolicy.requireAdminApprovalNewDevice
            ? isEnglish
                ? 'New phones are registered as Pending and require Admin approval before becoming active.'
                : 'HP baru yang dipakai presensi GPS akan masuk berstatus Menunggu ACC dan butuh persetujuan Admin sebelum aktif.'
            : isEnglish
                ? 'New phones within quota are registered automatically on first GPS clock-in.'
                : 'HP pertama (selama kuota masih tersedia) otomatis terdaftar aktif saat guru melakukan presensi GPS.';

        return `${quotaPart} ${approvalPart}`;
    }, [
        isLockEnabled,
        devicePolicy.maxTeacherDevices,
        devicePolicy.requireAdminApprovalNewDevice,
        isEnglish,
    ]);

    if (!schoolId) return null;

    return (
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-5">
            {/* HEADER KARTU */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                        <ShieldCheck size={18} className="text-blue-600" />
                        {isEnglish
                            ? 'Teacher Attendance Device & Access Settings'
                            : 'Pengaturan Perangkat & Akses Presensi Guru'}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        {isEnglish
                            ? 'Configure mobile device binding (anti-buddy punching) and desktop/laptop attendance permissions.'
                            : 'Atur pembatasan pengikatan HP (anti titip absen) serta izin presensi via komputer/laptop per guru.'}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {totalPendingDevicesCount > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setFilterMode('PENDING_DEVICE');
                                setIsListExpanded(true);
                                setCurrentPage(1);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/40 cursor-pointer"
                        >
                            <ShieldAlert size={13} />
                            {isEnglish
                                ? `${totalPendingDevicesCount} Pending Devices`
                                : `${totalPendingDevicesCount} HP Menunggu Persetujuan`}
                        </button>
                    )}

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25">
                        <Users size={13} />
                        {t('attendanceSettings.desktopAllowedBadge', {
                            allowed: allowedCount,
                            total: teachersList.length,
                        })}
                    </span>

                    <button
                        type="button"
                        onClick={() => void loadTeachersDesktopAccess()}
                        disabled={isLoadingTeachers}
                        className="p-2 rounded-xl border border-border bg-card hover:bg-muted/80 text-foreground shadow-2xs active:scale-95 transition-all cursor-pointer"
                        title={t('attendanceSettings.titleReloadTeachers')}
                    >
                        <RefreshCw
                            size={14}
                            className={isLoadingTeachers ? 'animate-spin' : ''}
                        />
                    </button>

                    <button
                        type="button"
                        onClick={() => setIsListExpanded((prev) => !prev)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border border-border bg-card hover:bg-muted/80 text-foreground shadow-2xs active:scale-95 transition-all cursor-pointer"
                        title={
                            isListExpanded
                                ? t('attendanceSettings.titleCollapseTeachers')
                                : t('attendanceSettings.titleExpandTeachers')
                        }
                    >
                        {isListExpanded ? (
                            <>
                                <ChevronUp size={14} />
                                <span className="hidden sm:inline">
                                    {t('attendanceSettings.btnCollapse')}
                                </span>
                            </>
                        ) : (
                            <>
                                <ChevronDown size={14} />
                                <span className="hidden sm:inline">
                                    {t('attendanceSettings.btnTeacherList')}
                                </span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* BAGIAN 1: KEBIJAKAN PENGIKATAN PERANGKAT MOBILE (DEVICE BINDING) */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5">
                            <Lock size={16} />
                        </div>
                        <div>
                            <h3 className="text-xs font-bold text-foreground">
                                {isEnglish
                                    ? 'Mobile Device Binding Policy (Anti-Buddy Punching)'
                                    : 'Kebijakan Pengikatan Perangkat HP (Anti Titip Absen)'}
                            </h3>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                {isEnglish
                                    ? 'Bind each teacher account to their own smartphone so another person cannot clock in on their behalf.'
                                    : 'Ikat setiap akun guru ke HP miliknya sendiri agar tidak bisa titip absen menggunakan HP rekan kerja.'}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={!isPolicyDirty || isSavingPolicy}
                        onClick={() => void handleSaveDevicePolicy()}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white shadow-2xs transition cursor-pointer shrink-0"
                    >
                        {isSavingPolicy ? (
                            <Loader2 size={13} className="animate-spin" />
                        ) : (
                            <Save size={13} />
                        )}
                        {isEnglish ? 'Save Policy' : 'Simpan Kebijakan HP'}
                    </button>
                </div>

                {/* Pilihan Mode Penguncian */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {(
                        [
                            {
                                mode: 'OFF',
                                titleId: 'Nonaktif (Bebas)',
                                titleEn: 'Disabled (Unrestricted)',
                                descId: 'Tidak memeriksa identitas HP saat presensi.',
                                descEn: 'No device verification during attendance.',
                            },
                            {
                                mode: 'WARN_ONLY',
                                titleId: 'Catat & Tandai (Disarankan Awal)',
                                titleEn: 'Log & Flag (Recommended First)',
                                descId:
                                    'Otomatis mendaftarkan HP guru & memberi flag peringatan jika ganti HP.',
                                descEn:
                                    'Auto-registers teacher phones and flags anomalies without blocking.',
                            },
                            {
                                mode: 'STRICT',
                                titleId: 'Kunci Ketat (Blokir HP Lain)',
                                titleEn: 'Strict Lock (Block Other Phones)',
                                descId:
                                    'Hanya HP terdaftar & aktif yang diizinkan melakukan presensi GPS.',
                                descEn:
                                    'Only registered & active phones are allowed to clock in.',
                            },
                        ] as const
                    ).map((opt) => {
                        const isSelected =
                            devicePolicy.teacherDeviceLockMode === opt.mode;
                        return (
                            <button
                                key={opt.mode}
                                type="button"
                                onClick={() => {
                                    setDevicePolicy((prev) => ({
                                        ...prev,
                                        teacherDeviceLockMode: opt.mode,
                                    }));
                                    setIsPolicyDirty(true);
                                }}
                                className={`text-left p-3 rounded-xl border transition cursor-pointer ${isSelected
                                    ? 'border-emerald-600 bg-emerald-500/10 shadow-2xs'
                                    : 'border-border bg-card hover:bg-muted/40'
                                    }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-foreground">
                                        {isEnglish ? opt.titleEn : opt.titleId}
                                    </span>
                                    <span
                                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${isSelected
                                            ? 'border-emerald-600 bg-emerald-600'
                                            : 'border-muted-foreground/40'
                                            }`}
                                    >
                                        {isSelected && (
                                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                        )}
                                    </span>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                                    {isEnglish ? opt.descEn : opt.descId}
                                </p>
                            </button>
                        );
                    })}
                </div>

                {/* Parameter Tambahan Kebijakan HP */}
                {isLockEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                        <div className="p-3 rounded-xl border border-border bg-card flex items-center justify-between gap-3">
                            <div>
                                <p className="text-xs font-semibold text-foreground">
                                    {isEnglish
                                        ? 'Max Devices / Teacher'
                                        : 'Maks. HP per Guru'}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                    {isEnglish
                                        ? 'Default: 1 smartphone'
                                        : 'Standar: 1 HP utama'}
                                </p>
                            </div>
                            <select
                                value={devicePolicy.maxTeacherDevices}
                                onChange={(e) => {
                                    setDevicePolicy((prev) => ({
                                        ...prev,
                                        maxTeacherDevices: Number(e.target.value),
                                    }));
                                    setIsPolicyDirty(true);
                                }}
                                className="form-input w-auto! text-xs py-1 px-2.5 bg-background font-bold"
                            >
                                {[1, 2, 3, 4, 5].map((num) => (
                                    <option key={num} value={num}>
                                        {num} HP
                                    </option>
                                ))}
                            </select>
                        </div>

                        <label className="p-3 rounded-xl border border-border bg-card flex items-center justify-between gap-3 cursor-pointer select-none">
                            <div>
                                <p className="text-xs font-semibold text-foreground">
                                    {isEnglish
                                        ? 'Block Shared Phone'
                                        : 'Larang 1 HP Banyak Akun'}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                    {isEnglish
                                        ? 'Prevent 1 phone clocking in for 2+ teachers'
                                        : 'Cegah 1 HP dipakai absen rekan lain'}
                                </p>
                            </div>
                            <input
                                type="checkbox"
                                checked={!devicePolicy.allowOneDeviceMultiTeacher}
                                onChange={(e) => {
                                    setDevicePolicy((prev) => ({
                                        ...prev,
                                        allowOneDeviceMultiTeacher: !e.target.checked,
                                    }));
                                    setIsPolicyDirty(true);
                                }}
                                className="h-4 w-4 accent-emerald-600 rounded cursor-pointer"
                            />
                        </label>

                        <label className="p-3 rounded-xl border border-border bg-card flex items-center justify-between gap-3 cursor-pointer select-none">
                            <div>
                                <p className="text-xs font-semibold text-foreground">
                                    {isEnglish
                                        ? 'Approve New Device'
                                        : 'Wajib ACC HP Baru'}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                    {isEnglish
                                        ? 'New device requires Admin approval first'
                                        : 'HP baru butuh persetujuan Admin dulu'}
                                </p>
                            </div>
                            <input
                                type="checkbox"
                                checked={devicePolicy.requireAdminApprovalNewDevice}
                                onChange={(e) => {
                                    setDevicePolicy((prev) => ({
                                        ...prev,
                                        requireAdminApprovalNewDevice: e.target.checked,
                                    }));
                                    setIsPolicyDirty(true);
                                }}
                                className="h-4 w-4 accent-emerald-600 rounded cursor-pointer"
                            />
                        </label>
                    </div>
                )}

                {/* Ringkasan Mekanisme Pendaftaran & Kuota */}
                <div className="flex items-start gap-2 rounded-xl border border-border/80 bg-card/80 px-3 py-2.5 text-[11px] text-muted-foreground">
                    <Info size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{registrationRuleSummary}</span>
                </div>
            </div>

            {/* BAGIAN 2: SAKLAR GLOBAL IZIN PRESENSI DESKTOP */}
            <div
                onClick={() => void handleToggleGlobal()}
                role="switch"
                aria-checked={isMixedState ? 'mixed' : effectiveGlobalActive}
                tabIndex={0}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void handleToggleGlobal();
                    }
                }}
                className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 flex items-center justify-between gap-4 select-none active:scale-[0.99] ${effectiveGlobalActive
                    ? 'border-blue-600/70 bg-blue-500/10 shadow-2xs'
                    : isMixedState
                        ? 'border-amber-500/60 bg-amber-500/10 shadow-2xs'
                        : 'border-border bg-muted/25 hover:bg-muted/40'
                    } ${isUpdatingGlobal ? 'opacity-70 pointer-events-none' : ''}`}
            >
                <div className="flex items-start gap-3">
                    <div
                        className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${effectiveGlobalActive
                            ? 'bg-blue-600 text-white'
                            : isMixedState
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                    >
                        {isUpdatingGlobal ? (
                            <Loader2 size={18} className="animate-spin" />
                        ) : effectiveGlobalActive || isMixedState ? (
                            <Monitor size={18} />
                        ) : (
                            <Smartphone size={18} />
                        )}
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold">
                                {t('attendanceSettings.globalDesktopTitle')}
                            </span>
                            <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${effectiveGlobalActive
                                    ? 'bg-blue-600 text-white'
                                    : isMixedState
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                    }`}
                            >
                                {effectiveGlobalActive
                                    ? t('attendanceSettings.globalDesktopBadgeOn')
                                    : isMixedState
                                        ? isEnglish
                                            ? `Partially Active (${allowedCount}/${teachersList.length} Teachers)`
                                            : `Sebagian Aktif (${allowedCount}/${teachersList.length} Guru)`
                                        : t('attendanceSettings.globalDesktopBadgeOff')}
                            </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                            {effectiveGlobalActive
                                ? t('attendanceSettings.globalDesktopDescOn')
                                : isMixedState
                                    ? isEnglish
                                        ? 'Desktop attendance is currently configured individually. Click this switch to enable desktop access for all teachers at once.'
                                        : 'Izin presensi desktop saat ini diatur secara khusus per individu. Klik saklar ini untuk mengaktifkan akses desktop bagi seluruh guru sekaligus.'
                                    : t('attendanceSettings.globalDesktopDescOff')}
                        </p>
                    </div>
                </div>

                <span
                    className={`w-12 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${effectiveGlobalActive
                        ? 'bg-blue-600'
                        : isMixedState
                            ? 'bg-amber-500'
                            : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                >
                    <span
                        className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${effectiveGlobalActive
                            ? 'translate-x-6'
                            : isMixedState
                                ? 'translate-x-3'
                                : 'translate-x-0'
                            }`}
                    />
                </span>
            </div>

            {feedback && (
                <div
                    className={`p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${feedback.status === 'success'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                        : 'bg-red-500/15 border-red-500/40 text-red-800 dark:text-red-200'
                        }`}
                >
                    {feedback.status === 'success' ? (
                        <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    ) : (
                        <AlertTriangle size={15} className="text-red-600 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* BAGIAN 3: DAFTAR PERANGKAT & AKSES INDIVIDUAL PER GURU */}
            {isListExpanded && (
                <>
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-1">
                        <div className="flex items-center gap-2 flex-1 min-w-0 rounded-xl border border-border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-blue-500/40">
                            <Search
                                size={14}
                                className="shrink-0 text-muted-foreground"
                                aria-hidden="true"
                            />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setCurrentPage(1);
                                }}
                                placeholder={
                                    isEnglish
                                        ? 'Search teacher name, NIP, duty, or phone model...'
                                        : 'Cari nama guru, NIP, jabatan, atau nama HP terdaftar...'
                                }
                                className="w-full min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                            />
                        </div>

                        <div className="flex flex-wrap rounded-xl border border-border bg-muted/60 p-1 gap-1 shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    setFilterMode('ALL');
                                    setCurrentPage(1);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${filterMode === 'ALL'
                                    ? 'bg-card text-foreground shadow-2xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                    }`}
                            >
                                {t('attendanceSettings.filterAllTeachers', {
                                    count: teachersList.length,
                                })}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setFilterMode('ALLOWED');
                                    setCurrentPage(1);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${filterMode === 'ALLOWED'
                                    ? 'bg-card text-blue-600 dark:text-blue-300 shadow-2xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                    }`}
                            >
                                {t('attendanceSettings.filterAllowedTeachers', {
                                    count: allowedCount,
                                })}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setFilterMode('BLOCKED');
                                    setCurrentPage(1);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${filterMode === 'BLOCKED'
                                    ? 'bg-card text-foreground shadow-2xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                    }`}
                            >
                                {t('attendanceSettings.filterBlockedTeachers', {
                                    count: teachersList.length - allowedCount,
                                })}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setFilterMode('HAS_DEVICE');
                                    setCurrentPage(1);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${filterMode === 'HAS_DEVICE'
                                    ? 'bg-card text-emerald-600 dark:text-emerald-300 shadow-2xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                    }`}
                            >
                                {isEnglish
                                    ? `Has Phone (${hasDeviceTeachersCount})`
                                    : `Punya HP (${hasDeviceTeachersCount})`}
                            </button>
                            {totalPendingDevicesCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterMode('PENDING_DEVICE');
                                        setCurrentPage(1);
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${filterMode === 'PENDING_DEVICE'
                                        ? 'bg-card text-amber-700 dark:text-amber-300 shadow-2xs'
                                        : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                >
                                    {isEnglish
                                        ? `Pending (${totalPendingDevicesCount})`
                                        : `Menunggu ACC (${totalPendingDevicesCount})`}
                                </button>
                            )}
                        </div>
                    </div>

                    {isLoadingTeachers ? (
                        <div className="py-8 text-center text-xs opacity-70 flex items-center justify-center gap-2">
                            <Loader2 size={15} className="animate-spin" />
                            {t('attendanceSettings.loadingTeachers')}
                        </div>
                    ) : paginatedTeachers.length === 0 ? (
                        <div className="py-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                            {teachersList.length === 0
                                ? t('attendanceSettings.emptyTeachersSchool')
                                : t('attendanceSettings.emptyTeachersSearch')}
                        </div>
                    ) : (
                        <div className="rounded-xl border border-border overflow-hidden">
                            <div className="divide-y divide-border">
                                {paginatedTeachers.map((teacher, idx) => {
                                    const rowNumber =
                                        (safeCurrentPage - 1) * pageSize + idx + 1;
                                    const isBusyRow = Boolean(
                                        updatingTeacherIds[teacher.id]
                                    );
                                    const isInactive =
                                        teacher.activeStatus?.toLowerCase() ===
                                        'non-aktif';
                                    const activeBadgeLabel = isInactive
                                        ? t('attendanceSettings.statusInactiveBadge')
                                        : teacher.activeStatus === 'Aktif'
                                            ? t('attendanceSettings.statusActiveBadge')
                                            : teacher.activeStatus;

                                    const teacherDevices =
                                        devicesByTeacherId.get(teacher.id) ?? [];
                                    const activeDevices = teacherDevices.filter(
                                        (d) => d.status === 'ACTIVE'
                                    );
                                    const activeDevCount = activeDevices.length;
                                    const pendingDevCount = teacherDevices.filter(
                                        (d) => d.status === 'PENDING'
                                    ).length;

                                    const primaryOrFirstDevice =
                                        activeDevices.find((d) => d.isPrimary) ??
                                        activeDevices[0] ??
                                        teacherDevices.find((d) => d.status === 'PENDING') ??
                                        teacherDevices[0] ??
                                        null;
                                    const primaryDeviceLabel = primaryOrFirstDevice
                                        ? resolveDeviceDisplayName(primaryOrFirstDevice)
                                        : null;
                                    const isDisplayedDevicePending =
                                        primaryOrFirstDevice?.status === 'PENDING';

                                    const isQuotaFull =
                                        isLockEnabled &&
                                        activeDevCount >= devicePolicy.maxTeacherDevices;

                                    return (
                                        <div
                                            key={teacher.id}
                                            className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/30 transition text-xs"
                                        >
                                            <div className="flex items-start gap-2.5 min-w-0">
                                                <span className="w-7 text-center font-mono text-[11px] font-bold text-muted-foreground shrink-0 pt-0.5">
                                                    {rowNumber}.
                                                </span>
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <p className="font-semibold text-foreground">
                                                            {teacher.fullName}
                                                        </p>

                                                        {teacher.employmentStatus && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                                                                <BadgeCheck size={10} />
                                                                {teacher.employmentStatus}
                                                            </span>
                                                        )}

                                                        {SHOW_ACTIVE_STATUS_BADGE &&
                                                            activeBadgeLabel && (
                                                                <span
                                                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${isInactive
                                                                        ? 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25'
                                                                        : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                                                        }`}
                                                                >
                                                                    {activeBadgeLabel}
                                                                </span>
                                                            )}
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-[11px] text-muted-foreground font-mono">
                                                            {teacher.nip
                                                                ? `NIP: ${teacher.nip}`
                                                                : t('attendanceSettings.noNip')}
                                                        </span>

                                                        {primaryDeviceLabel && (
                                                            <span
                                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border ${isDisplayedDevicePending
                                                                        ? 'bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-500/30'
                                                                        : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                                                                    }`}
                                                            >
                                                                <Smartphone size={10} />
                                                                <span>
                                                                    {primaryDeviceLabel}
                                                                    {isDisplayedDevicePending
                                                                        ? isEnglish
                                                                            ? ' (Pending)'
                                                                            : ' (Menunggu ACC)'
                                                                        : ''}
                                                                </span>
                                                            </span>
                                                        )}

                                                        {teacher.additionalDuties.map(
                                                            (duty) => {
                                                                const highlighted =
                                                                    isHighlightedDuty(duty);
                                                                return (
                                                                    <span
                                                                        key={duty}
                                                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${highlighted
                                                                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/35'
                                                                            : 'bg-muted text-foreground/80 border-border'
                                                                            }`}
                                                                    >
                                                                        <Briefcase
                                                                            size={10}
                                                                            className="shrink-0"
                                                                        />
                                                                        {duty}
                                                                    </span>
                                                                );
                                                            }
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-end gap-2.5 shrink-0 pl-9 sm:pl-0">
                                                {/* Tombol Kelola HP Terdaftar & Kuota */}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedTeacherForDevices(
                                                            teacher
                                                        )
                                                    }
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${pendingDevCount > 0
                                                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200'
                                                        : activeDevCount > 0
                                                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                                            : 'bg-muted/60 border-border text-muted-foreground hover:text-foreground'
                                                        }`}
                                                    title={
                                                        !isLockEnabled
                                                            ? isEnglish
                                                                ? 'Device binding is OFF. Click to view registered phone history.'
                                                                : 'Pengikatan HP nonaktif. Klik untuk melihat riwayat perangkat guru.'
                                                            : isEnglish
                                                                ? `Manage registered phones (${activeDevCount}/${devicePolicy.maxTeacherDevices} active quota)`
                                                                : `Kelola HP terdaftar & kuota perangkat (${activeDevCount}/${devicePolicy.maxTeacherDevices} aktif)`
                                                    }
                                                >
                                                    <Smartphone size={12} />
                                                    <span>
                                                        {isLockEnabled
                                                            ? `${activeDevCount}/${devicePolicy.maxTeacherDevices} HP`
                                                            : `${activeDevCount} HP`}
                                                        {pendingDevCount > 0
                                                            ? ` (+${pendingDevCount})`
                                                            : ''}
                                                    </span>
                                                    {isQuotaFull && pendingDevCount === 0 && (
                                                        <span className="px-1.5 py-0.2 rounded bg-emerald-600/15 text-[9px] font-bold uppercase tracking-wide">
                                                            {isEnglish ? 'Full' : 'Penuh'}
                                                        </span>
                                                    )}
                                                </button>

                                                <span
                                                    className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${teacher.allowDesktopAttendance
                                                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                                        : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                                                        }`}
                                                >
                                                    {teacher.allowDesktopAttendance ? (
                                                        <>
                                                            <Monitor size={11} />{' '}
                                                            {t(
                                                                'attendanceSettings.badgeDesktopAllowed'
                                                            )}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Smartphone size={11} />{' '}
                                                            {t(
                                                                'attendanceSettings.badgeMobileOnly'
                                                            )}
                                                        </>
                                                    )}
                                                </span>

                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={
                                                        teacher.allowDesktopAttendance
                                                    }
                                                    aria-label={t(
                                                        'attendanceSettings.ariaToggleDesktopFor',
                                                        { name: teacher.fullName }
                                                    )}
                                                    disabled={
                                                        isBusyRow || isUpdatingGlobal
                                                    }
                                                    onClick={() =>
                                                        void handleToggleSingleTeacher(
                                                            teacher
                                                        )
                                                    }
                                                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center cursor-pointer disabled:opacity-50 ${teacher.allowDesktopAttendance
                                                        ? 'bg-blue-600'
                                                        : 'bg-slate-300 dark:bg-slate-600'
                                                        }`}
                                                >
                                                    <span
                                                        className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform flex items-center justify-center ${teacher.allowDesktopAttendance
                                                            ? 'translate-x-5'
                                                            : 'translate-x-0'
                                                            }`}
                                                    >
                                                        {isBusyRow && (
                                                            <Loader2
                                                                size={11}
                                                                className="animate-spin text-blue-600"
                                                            />
                                                        )}
                                                    </span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Footer Kontrol Pagination */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 border-t border-border bg-muted/25 text-xs">
                                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                                    <span>
                                        {t('attendanceSettings.showingTeachersRange', {
                                            start: startItemNumber,
                                            end: endItemNumber,
                                            total: filteredTeachers.length,
                                        })}
                                    </span>
                                    <select
                                        value={pageSize}
                                        onChange={(e) => {
                                            setPageSize(Number(e.target.value));
                                            setCurrentPage(1);
                                        }}
                                        aria-label={t(
                                            'attendanceSettings.ariaPageSize'
                                        )}
                                        className="form-input w-auto! text-xs py-1 px-2 bg-card font-medium"
                                    >
                                        {TEACHER_PAGE_SIZE_OPTIONS.map((opt) => (
                                            <option key={opt} value={opt}>
                                                {t('attendanceSettings.perPageOption', {
                                                    count: opt,
                                                })}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {totalPages > 1 && (
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={safeCurrentPage <= 1}
                                            onClick={() =>
                                                setCurrentPage((p) =>
                                                    Math.max(1, p - 1)
                                                )
                                            }
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 cursor-pointer font-medium"
                                        >
                                            <ChevronLeft size={14} />
                                            {t('attendanceSettings.btnPrevPage')}
                                        </button>

                                        <span className="px-2 py-1 font-mono font-semibold text-foreground">
                                            {t('attendanceSettings.pageIndicator', {
                                                current: safeCurrentPage,
                                                total: totalPages,
                                            })}
                                        </span>

                                        <button
                                            type="button"
                                            disabled={safeCurrentPage >= totalPages}
                                            onClick={() =>
                                                setCurrentPage((p) =>
                                                    Math.min(totalPages, p + 1)
                                                )
                                            }
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 cursor-pointer font-medium"
                                        >
                                            {t('attendanceSettings.btnNextPage')}
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* MODAL KELOLA PERANGKAT HP PER GURU */}
            {selectedTeacherForDevices && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
                    role="dialog"
                    aria-modal="true"
                    onClick={() => {
                        if (!managingDeviceId && !deviceToDelete) {
                            setSelectedTeacherForDevices(null);
                        }
                    }}
                >
                    <div
                        className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
                            <div className="space-y-1.5">
                                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                                    <Smartphone
                                        size={16}
                                        className="text-emerald-600"
                                    />
                                    {isEnglish
                                        ? `Registered Devices: ${selectedTeacherForDevices.fullName}`
                                        : `Perangkat Terdaftar: ${selectedTeacherForDevices.fullName}`}
                                </h3>
                                <p className="text-[11px] text-muted-foreground">
                                    {isEnglish
                                        ? 'Approve new devices, revoke compromised phones, or reset quota when a teacher replaces their smartphone.'
                                        : 'Setujui HP baru, blokir perangkat, atau hapus perangkat lama jika guru berganti ponsel.'}
                                </p>
                                <div className="pt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                                    <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border ${!isLockEnabled
                                                ? 'bg-muted text-muted-foreground border-border'
                                                : isModalQuotaFull
                                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/30'
                                                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                            }`}
                                    >
                                        {!isLockEnabled
                                            ? isEnglish
                                                ? `Registered: ${activeModalActiveDeviceCount} active (Quota Inactive)`
                                                : `Tercatat: ${activeModalActiveDeviceCount} aktif (Kuota Nonaktif)`
                                            : isEnglish
                                                ? `Active Quota: ${activeModalActiveDeviceCount} / ${devicePolicy.maxTeacherDevices} device(s)${isModalQuotaFull ? ' (Full)' : ''}`
                                                : `Kuota HP Aktif: ${activeModalActiveDeviceCount} / ${devicePolicy.maxTeacherDevices} perangkat${isModalQuotaFull ? ' (Penuh)' : ''}`}
                                    </span>

                                    {activeModalPendingDeviceCount > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200 font-semibold border border-amber-500/30">
                                            {isEnglish
                                                ? `${activeModalPendingDeviceCount} Pending Approval`
                                                : `${activeModalPendingDeviceCount} Menunggu ACC`}
                                        </span>
                                    )}

                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-medium border border-border">
                                        Mode: {policyModeDisplayLabel}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={Boolean(managingDeviceId)}
                                onClick={() => setSelectedTeacherForDevices(null)}
                                className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground cursor-pointer shrink-0 disabled:opacity-50"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-5 max-h-[65vh] overflow-y-auto space-y-3">
                            {/* Banner Peringatan Kuota Penuh */}
                            {isModalQuotaFull && (
                                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                                    <AlertTriangle
                                        size={14}
                                        className="text-amber-600 shrink-0 mt-0.5"
                                    />
                                    <span className="leading-relaxed">
                                        {isEnglish
                                            ? `Active device quota (${activeModalActiveDeviceCount}/${devicePolicy.maxTeacherDevices}) is full. If this teacher replaced their phone, click Reset or Revoke on the old device first before approving or registering a new phone.`
                                            : `Kuota HP aktif guru ini (${activeModalActiveDeviceCount}/${devicePolicy.maxTeacherDevices}) sudah penuh. Jika guru berganti ponsel, klik Reset atau Cabut pada perangkat lama terlebih dahulu sebelum menyetujui/mendaftarkan HP baru.`}
                                    </span>
                                </div>
                            )}

                            {activeModalDevices.length === 0 ? (
                                <div className="py-7 px-4 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl space-y-1.5">
                                    <p className="font-semibold text-foreground">
                                        {isEnglish
                                            ? 'No smartphone registered yet'
                                            : 'Belum ada perangkat HP yang tercatat'}
                                    </p>
                                    <p className="leading-relaxed max-w-lg mx-auto">
                                        {!isLockEnabled
                                            ? isEnglish
                                                ? 'Mobile device binding is currently Disabled (OFF), so smartphones will NOT be recorded automatically. Switch the policy to Log & Flag or Strict Lock to enable automatic device registration.'
                                                : 'Kebijakan pengikatan HP sedang Nonaktif (Bebas), sehingga perangkat guru tidak akan dicatat otomatis. Ubah mode ke Catat & Tandai atau Kunci Ketat agar HP otomatis terdaftar saat presensi GPS.'
                                            : devicePolicy.requireAdminApprovalNewDevice
                                                ? isEnglish
                                                    ? `Device will be recorded automatically as Pending on next GPS clock-in and requires Admin approval (quota: ${devicePolicy.maxTeacherDevices} active device(s)).`
                                                    : `Perangkat akan otomatis tercatat berstatus Menunggu ACC saat guru melakukan presensi GPS berikutnya, lalu perlu disetujui Admin (kuota: ${devicePolicy.maxTeacherDevices} HP aktif).`
                                                : isEnglish
                                                    ? `Device will be registered automatically as Active on next GPS clock-in (quota: ${devicePolicy.maxTeacherDevices} active device(s)).`
                                                    : `Perangkat akan otomatis terdaftar aktif saat guru melakukan presensi GPS berikutnya (kuota: ${devicePolicy.maxTeacherDevices} HP aktif).`}
                                    </p>
                                </div>
                            ) : (
                                activeModalDevices.map((dev) => {
                                    const isBusy = managingDeviceId === dev.id;
                                    const resolvedName =
                                        resolveDeviceDisplayName(dev);

                                    return (
                                        <div
                                            key={dev.id}
                                            className="p-3.5 rounded-xl border border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                                        >
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span
                                                        className="font-bold text-foreground"
                                                        title={
                                                            dev.lastUserAgent ||
                                                            undefined
                                                        }
                                                    >
                                                        {resolvedName}
                                                    </span>
                                                    {dev.isPrimary && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                                            <Star size={10} /> Utama
                                                        </span>
                                                    )}
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${dev.status === 'ACTIVE'
                                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : dev.status === 'PENDING'
                                                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                                                : 'bg-red-500/15 text-red-700 dark:text-red-300'
                                                            }`}
                                                    >
                                                        {dev.status === 'ACTIVE'
                                                            ? isEnglish
                                                                ? 'ACTIVE'
                                                                : 'AKTIF'
                                                            : dev.status === 'PENDING'
                                                                ? isEnglish
                                                                    ? 'PENDING APPROVAL'
                                                                    : 'MENUNGGU ACC'
                                                                : isEnglish
                                                                    ? 'REVOKED'
                                                                    : 'DICABUT'}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] font-mono text-muted-foreground break-all">
                                                    ID: {dev.deviceFingerprint}
                                                </p>
                                                <p className="text-[11px] text-muted-foreground break-all">
                                                    IP Terakhir:{' '}
                                                    <span className="font-mono">
                                                        {dev.lastIpAddress || '-'}
                                                    </span>{' '}
                                                    · Dipakai:{' '}
                                                    {formatShortDateTime(dev.lastUsedAt)}
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                {dev.status !== 'ACTIVE' && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            void handleManageDeviceAction(
                                                                dev,
                                                                'APPROVE'
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                                                    >
                                                        <Check size={12} /> Setujui
                                                    </button>
                                                )}

                                                {dev.status === 'ACTIVE' &&
                                                    !dev.isPrimary && (
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() =>
                                                                void handleManageDeviceAction(
                                                                    dev,
                                                                    'SET_PRIMARY'
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-border bg-card hover:bg-muted cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Star size={12} /> Utama
                                                        </button>
                                                    )}

                                                {dev.status === 'ACTIVE' && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            void handleManageDeviceAction(
                                                                dev,
                                                                'REVOKE'
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/30 cursor-pointer disabled:opacity-50"
                                                    >
                                                        <Ban size={12} /> Cabut
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => setDeviceToDelete(dev)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-700 dark:text-red-300 border border-red-500/30 cursor-pointer disabled:opacity-50"
                                                    title={
                                                        isEnglish
                                                            ? 'Delete device to reset teacher phone quota'
                                                            : 'Hapus perangkat agar kuota HP guru ter-reset'
                                                    }
                                                >
                                                    {isBusy ? (
                                                        <Loader2
                                                            size={12}
                                                            className="animate-spin"
                                                        />
                                                    ) : (
                                                        <Trash2 size={12} />
                                                    )}{' '}
                                                    Reset
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <div className="px-5 py-3 border-t border-border bg-muted/25 flex justify-end">
                            <button
                                type="button"
                                disabled={Boolean(managingDeviceId)}
                                onClick={() => setSelectedTeacherForDevices(null)}
                                className="px-4 py-1.5 rounded-xl text-xs font-semibold border border-border bg-card hover:bg-muted cursor-pointer disabled:opacity-50"
                            >
                                {isEnglish ? 'Close' : 'Tutup'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL KONFIRMASI RESET & HAPUS PERANGKAT HP */}
            {deviceToDelete && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="confirm-reset-device-title"
                    className="fixed inset-0 z-60 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
                    onClick={() => {
                        if (!managingDeviceId) setDeviceToDelete(null);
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
                                    id="confirm-reset-device-title"
                                    className="text-base font-bold text-foreground"
                                >
                                    {isEnglish
                                        ? 'Reset & Delete Registered Device'
                                        : 'Reset & Hapus Perangkat HP'}
                                </h3>
                                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                    {isEnglish
                                        ? `Reset and delete "${resolveDeviceDisplayName(deviceToDelete)}" from this teacher's device quota?`
                                        : `Hapus & reset perangkat "${resolveDeviceDisplayName(deviceToDelete)}" agar kuota HP guru kembali kosong?`}
                                </p>

                                <div className="mt-3 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 text-xs space-y-1">
                                    <div className="font-semibold text-foreground truncate">
                                        {resolveDeviceDisplayName(deviceToDelete)}
                                    </div>
                                    <div className="font-mono text-[11px] text-muted-foreground break-all">
                                        ID: {deviceToDelete.deviceFingerprint}
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                        IP:{' '}
                                        <span className="font-mono">
                                            {deviceToDelete.lastIpAddress || '-'}
                                        </span>{' '}
                                        • Status: {deviceToDelete.status}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={Boolean(managingDeviceId)}
                                onClick={() => setDeviceToDelete(null)}
                                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-border bg-card hover:bg-muted text-foreground cursor-pointer disabled:opacity-50"
                            >
                                {isEnglish ? 'Cancel' : 'Batal'}
                            </button>
                            <button
                                type="button"
                                disabled={managingDeviceId === deviceToDelete.id}
                                onClick={() =>
                                    void handleManageDeviceAction(
                                        deviceToDelete,
                                        'DELETE'
                                    )
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-60"
                            >
                                {managingDeviceId === deviceToDelete.id ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>
                                            {isEnglish
                                                ? 'Resetting...'
                                                : 'Mereset...'}
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>
                                            {isEnglish
                                                ? 'Yes, Reset & Delete'
                                                : 'Ya, Reset & Hapus'}
                                        </span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}