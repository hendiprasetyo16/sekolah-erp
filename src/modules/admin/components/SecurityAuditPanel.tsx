// src/modules/admin/components/SecurityAuditPanel.tsx
import {
    useState,
    useEffect,
    useCallback,
    useMemo,
    useRef,
    type FormEvent,
} from 'react';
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
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    ChevronLeft,
    ChevronRight,
    X,
} from 'lucide-react';
import {
    securityAuditService,
    type StaffSecurityCategory,
    type StaffSecuritySummaryItem,
    type LoginAuditLogItem,
    type PasswordAuditLogItem,
} from '@/services/securityAudit.service';
import { parseUserAgentSummary } from '@/utils/deviceFingerprint';
import { cn } from '@/utils/cn';

export interface SecurityAuditPanelProps {
    schoolId?: string | null;
}

type ActiveAuditTab = 'SUMMARY' | 'LOGIN_LOGS' | 'PASSWORD_LOGS';
type SortField = 'name' | 'time';
type SortDirection = 'asc' | 'desc';

interface CachedTabData {
    summary?: StaffSecuritySummaryItem[];
    loginLogs?: LoginAuditLogItem[];
    passwordLogs?: PasswordAuditLogItem[];
}

type AuditCacheMap = Map<string, CachedTabData>;

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const idCollator = new Intl.Collator('id', {
    sensitivity: 'base',
    numeric: true,
});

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

function resolveDeviceDisplay(
    userAgent?: string | null,
    explicitDeviceName?: string | null
): string {
    if (explicitDeviceName && explicitDeviceName.trim() !== '') {
        return explicitDeviceName.trim();
    }
    if (!userAgent || !userAgent.trim()) {
        return 'Belum terdeteksi';
    }
    const parsed = parseUserAgentSummary(userAgent);
    return parsed?.deviceName?.trim() || 'Belum terdeteksi';
}

function compareNullableIsoDate(
    a: string | null,
    b: string | null,
    direction: SortDirection
): number {
    const timeA = a ? new Date(a).getTime() : Number.NaN;
    const timeB = b ? new Date(b).getTime() : Number.NaN;
    const validA = !Number.isNaN(timeA);
    const validB = !Number.isNaN(timeB);

    if (!validA && !validB) return 0;
    if (!validA) return 1;
    if (!validB) return -1;

    return direction === 'asc' ? timeA - timeB : timeB - timeA;
}

function buildPageNumbers(
    currentPage: number,
    totalPages: number
): Array<number | 'ellipsis'> {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages: Array<number | 'ellipsis'> = [1];
    const left = Math.max(2, currentPage - 1);
    const right = Math.min(totalPages - 1, currentPage + 1);

    if (left > 2) pages.push('ellipsis');
    for (let p = left; p <= right; p += 1) {
        pages.push(p);
    }
    if (right < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);

    return pages;
}

