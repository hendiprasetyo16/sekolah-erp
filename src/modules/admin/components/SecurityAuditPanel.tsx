// src/modules/admin/components/SecurityAuditPanel.tsx
import { useState, useEffect, useCallback } from 'react';
import {
    Shield,
    KeyRound,
    LogIn,
    Search,
    RefreshCw,
    Loader2,
    AlertTriangle,
    UserCog,
    GraduationCap,
    Briefcase,
    Smartphone,
} from 'lucide-react';
import {
    securityAuditService,
    type StaffSecurityCategory,
    type StaffSecuritySummaryItem,
    type LoginAuditLogItem,
    type PasswordAuditLogItem,
} from '@/services/securityAudit.service';
import { parseUserAgentSummary } from '@/utils/deviceFingerprint';

export interface SecurityAuditPanelProps {
    schoolId?: string | null;
}

type ActiveAuditTab = 'SUMMARY' | 'LOGIN_LOGS' | 'PASSWORD_LOGS';

function formatDateTime(iso: string | null): string {
    if (!iso) return 'Belum pernah';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function CategoryBadge({ category }: { category: string }) {
    if (category === 'ADMIN_SEKOLAH') {
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/35">
                <UserCog size={10} /> Admin / Pejabat Sekolah
            </span>
        );
    }
    if (category === 'GURU') {
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                <GraduationCap size={10} /> Guru / PTK
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30">
            <Briefcase size={10} /> {category}
        </span>
    );
}

