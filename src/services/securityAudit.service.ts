// src/services/securityAudit.service.ts
import { supabase } from '@/services/supabase.client';
import {
    collectClientDeviceTelemetry,
    fetchClientMeta,
} from '@/utils/deviceFingerprint';

const LOGIN_RECORDED_SESSION_KEY = 'erp_last_recorded_login_uid';

// ============================================================================
// TIPE DATA STRICT (TANPA `any`)
// ============================================================================
export type StaffSecurityCategory =
    | 'ALL'
    | 'ADMIN_SEKOLAH'
    | 'GURU'
    | 'STAF'
    | 'SUPER_ADMIN';

export type DeviceLockMode = 'OFF' | 'WARN_ONLY' | 'STRICT';

export type RegisteredDeviceStatus = 'ACTIVE' | 'PENDING' | 'REVOKED';

export type ManageDeviceAction =
    | 'APPROVE'
    | 'REVOKE'
    | 'SET_PRIMARY'
    | 'DELETE';

export type PasswordChangeMethod =
    | 'SELF_CHANGE'
    | 'SELF_SERVICE'
    | 'ADMIN_RESET'
    | 'FORCE_FIRST_LOGIN';

export interface StaffSecuritySummaryItem {
    userId: string;
    teacherId: string | null;
    schoolId: string | null;
    schoolName: string | null;
    fullName: string;
    email: string;
    role: string;
    additionalRoles: string[] | null;
    effectiveRoles: string[];
    accountCategory: Exclude<StaffSecurityCategory, 'ALL'>;
    position: string | null;
    nip: string | null;
    nuptk: string | null;
    isActive: boolean;
    isFirstLogin: boolean;
    lastLogin: string | null;
    lastLoginIp: string | null;
    lastLoginUserAgent: string | null;
    passwordChangedAt: string | null;
    passwordChangeCount: number;
    passwordChangedIp: string | null;
    passwordChangedUserAgent: string | null;
    activeDeviceCount: number;
    pendingDeviceCount: number;
    createdAt: string;
}

export interface LoginAuditLogItem {
    id: string;
    userId: string | null;
    actorName: string;
    actorEmail: string;
    actorRole: string;
    accountCategory: string;
    schoolId: string | null;
    schoolName: string | null;
    action: string;
    ipAddress: string | null;
    userAgent: string | null;
    deviceName: string | null;
    deviceFingerprint: string | null;
    isFirstLogin: boolean;
    createdAt: string;
}

export interface PasswordAuditLogItem {
    id: string;
    actorUserId: string | null;
    actorName: string;
    actorRole: string;
    targetUserId: string | null;
    targetName: string;
    targetEmail: string;
    targetRole: string;
    targetCategory: string;
    schoolId: string | null;
    schoolName: string | null;
    action: string;
    method: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string;
}

export interface SchoolDevicePolicy {
    teacherDeviceLockMode: DeviceLockMode;
    maxTeacherDevices: number;
    allowOneDeviceMultiTeacher: boolean;
    requireAdminApprovalNewDevice: boolean;
}

export interface TeacherRegisteredDeviceItem {
    id: string;
    schoolId: string;
    teacherId: string;
    teacherName: string;
    nip: string | null;
    nuptk: string | null;
    deviceFingerprint: string;
    deviceName: string;
    devicePlatform: string;
    osInfo: string | null;
    appVersion: string | null;
    status: RegisteredDeviceStatus;
    isPrimary: boolean;
    lastIpAddress: string | null;
    lastUserAgent: string | null;
    registeredAt: string;
    lastUsedAt: string;
    approvedAt: string | null;
    revokedAt: string | null;
    revokedReason: string | null;
}

// ============================================================================
// FUNGSI EKSPOR LAMA (BACKWARD-COMPATIBLE & SUDAH DIPERBAIKI)
// ============================================================================

/**
 * Mencatat waktu login terakhir, alamat IP publik, User-Agent, dan Device Fingerprint.
 * Aman dipanggil saat proses login maupun saat inisialisasi sesi terautentikasi.
 */
export async function recordCurrentUserLoginActivity(options?: {
    force?: boolean;
}): Promise<void> {
    try {
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user?.id) return;

        if (!options?.force && typeof sessionStorage !== 'undefined') {
            const recordedUid = sessionStorage.getItem(LOGIN_RECORDED_SESSION_KEY);
            if (recordedUid === user.id) {
                return;
            }
        }

        const [meta, telemetry] = await Promise.all([
            fetchClientMeta(),
            collectClientDeviceTelemetry(),
        ]);

        // Prioritaskan telemetry.userAgent karena sudah memuat model HP asli
        // dari User-Agent Client Hints (mengatasi reduksi "Android 10; K")
        const resolvedUserAgent =
            telemetry.userAgent && telemetry.userAgent !== 'Unknown'
                ? telemetry.userAgent
                : meta.userAgent;

        const { error } = await supabase.rpc('record_user_login_activity', {
            p_ip_address: meta.ipAddress,
            p_user_agent: resolvedUserAgent,
            p_device_fingerprint: telemetry.deviceFingerprint,
            p_device_name: telemetry.deviceName,
        });

        if (!error && typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(LOGIN_RECORDED_SESSION_KEY, user.id);
        }
    } catch {
        // Best-effort audit logging: jangan menghambat proses login pengguna
    }
}