function CategoryBadge({ category }: { category: string }) {
    if (category === 'SUPER_ADMIN') {
        return (
            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/12 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 dark:text-indigo-200">
                <Shield size={10} /> Super Admin
            </span>
        );
    }
    if (category === 'ADMIN_SEKOLAH') {
        return (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                <UserCog size={10} /> Admin / Pejabat Sekolah
            </span>
        );
    }
    if (category === 'GURU') {
        return (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                <GraduationCap size={10} /> Guru / PTK
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 rounded-md border border-slate-500/30 bg-slate-500/12 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
            <Briefcase size={10} /> {category}
        </span>
    );
}

function SortIndicator({
    active,
    direction,
}: {
    active: boolean;
    direction: SortDirection;
}) {
    if (!active) {
        return <ArrowUpDown size={13} className="text-muted-foreground/60" />;
    }
    return direction === 'asc' ? (
        <ArrowUp size={13} className="text-foreground" />
    ) : (
        <ArrowDown size={13} className="text-foreground" />
    );
}

export function SecurityAuditPanel({ schoolId }: SecurityAuditPanelProps) {
    const [activeTab, setActiveTab] = useState<ActiveAuditTab>('SUMMARY');
    const [categoryFilter, setCategoryFilter] =
        useState<StaffSecurityCategory>('ALL');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [debouncedSearch, setDebouncedSearch] = useState<string>('');

    const [summaryList, setSummaryList] = useState<StaffSecuritySummaryItem[]>([]);
    const [loginLogs, setLoginLogs] = useState<LoginAuditLogItem[]>([]);
    const [passwordLogs, setPasswordLogs] = useState<PasswordAuditLogItem[]>([]);

    // Pengurutan & paginasi tabel
    const [sortField, setSortField] = useState<SortField>('name');
    const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [pageInput, setPageInput] = useState<string>('1');
    const [pageSize, setPageSize] = useState<number>(10);

    // State loading terpisah agar perpindahan tab tidak membongkar DOM (zero flicker)
    const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
    const [isFetching, setIsFetching] = useState<boolean>(false);
    const [errorText, setErrorText] = useState<string | null>(null);

    const cacheRef = useRef<AuditCacheMap | null>(null);
    const prevSchoolIdRef = useRef<string | null | undefined>(undefined);
    const hasRenderedTableRef = useRef<boolean>(false);
    const requestSeqRef = useRef<number>(0);

    // Reset cache otomatis saat schoolId berubah
    useEffect(() => {
        const normalizedSchoolId = schoolId ?? null;
        if (prevSchoolIdRef.current === undefined) {
            prevSchoolIdRef.current = normalizedSchoolId;
            return;
        }
        if (prevSchoolIdRef.current !== normalizedSchoolId) {
            prevSchoolIdRef.current = normalizedSchoolId;
            cacheRef.current?.clear();
            hasRenderedTableRef.current = false;
            setSummaryList([]);
            setLoginLogs([]);
            setPasswordLogs([]);
            setCurrentPage(1);
            setPageInput('1');
            setErrorText(null);
        }
    }, [schoolId]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [searchQuery]);

    // Reset halaman ke 1 setiap kali kriteria tampilan berubah
    useEffect(() => {
        setCurrentPage(1);
    }, [
        activeTab,
        categoryFilter,
        debouncedSearch,
        sortField,
        sortDirection,
        pageSize,
    ]);

    const handleSelectTab = useCallback(
        (tab: ActiveAuditTab) => {
            if (tab === activeTab) return;
            setActiveTab(tab);
            if (tab === 'SUMMARY') {
                setSortField('name');
                setSortDirection('asc');
            } else {
                setSortField('time');
                setSortDirection('desc');
            }
        },
        [activeTab]
    );

    const handleToggleSort = useCallback(
        (field: SortField) => {
            if (sortField === field) {
                setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            } else {
                setSortField(field);
                setSortDirection(field === 'name' ? 'asc' : 'desc');
            }
        },
        [sortField]
    );

    const loadAuditData = useCallback(
        async (forceRefresh = false) => {
            const requestId = ++requestSeqRef.current;
            const cache: AuditCacheMap =
                cacheRef.current ??
                (cacheRef.current = new Map<string, CachedTabData>());
            const cacheKey = `${schoolId ?? 'global'}::${activeTab}::${categoryFilter}::${debouncedSearch}`;
            const cached = cache.get(cacheKey);

            if (cached && !forceRefresh) {
                if (activeTab === 'SUMMARY' && cached.summary) {
                    setSummaryList(cached.summary);
                } else if (activeTab === 'LOGIN_LOGS' && cached.loginLogs) {
                    setLoginLogs(cached.loginLogs);
                } else if (activeTab === 'PASSWORD_LOGS' && cached.passwordLogs) {
                    setPasswordLogs(cached.passwordLogs);
                }
                hasRenderedTableRef.current = true;
                setIsInitialLoading(false);
            } else if (!hasRenderedTableRef.current) {
                setIsInitialLoading(true);
            }

            setIsFetching(true);
            setErrorText(null);

            try {
                if (activeTab === 'SUMMARY') {
                    const rows = await securityAuditService.getStaffSecuritySummary({
                        schoolId: schoolId ?? null,
                        category: categoryFilter,
                        search: debouncedSearch,
                    });
                    if (requestSeqRef.current !== requestId) return;
                    cache.set(cacheKey, { summary: rows });
                    setSummaryList(rows);
                } else if (activeTab === 'LOGIN_LOGS') {
                    const rows = await securityAuditService.getLoginAuditLogs({
                        schoolId: schoolId ?? null,
                        category: categoryFilter === 'ALL' ? 'INTERNAL' : categoryFilter,
                        search: debouncedSearch,
                        limit: 300,
                    });
                    if (requestSeqRef.current !== requestId) return;
                    cache.set(cacheKey, { loginLogs: rows });
                    setLoginLogs(rows);
                } else {
                    const rows = await securityAuditService.getPasswordAuditLogs({
                        schoolId: schoolId ?? null,
                        category: categoryFilter === 'ALL' ? 'INTERNAL' : categoryFilter,
                        search: debouncedSearch,
                        limit: 300,
                    });
                    if (requestSeqRef.current !== requestId) return;
                    cache.set(cacheKey, { passwordLogs: rows });
                    setPasswordLogs(rows);
                }
                hasRenderedTableRef.current = true;
            } catch (err: unknown) {
                if (requestSeqRef.current !== requestId) return;
                const msg =
                    err instanceof Error
                        ? err.message
                        : 'Gagal memuat data audit keamanan.';
                setErrorText(msg);
            } finally {
                if (requestSeqRef.current === requestId) {
                    setIsInitialLoading(false);
                    setIsFetching(false);
                }
            }
        },
        [activeTab, categoryFilter, schoolId, debouncedSearch]
    );

    useEffect(() => {
        void loadAuditData(false);
    }, [loadAuditData]);

    // Data terurut per tab
    const sortedSummaryList = useMemo(() => {
        const copy = [...summaryList];
        copy.sort((a, b) => {
            if (sortField === 'name') {
                const cmp = idCollator.compare(a.fullName || '', b.fullName || '');
                return sortDirection === 'asc' ? cmp : -cmp;
            }
            const timeCmp = compareNullableIsoDate(
                a.lastLogin,
                b.lastLogin,
                sortDirection
            );
            if (timeCmp !== 0) return timeCmp;
            return idCollator.compare(a.fullName || '', b.fullName || '');
        });
        return copy;
    }, [summaryList, sortField, sortDirection]);

    const sortedLoginLogs = useMemo(() => {
        const copy = [...loginLogs];
        copy.sort((a, b) => {
            if (sortField === 'name') {
                const cmp = idCollator.compare(a.actorName || '', b.actorName || '');
                if (cmp !== 0) return sortDirection === 'asc' ? cmp : -cmp;
                return compareNullableIsoDate(a.createdAt, b.createdAt, 'desc');
            }
            const timeCmp = compareNullableIsoDate(
                a.createdAt,
                b.createdAt,
                sortDirection
            );
            if (timeCmp !== 0) return timeCmp;
            return idCollator.compare(a.actorName || '', b.actorName || '');
        });
        return copy;
    }, [loginLogs, sortField, sortDirection]);

    const sortedPasswordLogs = useMemo(() => {
        const copy = [...passwordLogs];
        copy.sort((a, b) => {
            if (sortField === 'name') {
                const cmp = idCollator.compare(a.targetName || '', b.targetName || '');
                if (cmp !== 0) return sortDirection === 'asc' ? cmp : -cmp;
                return compareNullableIsoDate(a.createdAt, b.createdAt, 'desc');
            }
            const timeCmp = compareNullableIsoDate(
                a.createdAt,
                b.createdAt,
                sortDirection
            );
            if (timeCmp !== 0) return timeCmp;
            return idCollator.compare(a.targetName || '', b.targetName || '');
        });
        return copy;
    }, [passwordLogs, sortField, sortDirection]);

    const totalItems =
        activeTab === 'SUMMARY'
            ? sortedSummaryList.length
            : activeTab === 'LOGIN_LOGS'
                ? sortedLoginLogs.length
                : sortedPasswordLogs.length;

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const startIndex = (safeCurrentPage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalItems);

    useEffect(() => {
        if (currentPage !== safeCurrentPage) {
            setCurrentPage(safeCurrentPage);
        }
        setPageInput(String(safeCurrentPage));
    }, [currentPage, safeCurrentPage]);

    const commitManualPage = useCallback(() => {
        const parsed = Number.parseInt(pageInput.trim(), 10);
        if (Number.isNaN(parsed)) {
            setPageInput(String(safeCurrentPage));
            return;
        }
        const clamped = Math.min(Math.max(1, parsed), totalPages);
        setCurrentPage(clamped);
        setPageInput(String(clamped));
    }, [pageInput, safeCurrentPage, totalPages]);

    const handleManualPageSubmit = useCallback(
        (e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            commitManualPage();
        },
        [commitManualPage]
    );

    const paginatedSummaryList = useMemo(
        () => sortedSummaryList.slice(startIndex, endIndex),
        [sortedSummaryList, startIndex, endIndex]
    );

    const paginatedLoginLogs = useMemo(
        () => sortedLoginLogs.slice(startIndex, endIndex),
        [sortedLoginLogs, startIndex, endIndex]
    );

    const paginatedPasswordLogs = useMemo(
        () => sortedPasswordLogs.slice(startIndex, endIndex),
        [sortedPasswordLogs, startIndex, endIndex]
    );

    const pageNumbers = useMemo(
        () => buildPageNumbers(safeCurrentPage, totalPages),
        [safeCurrentPage, totalPages]
    );

    const tabItems: Array<{
        key: ActiveAuditTab;
        label: string;
        icon: typeof Shield;
    }> = [
            { key: 'SUMMARY', label: 'Ringkasan Status Akun', icon: Shield },
            { key: 'LOGIN_LOGS', label: 'Riwayat Login & IP', icon: LogIn },
            {
                key: 'PASSWORD_LOGS',
                label: 'Riwayat Ubah & Reset Password',
                icon: KeyRound,
            },
        ];

    return (
        <section
            aria-label="Audit Keamanan Akun & Aktivitas Perangkat"
            className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs"
        >
            {/* HEADER */}
            <div className="flex flex-col justify-between gap-3 border-b border-border pb-3.5 sm:flex-row sm:items-center">
                <div>
                    <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-foreground">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
                            <Shield size={15} />
                        </span>
                        <span>Audit Keamanan Akun & Aktivitas Perangkat</span>
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Pemantauan riwayat login, IP publik, perangkat terdaftar, serta
                        perubahan password Admin/Pejabat Sekolah dan Guru/PTK.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadAuditData(true)}
                    disabled={isFetching}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60 sm:self-auto"
                >
                    <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} />
                    <span>Muat Ulang</span>
                </button>
            </div>

            {/* SUB-TAB GARIS BAWAH NETRAL */}
            <div className="w-full overflow-x-auto border-b border-border">
                <div
                    role="tablist"
                    aria-label="Kategori Laporan Audit"
                    className="flex w-max items-center gap-5"
                >
                    {tabItems.map((tab) => {
                        const Icon = tab.icon;
                        const isSelected = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                role="tab"
                                aria-selected={isSelected}
                                onClick={() => handleSelectTab(tab.key)}
                                className={cn(
                                    '-mb-px inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-1 pb-2.5 pt-1 text-xs transition-colors',
                                    isSelected
                                        ? 'border-foreground font-semibold text-foreground'
                                        : 'border-transparent font-medium text-muted-foreground hover:border-border hover:text-foreground'
                                )}
                            >
                                <Icon size={13} />
                                <span>{tab.label}</span>
                                {isSelected && !isInitialLoading && (
                                    <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-muted-foreground">
                                        {totalItems}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* FILTER KATEGORI ROLE & PENCARIAN RINGKAS */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-muted/45 p-1">
                    {(
                        [
                            { key: 'ALL', label: 'Semua Internal' },
                            { key: 'ADMIN_SEKOLAH', label: 'Admin / Kepsek / Operator' },
                            { key: 'GURU', label: 'Guru / PTK' },
                            { key: 'STAF', label: 'Staf Lainnya' },
                        ] as const
                    ).map((item) => {
                        const active = categoryFilter === item.key;
                        return (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => setCategoryFilter(item.key)}
                                className={cn(
                                    'cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                                    active
                                        ? 'bg-background font-semibold text-foreground shadow-2xs ring-1 ring-border'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                {item.label}
                            </button>
                        );
                    })}
                </div>

                <div className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 focus-within:border-foreground/40 focus-within:ring-1 focus-within:ring-foreground/20 sm:w-60">
                    <Search size={13} className="shrink-0 text-muted-foreground" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        aria-label="Filter daftar audit berdasarkan nama, email, NIP, atau IP"
                        placeholder="Filter nama, email, IP..."
                        className="w-full min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Hapus kata kunci pencarian"
                            className="shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                            <X size={12} />
                        </button>
                    )}
                </div>
            </div>

            {errorText && (
                <div
                    role="alert"
                    className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/12 p-3 text-xs text-red-800 dark:text-red-200"
                >
                    <AlertTriangle size={15} className="shrink-0 text-red-600" />
                    <span>{errorText}</span>
                </div>
            )}

            {isInitialLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
                    <Loader2 size={16} className="animate-spin" />
                    <span>Memuat data audit keamanan...</span>
                </div>
            ) : (
                <>
                    <div className="relative overflow-x-auto rounded-xl border border-border">
                        <div
                            aria-hidden="true"
                            className={cn(
                                'pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 bg-foreground/40 transition-opacity duration-200',
                                isFetching ? 'opacity-100' : 'opacity-0'
                            )}
                        />

                        {activeTab === 'SUMMARY' ? (
                            <table className="w-full border-collapse text-left text-xs">
                                <thead className="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                                    <tr>
                                        <th className="w-12 px-3 py-2.5 text-center">No.</th>
                                        <th
                                            aria-sort={
                                                sortField === 'name'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-3.5 py-2.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('name')}
                                                title="Urutkan berdasarkan nama pengguna"
                                                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground/85 transition-colors hover:text-foreground"
                                            >
                                                <span>Pengguna & Kategori</span>
                                                <SortIndicator
                                                    active={sortField === 'name'}
                                                    direction={sortDirection}
                                                />
                                            </button>
                                        </th>
                                        <th
                                            aria-sort={
                                                sortField === 'time'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-3.5 py-2.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('time')}
                                                title="Urutkan berdasarkan waktu login terakhir"
                                                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground/85 transition-colors hover:text-foreground"
                                            >
                                                <span>Login Terakhir</span>
                                                <SortIndicator
                                                    active={sortField === 'time'}
                                                    direction={sortDirection}
                                                />
                                            </button>
                                        </th>
                                        <th className="px-3.5 py-2.5">IP & Perangkat Login</th>
                                        <th className="px-3.5 py-2.5">Status Password</th>
                                        <th className="px-3.5 py-2.5">HP Terdaftar</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {paginatedSummaryList.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="py-10 text-center text-muted-foreground"
                                            >
                                                Tidak ada data akun yang sesuai filter.
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedSummaryList.map((row, idx) => {
                                            const rowNumber = startIndex + idx + 1;
                                            const parsedDevice = resolveDeviceDisplay(
                                                row.lastLoginUserAgent
                                            );
                                            return (
                                                <tr key={row.userId} className="hover:bg-muted/30">
                                                    <td className="px-3 py-3 text-center font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                                                        {rowNumber}
                                                    </td>
                                                    <td className="space-y-1 px-3.5 py-3">
                                                        <div className="font-semibold text-foreground">
                                                            {row.fullName}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground">
                                                            {row.email}
                                                            {row.nip ? ` · NIP ${row.nip}` : ''}
                                                        </div>
                                                        <CategoryBadge category={row.accountCategory} />
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-3">
                                                        <div>{formatDateTime(row.lastLogin)}</div>
                                                        {row.isFirstLogin && (
                                                            <span className="mt-1 inline-block rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                                                Belum Pernah Login
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="max-w-60 px-3.5 py-3">
                                                        <div className="break-all font-mono text-[11px] font-semibold">
                                                            {row.lastLoginIp || 'Belum terdeteksi'}
                                                        </div>
                                                        <div
                                                            title={row.lastLoginUserAgent || undefined}
                                                            className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground"
                                                        >
                                                            {parsedDevice}
                                                        </div>
                                                    </td>
                                                    <td className="max-w-60 px-3.5 py-3">
                                                        <div>{formatDateTime(row.passwordChangedAt)}</div>
                                                        <div className="break-all text-[11px] text-muted-foreground">
                                                            Diubah {row.passwordChangeCount}x
                                                            {row.passwordChangedIp
                                                                ? ` · IP ${row.passwordChangedIp}`
                                                                : ''}
                                                        </div>
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-3">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                                <Smartphone size={11} />
                                                                {row.activeDeviceCount} Aktif
                                                            </span>
                                                            {row.pendingDeviceCount > 0 && (
                                                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                                                                    {row.pendingDeviceCount} Menunggu ACC
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        ) : activeTab === 'LOGIN_LOGS' ? (
                            <table className="w-full border-collapse text-left text-xs">
                                <thead className="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                                    <tr>
                                        <th className="w-12 px-3 py-2.5 text-center">No.</th>
                                        <th
                                            aria-sort={
                                                sortField === 'time'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-3.5 py-2.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('time')}
                                                title="Urutkan berdasarkan waktu login"
                                                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground/85 transition-colors hover:text-foreground"
                                            >
                                                <span>Waktu</span>
                                                <SortIndicator
                                                    active={sortField === 'time'}
                                                    direction={sortDirection}
                                                />
                                            </button>
                                        </th>
                                        <th
                                            aria-sort={
                                                sortField === 'name'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-3.5 py-2.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('name')}
                                                title="Urutkan berdasarkan nama pengguna"
                                                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground/85 transition-colors hover:text-foreground"
                                            >
                                                <span>Akun & Peran</span>
                                                <SortIndicator
                                                    active={sortField === 'name'}
                                                    direction={sortDirection}
                                                />
                                            </button>
                                        </th>
                                        <th className="px-3.5 py-2.5">Alamat IP</th>
                                        <th className="px-3.5 py-2.5">Perangkat / Browser</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {paginatedLoginLogs.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="py-10 text-center text-muted-foreground"
                                            >
                                                Belum ada riwayat log login.
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedLoginLogs.map((log, idx) => {
                                            const rowNumber = startIndex + idx + 1;
                                            const deviceLabel = resolveDeviceDisplay(
                                                log.userAgent,
                                                log.deviceName
                                            );
                                            return (
                                                <tr key={log.id} className="hover:bg-muted/30">
                                                    <td className="px-3 py-2.5 text-center font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                                                        {rowNumber}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5">
                                                        {formatDateTime(log.createdAt)}
                                                    </td>
                                                    <td className="space-y-1 px-3.5 py-2.5">
                                                        <div className="font-semibold text-foreground">
                                                            {log.actorName}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground">
                                                            {log.actorEmail}
                                                        </div>
                                                        <CategoryBadge category={log.accountCategory} />
                                                    </td>
                                                    <td className="max-w-56 break-all px-3.5 py-2.5 font-mono text-[11px]">
                                                        {log.ipAddress || 'Tidak terdeteksi'}
                                                    </td>
                                                    <td className="max-w-64 px-3.5 py-2.5">
                                                        <div
                                                            title={log.userAgent || undefined}
                                                            className="font-medium text-foreground"
                                                        >
                                                            {deviceLabel}
                                                        </div>
                                                        {log.deviceFingerprint && (
                                                            <div className="mt-0.5 break-all font-mono text-[10px] text-muted-foreground">
                                                                {log.deviceFingerprint}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        ) : (
                            <table className="w-full border-collapse text-left text-xs">
                                <thead className="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                                    <tr>
                                        <th className="w-12 px-3 py-2.5 text-center">No.</th>
                                        <th
                                            aria-sort={
                                                sortField === 'time'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-3.5 py-2.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('time')}
                                                title="Urutkan berdasarkan waktu perubahan password"
                                                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground/85 transition-colors hover:text-foreground"
                                            >
                                                <span>Waktu</span>
                                                <SortIndicator
                                                    active={sortField === 'time'}
                                                    direction={sortDirection}
                                                />
                                            </button>
                                        </th>
                                        <th
                                            aria-sort={
                                                sortField === 'name'
                                                    ? sortDirection === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                            }
                                            className="px-3.5 py-2.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('name')}
                                                title="Urutkan berdasarkan nama akun target"
                                                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground/85 transition-colors hover:text-foreground"
                                            >
                                                <span>Akun Target</span>
                                                <SortIndicator
                                                    active={sortField === 'name'}
                                                    direction={sortDirection}
                                                />
                                            </button>
                                        </th>
                                        <th className="px-3.5 py-2.5">Pelaku & Metode</th>
                                        <th className="px-3.5 py-2.5">IP & Perangkat</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {paginatedPasswordLogs.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="py-10 text-center text-muted-foreground"
                                            >
                                                Belum ada riwayat perubahan atau reset password.
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedPasswordLogs.map((log, idx) => {
                                            const rowNumber = startIndex + idx + 1;
                                            const deviceLabel = resolveDeviceDisplay(log.userAgent);
                                            return (
                                                <tr key={log.id} className="hover:bg-muted/30">
                                                    <td className="px-3 py-2.5 text-center font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                                                        {rowNumber}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5">
                                                        {formatDateTime(log.createdAt)}
                                                    </td>
                                                    <td className="space-y-1 px-3.5 py-2.5">
                                                        <div className="font-semibold text-foreground">
                                                            {log.targetName}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground">
                                                            {log.targetEmail}
                                                        </div>
                                                        <CategoryBadge category={log.targetCategory} />
                                                    </td>
                                                    <td className="px-3.5 py-2.5">
                                                        <div className="font-semibold text-foreground">
                                                            {log.actorName} ({log.actorRole})
                                                        </div>
                                                        <span
                                                            className={cn(
                                                                'mt-1 inline-block rounded px-2 py-0.5 text-[10px] font-semibold',
                                                                log.action === 'ADMIN_RESET_PASSWORD'
                                                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                                                    : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                                            )}
                                                        >
                                                            {log.action === 'ADMIN_RESET_PASSWORD'
                                                                ? 'Reset oleh Admin'
                                                                : 'Ganti Mandiri'}
                                                        </span>
                                                    </td>
                                                    <td className="max-w-60 px-3.5 py-2.5">
                                                        <div className="break-all font-mono text-[11px]">
                                                            {log.ipAddress || 'Tidak terdeteksi'}
                                                        </div>
                                                        <div
                                                            title={log.userAgent || undefined}
                                                            className="mt-0.5 text-[11px] text-muted-foreground"
                                                        >
                                                            {deviceLabel}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* KONTROL PAGINATION & LOMPAT HALAMAN MANUAL */}
                    {totalItems > 0 && (
                        <div className="flex flex-col justify-between gap-3 border-t border-border pt-3 text-xs lg:flex-row lg:items-center">
                            <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                                <span aria-live="polite">
                                    Menampilkan{' '}
                                    <strong className="font-semibold text-foreground tabular-nums">
                                        {startIndex + 1}–{endIndex}
                                    </strong>{' '}
                                    dari{' '}
                                    <strong className="font-semibold text-foreground tabular-nums">
                                        {totalItems}
                                    </strong>{' '}
                                    data
                                </span>

                                <label className="inline-flex items-center gap-1.5">
                                    <span>Baris:</span>
                                    <select
                                        value={pageSize}
                                        onChange={(e) => setPageSize(Number(e.target.value))}
                                        aria-label="Jumlah baris per halaman"
                                        className="h-7 cursor-pointer rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground focus:border-foreground/40 focus:outline-none"
                                    >
                                        {PAGE_SIZE_OPTIONS.map((size) => (
                                            <option key={size} value={size}>
                                                {size}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <nav
                                    aria-label="Navigasi halaman audit keamanan"
                                    className="flex flex-wrap items-center gap-1"
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setCurrentPage((p) => Math.max(1, p - 1))
                                        }
                                        disabled={safeCurrentPage <= 1}
                                        aria-label="Halaman sebelumnya"
                                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
                                    >
                                        <ChevronLeft size={13} />
                                        <span>Sebelumnya</span>
                                    </button>

                                    {pageNumbers.map((item, idx) =>
                                        item === 'ellipsis' ? (
                                            <span
                                                key={`ellipsis-${idx}`}
                                                className="px-1.5 text-muted-foreground"
                                            >
                                                …
                                            </span>
                                        ) : (
                                            <button
                                                key={item}
                                                type="button"
                                                onClick={() => setCurrentPage(item)}
                                                aria-current={
                                                    item === safeCurrentPage ? 'page' : undefined
                                                }
                                                className={cn(
                                                    'h-7 min-w-7 cursor-pointer rounded-md border px-2 font-mono text-xs font-medium tabular-nums transition-colors',
                                                    item === safeCurrentPage
                                                        ? 'border-foreground/25 bg-foreground font-semibold text-background'
                                                        : 'border-border bg-background text-foreground hover:bg-muted'
                                                )}
                                            >
                                                {item}
                                            </button>
                                        )
                                    )}

                                    <button
                                        type="button"
                                        onClick={() =>
                                            setCurrentPage((p) => Math.min(totalPages, p + 1))
                                        }
                                        disabled={safeCurrentPage >= totalPages}
                                        aria-label="Halaman berikutnya"
                                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
                                    >
                                        <span>Berikutnya</span>
                                        <ChevronRight size={13} />
                                    </button>
                                </nav>

                                {totalPages > 1 && (
                                    <form
                                        onSubmit={handleManualPageSubmit}
                                        className="inline-flex items-center gap-1.5 border-l border-border pl-2"
                                    >
                                        <label
                                            htmlFor="security-audit-page-jump"
                                            className="text-muted-foreground"
                                        >
                                            Hal.
                                        </label>
                                        <input
                                            id="security-audit-page-jump"
                                            type="number"
                                            inputMode="numeric"
                                            min={1}
                                            max={totalPages}
                                            value={pageInput}
                                            onChange={(e) => setPageInput(e.target.value)}
                                            onBlur={commitManualPage}
                                            aria-label="Tulis nomor halaman"
                                            className="h-7 w-14 rounded-md border border-border bg-background px-2 text-center font-mono text-xs font-semibold text-foreground tabular-nums focus:border-foreground/40 focus:outline-none"
                                        />
                                        <span className="text-muted-foreground tabular-nums">
                                            / {totalPages}
                                        </span>
                                    </form>
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}

export default SecurityAuditPanel;