export function SecurityAuditPanel({ schoolId }: SecurityAuditPanelProps) {
    const [activeTab, setActiveTab] = useState<ActiveAuditTab>('SUMMARY');
    const [categoryFilter, setCategoryFilter] =
        useState<StaffSecurityCategory>('ALL');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [debouncedSearch, setDebouncedSearch] = useState<string>('');

    const [summaryList, setSummaryList] = useState<StaffSecuritySummaryItem[]>(
        []
    );
    const [loginLogs, setLoginLogs] = useState<LoginAuditLogItem[]>([]);
    const [passwordLogs, setPasswordLogs] = useState<PasswordAuditLogItem[]>([]);

    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [errorText, setErrorText] = useState<string | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    const loadAuditData = useCallback(async () => {
        setIsLoading(true);
        setErrorText(null);

        try {
            if (activeTab === 'SUMMARY') {
                const rows = await securityAuditService.getStaffSecuritySummary({
                    schoolId: schoolId ?? null,
                    category: categoryFilter,
                    search: debouncedSearch,
                });
                setSummaryList(rows);
            } else if (activeTab === 'LOGIN_LOGS') {
                const rows = await securityAuditService.getLoginAuditLogs({
                    schoolId: schoolId ?? null,
                    category:
                        categoryFilter === 'ALL' ? 'INTERNAL' : categoryFilter,
                    search: debouncedSearch,
                    limit: 150,
                });
                setLoginLogs(rows);
            } else {
                const rows = await securityAuditService.getPasswordAuditLogs({
                    schoolId: schoolId ?? null,
                    category:
                        categoryFilter === 'ALL' ? 'INTERNAL' : categoryFilter,
                    search: debouncedSearch,
                    limit: 150,
                });
                setPasswordLogs(rows);
            }
        } catch (err: unknown) {
            const msg =
                err instanceof Error
                    ? err.message
                    : 'Gagal memuat data audit keamanan.';
            setErrorText(msg);
        } finally {
            setIsLoading(false);
        }
    }, [activeTab, categoryFilter, schoolId, debouncedSearch]);

    useEffect(() => {
        void loadAuditData();
    }, [loadAuditData]);

    return (
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            {/* HEADER */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                <div>
                    <h2 className="text-base font-bold flex items-center gap-2 text-foreground">
                        <Shield size={18} className="text-blue-600" />
                        Audit Keamanan Akun & Aktivitas Perangkat
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Pemantauan terpisah antara Admin/Pejabat Sekolah dan Guru/PTK
                        untuk riwayat login, IP publik, perangkat, serta perubahan
                        password.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadAuditData()}
                    disabled={isLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold cursor-pointer shrink-0"
                >
                    <RefreshCw
                        size={13}
                        className={isLoading ? 'animate-spin' : ''}
                    />
                    Muat Ulang
                </button>
            </div>

            {/* SUB-TAB UTAMA (STATUS AKUN vs LOG LOGIN vs LOG PASSWORD) */}
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => setActiveTab('SUMMARY')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${activeTab === 'SUMMARY'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-card text-foreground border-border hover:bg-muted'
                        }`}
                >
                    <Shield size={14} /> Ringkasan Status Akun
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('LOGIN_LOGS')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${activeTab === 'LOGIN_LOGS'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-card text-foreground border-border hover:bg-muted'
                        }`}
                >
                    <LogIn size={14} /> Riwayat Login & IP
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('PASSWORD_LOGS')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${activeTab === 'PASSWORD_LOGS'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-card text-foreground border-border hover:bg-muted'
                        }`}
                >
                    <KeyRound size={14} /> Riwayat Ubah & Reset Password
                </button>
            </div>

            {/* FILTER KATEGORI ROLE & PENCARIAN */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div className="inline-flex flex-wrap rounded-xl border border-border bg-muted/60 p-1 gap-1">
                    {(
                        [
                            { key: 'ALL', label: 'Semua Internal' },
                            {
                                key: 'ADMIN_SEKOLAH',
                                label: 'Admin / Kepsek / Operator',
                            },
                            { key: 'GURU', label: 'Guru / PTK' },
                            { key: 'STAF', label: 'Staf Lainnya' },
                        ] as const
                    ).map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            onClick={() => setCategoryFilter(item.key)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${categoryFilter === item.key
                                ? 'bg-card text-foreground shadow-2xs'
                                : 'text-muted-foreground hover:text-foreground'
                                }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-2 w-full md:w-72 rounded-xl border border-border bg-background px-3 py-1.5">
                    <Search size={14} className="text-muted-foreground shrink-0" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, email, NIP, atau IP..."
                        className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />
                </div>
            </div>

            {errorText && (
                <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/15 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
                    <AlertTriangle size={15} className="shrink-0 text-red-600" />
                    <span>{errorText}</span>
                </div>
            )}

            {isLoading ? (
                <div className="py-10 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                    <Loader2 size={16} className="animate-spin" />
                    Memuat data audit keamanan...
                </div>
            ) : activeTab === 'SUMMARY' ? (
                <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-muted/50 border-b border-border text-[11px] uppercase text-muted-foreground">
                            <tr>
                                <th className="py-2.5 px-3.5">Pengguna & Kategori</th>
                                <th className="py-2.5 px-3.5">Login Terakhir</th>
                                <th className="py-2.5 px-3.5">IP & Perangkat Login</th>
                                <th className="py-2.5 px-3.5">Status Password</th>
                                <th className="py-2.5 px-3.5">HP Terdaftar</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {summaryList.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        Tidak ada data akun yang sesuai filter.
                                    </td>
                                </tr>
                            ) : (
                                summaryList.map((row) => {
                                    const parsedDevice = row.lastLoginUserAgent
                                        ? parseUserAgentSummary(
                                            row.lastLoginUserAgent
                                        ).deviceName
                                        : 'Belum terdeteksi';
                                    return (
                                        <tr
                                            key={row.userId}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="py-3 px-3.5 space-y-1">
                                                <div className="font-bold text-foreground">
                                                    {row.fullName}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {row.email}
                                                    {row.nip
                                                        ? ` · NIP ${row.nip}`
                                                        : ''}
                                                </div>
                                                <CategoryBadge
                                                    category={row.accountCategory}
                                                />
                                            </td>
                                            <td className="py-3 px-3.5 whitespace-nowrap">
                                                <div>
                                                    {formatDateTime(row.lastLogin)}
                                                </div>
                                                {row.isFirstLogin && (
                                                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                                        Belum Pernah Login
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3 px-3.5">
                                                <div className="font-mono text-[11px] font-semibold">
                                                    {row.lastLoginIp ||
                                                        'Belum terdeteksi'}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {parsedDevice}
                                                </div>
                                            </td>
                                            <td className="py-3 px-3.5">
                                                <div>
                                                    {formatDateTime(
                                                        row.passwordChangedAt
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    Diubah {row.passwordChangeCount}x
                                                    {row.passwordChangedIp
                                                        ? ` · IP ${row.passwordChangedIp}`
                                                        : ''}
                                                </div>
                                            </td>
                                            <td className="py-3 px-3.5 whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                                    <Smartphone size={11} />
                                                    {row.activeDeviceCount} Aktif
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            ) : activeTab === 'LOGIN_LOGS' ? (
                <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-muted/50 border-b border-border text-[11px] uppercase text-muted-foreground">
                            <tr>
                                <th className="py-2.5 px-3.5">Waktu</th>
                                <th className="py-2.5 px-3.5">Akun & Peran</th>
                                <th className="py-2.5 px-3.5">Alamat IP</th>
                                <th className="py-2.5 px-3.5">Perangkat / Browser</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {loginLogs.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        Belum ada riwayat log login.
                                    </td>
                                </tr>
                            ) : (
                                loginLogs.map((log) => (
                                    <tr key={log.id} className="hover:bg-muted/30">
                                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                                            {formatDateTime(log.createdAt)}
                                        </td>
                                        <td className="py-2.5 px-3.5 space-y-1">
                                            <div className="font-semibold">
                                                {log.actorName}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                                {log.actorEmail}
                                            </div>
                                            <CategoryBadge
                                                category={log.accountCategory}
                                            />
                                        </td>
                                        <td className="py-2.5 px-3.5 font-mono text-[11px]">
                                            {log.ipAddress || 'Tidak terdeteksi'}
                                        </td>
                                        <td className="py-2.5 px-3.5">
                                            <div className="font-medium">
                                                {log.deviceName ||
                                                    parseUserAgentSummary(
                                                        log.userAgent || ''
                                                    ).deviceName}
                                            </div>
                                            {log.deviceFingerprint && (
                                                <div className="text-[10px] font-mono text-muted-foreground">
                                                    {log.deviceFingerprint}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-muted/50 border-b border-border text-[11px] uppercase text-muted-foreground">
                            <tr>
                                <th className="py-2.5 px-3.5">Waktu</th>
                                <th className="py-2.5 px-3.5">Akun Target</th>
                                <th className="py-2.5 px-3.5">Pelaku & Metode</th>
                                <th className="py-2.5 px-3.5">IP & Perangkat</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {passwordLogs.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        Belum ada riwayat perubahan atau reset password.
                                    </td>
                                </tr>
                            ) : (
                                passwordLogs.map((log) => (
                                    <tr key={log.id} className="hover:bg-muted/30">
                                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                                            {formatDateTime(log.createdAt)}
                                        </td>
                                        <td className="py-2.5 px-3.5 space-y-1">
                                            <div className="font-semibold">
                                                {log.targetName}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                                {log.targetEmail}
                                            </div>
                                            <CategoryBadge
                                                category={log.targetCategory}
                                            />
                                        </td>
                                        <td className="py-2.5 px-3.5">
                                            <div className="font-semibold">
                                                {log.actorName} ({log.actorRole})
                                            </div>
                                            <span
                                                className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${log.action ===
                                                    'ADMIN_RESET_PASSWORD'
                                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                                    : 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                                    }`}
                                            >
                                                {log.action ===
                                                    'ADMIN_RESET_PASSWORD'
                                                    ? 'Reset oleh Admin'
                                                    : 'Ganti Mandiri'}
                                            </span>
                                        </td>
                                        <td className="py-2.5 px-3.5">
                                            <div className="font-mono text-[11px]">
                                                {log.ipAddress || 'Tidak terdeteksi'}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                                {
                                                    parseUserAgentSummary(
                                                        log.userAgent || ''
                                                    ).deviceName
                                                }
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}