/**
 * Menghapus penanda sesi login saat logout agar login berikutnya tercatat ulang.
 */
export function clearLoginActivitySessionMarker(): void {
    try {
        if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem(LOGIN_RECORDED_SESSION_KEY);
        }
    } catch {
        // Abaikan jika storage dibatasi
    }
}

/**
 * Mencatat aktivitas penggantian password (oleh pengguna sendiri atau reset oleh Admin)
 * lengkap dengan waktu, metode, alamat IP publik, dan perangkat ke database.
 */
export async function recordPasswordChangeActivity(params?: {
    targetUserId?: string | null;
    method?: PasswordChangeMethod;
}): Promise<void> {
    try {
        const [meta, telemetry] = await Promise.all([
            fetchClientMeta(),
            collectClientDeviceTelemetry(),
        ]);

        const resolvedUserAgent =
            telemetry.userAgent && telemetry.userAgent !== 'Unknown'
                ? telemetry.userAgent
                : meta.userAgent;

        await supabase.rpc('record_password_change_activity', {
            p_target_user_id: params?.targetUserId ?? null,
            p_method: params?.method ?? 'SELF_CHANGE',
            p_ip_address: meta.ipAddress,
            p_user_agent: resolvedUserAgent,
        });
    } catch {
        // Fallback tetap terlindungi oleh trigger database pada auth.users
    }
}

// ============================================================================
// SERVICE TERPUSAT AUDIT KEAMANAN & DEVICE BINDING (v23.2.0)
// ============================================================================
export const securityAuditService = {
    recordLoginActivity: (options?: { force?: boolean }) =>
        recordCurrentUserLoginActivity(options),

    clearLoginSessionMarker: () => clearLoginActivitySessionMarker(),

    recordPasswordChangeActivity: (params?: {
        targetUserId?: string | null;
        method?: PasswordChangeMethod;
    }) => recordPasswordChangeActivity(params),

    async getStaffSecuritySummary(params: {
        schoolId?: string | null;
        category?: StaffSecurityCategory;
        search?: string;
    }): Promise<StaffSecuritySummaryItem[]> {
        const { data, error } = await supabase.rpc(
            'get_school_staff_security_summary',
            {
                p_school_id: params.schoolId ?? null,
                p_category: params.category ?? 'ALL',
                p_search: params.search?.trim() || null,
            }
        );

        if (error) throw error;
        return (data ?? []) as StaffSecuritySummaryItem[];
    },

    async getLoginAuditLogs(params: {
        schoolId?: string | null;
        category?: StaffSecurityCategory | 'INTERNAL';
        userId?: string | null;
        search?: string;
        limit?: number;
    }): Promise<LoginAuditLogItem[]> {
        const { data, error } = await supabase.rpc('get_login_audit_logs', {
            p_school_id: params.schoolId ?? null,
            p_category: params.category ?? 'INTERNAL',
            p_user_id: params.userId ?? null,
            p_search: params.search?.trim() || null,
            p_limit: params.limit ?? 100,
        });

        if (error) throw error;
        return (data ?? []) as LoginAuditLogItem[];
    },

    async getPasswordAuditLogs(params: {
        schoolId?: string | null;
        category?: StaffSecurityCategory | 'INTERNAL';
        userId?: string | null;
        search?: string;
        limit?: number;
    }): Promise<PasswordAuditLogItem[]> {
        const { data, error } = await supabase.rpc('get_password_audit_logs', {
            p_school_id: params.schoolId ?? null,
            p_category: params.category ?? 'INTERNAL',
            p_user_id: params.userId ?? null,
            p_search: params.search?.trim() || null,
            p_limit: params.limit ?? 100,
        });

        if (error) throw error;
        return (data ?? []) as PasswordAuditLogItem[];
    },

    async setSchoolDevicePolicy(
        schoolId: string,
        policy: SchoolDevicePolicy
    ): Promise<SchoolDevicePolicy> {
        const { data, error } = await supabase.rpc('set_school_device_policy', {
            p_school_id: schoolId,
            p_lock_mode: policy.teacherDeviceLockMode,
            p_max_devices: policy.maxTeacherDevices,
            p_allow_shared_device: policy.allowOneDeviceMultiTeacher,
            p_require_admin_approval: policy.requireAdminApprovalNewDevice,
        });

        if (error) throw error;
        return data as SchoolDevicePolicy;
    },

    async getTeacherRegisteredDevices(params: {
        schoolId: string;
        teacherId?: string | null;
        status?: RegisteredDeviceStatus | 'ALL';
    }): Promise<TeacherRegisteredDeviceItem[]> {
        const { data, error } = await supabase.rpc(
            'get_teacher_registered_devices',
            {
                p_school_id: params.schoolId,
                p_teacher_id: params.teacherId ?? null,
                p_status: params.status ?? 'ALL',
            }
        );

        if (error) throw error;
        return (data ?? []) as TeacherRegisteredDeviceItem[];
    },

    async manageTeacherDevice(params: {
        deviceId: string;
        action: ManageDeviceAction;
        reason?: string;
    }): Promise<void> {
        const { error } = await supabase.rpc('manage_teacher_device', {
            p_device_id: params.deviceId,
            p_action: params.action,
            p_reason: params.reason?.trim() || null,
        });

        if (error) throw error;
    },
};