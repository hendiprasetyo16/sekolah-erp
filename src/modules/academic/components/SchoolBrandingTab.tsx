// src/modules/academic/components/SchoolBrandingTab.tsx
import { useState, useEffect, useRef } from 'react';
import {
    Image as ImageIcon,
    Upload,
    Trash2,
    Save,
    Loader2,
    PenTool,
    Stamp,
    CheckCircle2,
    AlertCircle,
    Info,
    AlertTriangle,
    X,
    Calendar,
    MapPin,
    Lock,
} from 'lucide-react';
import { toast } from 'sonner';

import { supabase } from '@/services/supabase.client';
import { useAuthStore } from '@/modules/auth/store/auth.store';
import { useTranslation } from '@/hooks/useTranslation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
    formatSignerIdentityLine,
    resolveSignerIdDisplayMode,
    type SignerIdDisplayMode,
} from '@/lib/reportFormatters';

// ============================================================================
// PARAMETER YANG DAPAT DISESUAIKAN
// ============================================================================
const STORAGE_BUCKET = 'school-assets';
const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // Maksimal 2 MB
const ALLOWED_MIME_TYPES = [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/svg+xml',
];

const MIME_TO_EXT: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
};

type UploadTarget = 'logo' | 'signature' | 'stamp';

const TARGET_FILE_PREFIX: Record<UploadTarget, string> = {
    logo: 'logo-sekolah',
    signature: 'ttd-kepala-sekolah',
    stamp: 'stempel-sekolah',
};

interface SchoolBrandingRow {
    id: string;
    name: string;
    city?: string | null;
    reportCity?: string | null;
    logoUrl: string | null;
    principalName: string | null;
    principalNip: string | null;
    principalSignatureUrl: string | null;
    schoolStampUrl: string | null;
    settings?: Record<string, unknown> | null;
}

interface SemesterReportRow {
    id: string;
    schoolId: string;
    academicYearId: string | null;
    academicYearLabel: string;
    type: 'GANJIL' | 'GENAP' | string;
    startDate: string | null;
    endDate: string | null;
    isActive: boolean;
    stsReportDate: string | null;
    sasReportDate: string | null;
}

function parseSettingsObject(raw: unknown): Record<string, unknown> {
    if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
        return raw as Record<string, unknown>;
    }
    return {};
}

/**
 * Memastikan hanya pengguna dengan role ADMIN atau SUPER_ADMIN yang dapat mengubah pengaturan.
 */
function checkIsAdminOrSuperAdmin(authState: unknown): boolean {
    if (typeof authState !== 'object' || authState === null) return false;
    const state = authState as Record<string, unknown>;
    const userObj = (
        typeof state.user === 'object' && state.user !== null ? state.user : {}
    ) as Record<string, unknown>;

    const rawRoles: unknown[] = [
        state.role,
        state.activeRole,
        userObj.role,
        ...(Array.isArray(state.roles) ? state.roles : []),
        ...(Array.isArray(userObj.roles) ? userObj.roles : []),
    ];

    const normalized = rawRoles
        .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        .map((r) => r.trim().toUpperCase());

    if (normalized.length === 0) return false;
    return normalized.includes('ADMIN') || normalized.includes('SUPER_ADMIN');
}

/**
 * Memformat tanggal YYYY-MM-DD ke format titimangsa raport tanpa pergeseran zona waktu.
 */
function formatReportDatePreview(isoDate: string, isId: boolean): string {
    const trimmed = isoDate.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (!match) return '';

    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const day = Number(match[3]);

    const monthsId = [
        'Januari',
        'Februari',
        'Maret',
        'April',
        'Mei',
        'Juni',
        'Juli',
        'Agustus',
        'September',
        'Oktober',
        'November',
        'Desember',
    ];
    const monthsEn = [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
    ];

    const monthName = (isId ? monthsId : monthsEn)[monthIndex];
    if (!monthName) return trimmed;
    return `${day} ${monthName} ${year}`;
}

// ============================================================================
// HELPER PENAMAAN FOLDER & FILE STORAGE (URL-SAFE SLUG + WAKTU WIB)
// ============================================================================
function slugifyStorageSegment(raw?: string | null, fallback = 'item'): string {
    if (!raw || typeof raw !== 'string') return fallback;
    const cleaned = raw
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60)
        .replace(/-+$/g, '');
    return cleaned || fallback;
}

function formatJakartaFileTimestamp(date = new Date()): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).formatToParts(date);

    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    return `${get('year')}${get('month')}${get('day')}-${get('hour')}${get('minute')}${get('second')}`;
}

/**
 * Mengekstrak path file relatif di dalam bucket Supabase Storage dari URL publik/signed.
 * Mengembalikan null jika URL berasal dari sumber eksternal di luar bucket.
 */
function extractStoragePathFromUrl(publicUrl: string, bucketName: string): string | null {
    const cleanUrl = publicUrl.trim().split('?')[0];
    if (!cleanUrl) return null;

    const markers = [
        `/storage/v1/object/public/${bucketName}/`,
        `/storage/v1/object/sign/${bucketName}/`,
        `/storage/v1/object/authenticated/${bucketName}/`,
    ];

    for (const marker of markers) {
        const markerIndex = cleanUrl.indexOf(marker);
        if (markerIndex !== -1) {
            const rawPath = cleanUrl.slice(markerIndex + marker.length);
            return rawPath ? decodeURIComponent(rawPath) : null;
        }
    }

    return null;
}

export function SchoolBrandingTab() {
    const { locale } = useTranslation();
    const isId = locale === 'id';
    const authStore = useAuthStore();
    const { school, setSchool } = authStore;
    const schoolId = school?.id;
    const canManage = checkIsAdminOrSuperAdmin(authStore);

    // Ambil nilai awal langsung dari store global agar tampilan langsung muncul tanpa delay
    const initialSchool = school as Partial<SchoolBrandingRow> | null;
    const initialSettings = parseSettingsObject(initialSchool?.settings);

    const logoInputRef = useRef<HTMLInputElement | null>(null);
    const sigInputRef = useRef<HTMLInputElement | null>(null);
    const stampInputRef = useRef<HTMLInputElement | null>(null);

    const [isLoading, setIsLoading] = useState<boolean>(!initialSchool?.id);
    const [isSaving, setIsSaving] = useState<boolean>(false);
    const [uploadingType, setUploadingType] = useState<UploadTarget | null>(null);

    // State modal konfirmasi hapus aset modern
    const [deleteTarget, setDeleteTarget] = useState<UploadTarget | null>(null);
    const [isDeletingAsset, setIsDeletingAsset] = useState<boolean>(false);

    const [schoolName, setSchoolName] = useState<string>(initialSchool?.name ?? '');
    const [schoolCity, setSchoolCity] = useState<string>(initialSchool?.city ?? '');
    const [reportCity, setReportCity] = useState<string>(initialSchool?.reportCity ?? '');
    const [logoUrl, setLogoUrl] = useState<string>(initialSchool?.logoUrl ?? '');
    const [principalName, setPrincipalName] = useState<string>(initialSchool?.principalName ?? '');
    const [principalNip, setPrincipalNip] = useState<string>(initialSchool?.principalNip ?? '');
    const [principalNuptk, setPrincipalNuptk] = useState<string>(
        typeof initialSettings.principalNuptk === 'string' ? initialSettings.principalNuptk : ''
    );
    const [reportSignerIdMode, setReportSignerIdMode] = useState<SignerIdDisplayMode>(
        resolveSignerIdDisplayMode(initialSettings.reportSignerIdMode)
    );
    const [schoolSettings, setSchoolSettings] = useState<Record<string, unknown>>(initialSettings);
    const [principalSignatureUrl, setPrincipalSignatureUrl] = useState<string>(
        initialSchool?.principalSignatureUrl ?? ''
    );
    const [schoolStampUrl, setSchoolStampUrl] = useState<string>(
        initialSchool?.schoolStampUrl ?? ''
    );

    // State konfigurasi tanggal raport per semester
    const [semesters, setSemesters] = useState<SemesterReportRow[]>([]);
    const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
    const [stsReportDate, setStsReportDate] = useState<string>('');
    const [sasReportDate, setSasReportDate] = useState<string>('');
    const [syncExistingNotes, setSyncExistingNotes] = useState<boolean>(false);

    // Tutup modal konfirmasi saat menekan tombol Escape
    useEffect(() => {
        if (!deleteTarget) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isDeletingAsset) {
                setDeleteTarget(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [deleteTarget, isDeletingAsset]);

    // Sinkronisasi data profil sekolah & daftar semester dari database
    useEffect(() => {
        if (!schoolId) return;
        let mounted = true;

        async function fetchBrandingAndSemesters() {
            try {
                const [schoolRes, semestersRes, academicYearsRes] = await Promise.all([
                    supabase
                        .from('schools')
                        .select(
                            'id, name, city, reportCity, logoUrl, principalName, principalNip, principalSignatureUrl, schoolStampUrl, settings'
                        )
                        .eq('id', schoolId)
                        .maybeSingle(),
                    supabase
                        .from('semesters')
                        .select(
                            'id, schoolId, academicYearId, type, startDate, endDate, isActive, stsReportDate, sasReportDate'
                        )
                        .eq('schoolId', schoolId)
                        .order('startDate', { ascending: false }),
                    supabase
                        .from('academic_years')
                        .select('*')
                        .eq('schoolId', schoolId),
                ]);

                if (schoolRes.error) throw schoolRes.error;
                if (!mounted) return;

                if (schoolRes.data) {
                    const row = schoolRes.data as SchoolBrandingRow;
                    const parsedSettings = parseSettingsObject(row.settings);

                    setSchoolName(row.name ?? '');
                    setSchoolCity(row.city ?? '');
                    setReportCity(row.reportCity ?? '');
                    setLogoUrl(row.logoUrl ?? '');
                    setPrincipalName(row.principalName ?? '');
                    setPrincipalNip(row.principalNip ?? '');
                    setPrincipalNuptk(
                        typeof parsedSettings.principalNuptk === 'string'
                            ? parsedSettings.principalNuptk
                            : ''
                    );
                    setReportSignerIdMode(
                        resolveSignerIdDisplayMode(parsedSettings.reportSignerIdMode)
                    );
                    setSchoolSettings(parsedSettings);
                    setPrincipalSignatureUrl(row.principalSignatureUrl ?? '');
                    setSchoolStampUrl(row.schoolStampUrl ?? '');
                }

                // Petakan label tahun ajaran secara aman
                const ayMap = new Map<string, string>();
                if (!academicYearsRes.error && Array.isArray(academicYearsRes.data)) {
                    for (const ay of academicYearsRes.data as Record<string, unknown>[]) {
                        const ayId = typeof ay.id === 'string' ? ay.id : '';
                        const ayLabel =
                            (typeof ay.name === 'string' && ay.name.trim()) ||
                            (typeof ay.year === 'string' && ay.year.trim()) ||
                            (typeof ay.title === 'string' && ay.title.trim()) ||
                            '';
                        if (ayId && ayLabel) {
                            ayMap.set(ayId, ayLabel);
                        }
                    }
                }

                if (!semestersRes.error && Array.isArray(semestersRes.data)) {
                    const mappedSemesters: SemesterReportRow[] = (
                        semestersRes.data as Record<string, unknown>[]
                    ).map((item) => {
                        const ayId =
                            typeof item.academicYearId === 'string' ? item.academicYearId : null;
                        return {
                            id: String(item.id ?? ''),
                            schoolId: String(item.schoolId ?? schoolId),
                            academicYearId: ayId,
                            academicYearLabel: (ayId && ayMap.get(ayId)) || '',
                            type: String(item.type ?? 'GANJIL'),
                            startDate:
                                typeof item.startDate === 'string' ? item.startDate : null,
                            endDate: typeof item.endDate === 'string' ? item.endDate : null,
                            isActive: Boolean(item.isActive),
                            stsReportDate:
                                typeof item.stsReportDate === 'string'
                                    ? item.stsReportDate
                                    : null,
                            sasReportDate:
                                typeof item.sasReportDate === 'string'
                                    ? item.sasReportDate
                                    : null,
                        };
                    });

                    setSemesters(mappedSemesters);

                    const defaultSemester =
                        mappedSemesters.find((s) => s.isActive) ?? mappedSemesters[0];
                    if (defaultSemester) {
                        setSelectedSemesterId(defaultSemester.id);
                        setStsReportDate(defaultSemester.stsReportDate ?? '');
                        setSasReportDate(defaultSemester.sasReportDate ?? '');
                    }
                }
            } catch (err: unknown) {
                const msg =
                    err instanceof Error
                        ? err.message
                        : 'Gagal memuat pengaturan identitas sekolah dan tanggal raport.';
                toast.error(msg);
            } finally {
                if (mounted) setIsLoading(false);
            }
        }

        void fetchBrandingAndSemesters();
        return () => {
            mounted = false;
        };
    }, [schoolId]);

    const handleSelectSemester = (nextSemesterId: string) => {
        setSelectedSemesterId(nextSemesterId);
        setSyncExistingNotes(false);
        const found = semesters.find((s) => s.id === nextSemesterId);
        setStsReportDate(found?.stsReportDate ?? '');
        setSasReportDate(found?.sasReportDate ?? '');
    };

    /**
     * Menghapus file fisik dari bucket Supabase Storage jika URL berasal dari bucket sekolah.
     */
    const removeFileFromBucket = async (targetUrl: string): Promise<void> => {
        const storagePath = extractStoragePathFromUrl(targetUrl, STORAGE_BUCKET);
        if (!storagePath) return;

        const { error } = await supabase.storage
            .from(STORAGE_BUCKET)
            .remove([storagePath]);

        if (error) {
            throw error;
        }
    };

    const handleUploadImage = async (file: File, target: UploadTarget) => {
        if (!schoolId || !canManage) return;

        if (!ALLOWED_MIME_TYPES.includes(file.type)) {
            toast.error(
                isId
                    ? 'Format file tidak didukung. Gunakan PNG, JPG, WEBP, atau SVG.'
                    : 'Unsupported file format. Use PNG, JPG, WEBP, or SVG.'
            );
            return;
        }

        if (file.size > MAX_IMAGE_SIZE_BYTES) {
            toast.error(
                isId ? 'Ukuran gambar maksimal 2 MB.' : 'Maximum image size is 2 MB.'
            );
            return;
        }

        const previousUrlMap: Record<UploadTarget, string> = {
            logo: logoUrl,
            signature: principalSignatureUrl,
            stamp: schoolStampUrl,
        };
        const previousUrl = previousUrlMap[target];

        setUploadingType(target);
        try {
            let resolvedSchoolName = schoolName.trim() || school?.name?.trim() || '';
            if (!resolvedSchoolName) {
                const { data: schoolRow } = await supabase
                    .from('schools')
                    .select('name')
                    .eq('id', schoolId)
                    .maybeSingle();
                resolvedSchoolName = schoolRow?.name?.trim() || '';
                if (resolvedSchoolName) {
                    setSchoolName(resolvedSchoolName);
                }
            }

            const schoolFolder = slugifyStorageSegment(
                resolvedSchoolName,
                `sekolah-${schoolId.slice(0, 8).toLowerCase()}`
            );
            const ext =
                MIME_TO_EXT[file.type] ||
                file.name.split('.').pop()?.toLowerCase() ||
                'png';
            const timestamp = formatJakartaFileTimestamp();
            const shortUniqueSuffix = Math.random().toString(36).slice(2, 5);
            const fileName = `${TARGET_FILE_PREFIX[target]}_${timestamp}-${shortUniqueSuffix}.${ext}`;
            const filePath = `${schoolFolder}/${fileName}`;

            const { error: uploadError } = await supabase.storage
                .from(STORAGE_BUCKET)
                .upload(filePath, file, {
                    cacheControl: '3600',
                    upsert: false,
                    contentType: file.type,
                });

            if (uploadError) throw uploadError;

            const { data: publicUrlData } = supabase.storage
                .from(STORAGE_BUCKET)
                .getPublicUrl(filePath);

            const uploadedUrl = publicUrlData.publicUrl;

            // Bersihkan file lama di bucket jika mengganti gambar sebelumnya
            if (previousUrl && previousUrl !== uploadedUrl) {
                void removeFileFromBucket(previousUrl).catch((cleanupErr) => {
                    console.warn('[SchoolBranding] Gagal menghapus file lama di bucket:', cleanupErr);
                });
            }

            if (target === 'logo') {
                setLogoUrl(uploadedUrl);
            } else if (target === 'signature') {
                setPrincipalSignatureUrl(uploadedUrl);
            } else {
                setSchoolStampUrl(uploadedUrl);
            }

            const labelMap: Record<UploadTarget, string> = {
                logo: isId ? 'Logo sekolah' : 'School logo',
                signature: isId ? 'TTD Kepala Sekolah' : 'Principal signature',
                stamp: isId ? 'Stempel sekolah' : 'School stamp',
            };

            toast.success(
                isId
                    ? `${labelMap[target]} berhasil diunggah. Klik "Simpan Perubahan" untuk menerapkan.`
                    : `${labelMap[target]} uploaded. Click "Save Changes" to apply.`
            );
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Gagal mengunggah gambar ke server.';
            toast.error(msg);
        } finally {
            setUploadingType(null);
        }
    };

    /**
     * Eksekusi penghapusan permanen aset dari Bucket Storage, Database, dan Store Global.
     */
    const handleConfirmDeleteAsset = async () => {
        if (!schoolId || !deleteTarget || !canManage) return;

        const targetMetaMap: Record<
            UploadTarget,
            {
                url: string;
                dbColumn: 'logoUrl' | 'principalSignatureUrl' | 'schoolStampUrl';
                label: string;
            }
        > = {
            logo: {
                url: logoUrl,
                dbColumn: 'logoUrl',
                label: isId ? 'Logo sekolah' : 'School logo',
            },
            signature: {
                url: principalSignatureUrl,
                dbColumn: 'principalSignatureUrl',
                label: isId ? 'TTD Kepala Sekolah' : 'Principal signature',
            },
            stamp: {
                url: schoolStampUrl,
                dbColumn: 'schoolStampUrl',
                label: isId ? 'Stempel sekolah' : 'School stamp',
            },
        };

        const activeMeta = targetMetaMap[deleteTarget];

        setIsDeletingAsset(true);
        try {
            // 1. Hapus file fisik dari bucket Supabase Storage (jika berasal dari bucket)
            if (activeMeta.url) {
                await removeFileFromBucket(activeMeta.url);
            }

            // 2. Kosongkan kolom terkait langsung di tabel `schools` agar konsisten
            const { data, error: dbError } = await supabase
                .from('schools')
                .update({ [activeMeta.dbColumn]: null })
                .eq('id', schoolId)
                .select('*')
                .single();

            if (dbError) throw dbError;

            // 3. Perbarui state lokal dan global store
            if (deleteTarget === 'logo') {
                setLogoUrl('');
            } else if (deleteTarget === 'signature') {
                setPrincipalSignatureUrl('');
            } else {
                setSchoolStampUrl('');
            }

            if (data && school) {
                setSchool({
                    ...school,
                    ...data,
                });
            }

            toast.success(
                isId
                    ? `${activeMeta.label} berhasil dihapus permanen dari penyimpanan dan profil sekolah.`
                    : `${activeMeta.label} permanently deleted from storage and school profile.`
            );
            setDeleteTarget(null);
        } catch (err: unknown) {
            const msg =
                err instanceof Error
                    ? err.message
                    : 'Gagal menghapus file dari penyimpanan server.';
            toast.error(msg);
        } finally {
            setIsDeletingAsset(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!schoolId) return;

        if (!canManage) {
            toast.error(
                isId
                    ? 'Akses ditolak: Hanya Super Admin atau Admin Sekolah yang dapat menyimpan perubahan ini.'
                    : 'Access denied: Only Super Admin or School Admin can save these changes.'
            );
            return;
        }

        setIsSaving(true);
        try {
            const storeSettings = parseSettingsObject(
                (school as Partial<SchoolBrandingRow> | null)?.settings
            );
            const mergedSettings: Record<string, unknown> = {
                ...storeSettings,
                ...schoolSettings,
                reportSignerIdMode,
            };

            const cleanedNuptk = principalNuptk.trim();
            if (cleanedNuptk) {
                mergedSettings.principalNuptk = cleanedNuptk;
            } else {
                delete mergedSettings.principalNuptk;
            }

            const cleanedReportCity = reportCity.trim() || null;

            const payload = {
                logoUrl: logoUrl.trim() || null,
                principalName: principalName.trim() || null,
                principalNip: principalNip.trim() || null,
                principalSignatureUrl: principalSignatureUrl.trim() || null,
                schoolStampUrl: schoolStampUrl.trim() || null,
                reportCity: cleanedReportCity,
                settings: mergedSettings,
            };

            const { data, error } = await supabase
                .from('schools')
                .update(payload)
                .eq('id', schoolId)
                .select('*')
                .single();

            if (error) throw error;

            let syncedNotesCount = 0;
            if (selectedSemesterId) {
                const { data: rpcData, error: rpcError } = await supabase.rpc(
                    'set_semester_report_dates',
                    {
                        p_school_id: schoolId,
                        p_semester_id: selectedSemesterId,
                        p_sts_report_date: stsReportDate.trim() || null,
                        p_sas_report_date: sasReportDate.trim() || null,
                        p_report_city: cleanedReportCity ?? '',
                        p_sync_existing_notes: syncExistingNotes,
                    }
                );

                if (rpcError) throw rpcError;

                if (
                    rpcData &&
                    typeof rpcData === 'object' &&
                    'syncedNotesCount' in rpcData &&
                    typeof (rpcData as Record<string, unknown>).syncedNotesCount === 'number'
                ) {
                    syncedNotesCount = (rpcData as { syncedNotesCount: number }).syncedNotesCount;
                }

                setSemesters((prev) =>
                    prev.map((sem) =>
                        sem.id === selectedSemesterId
                            ? {
                                ...sem,
                                stsReportDate: stsReportDate.trim() || null,
                                sasReportDate: sasReportDate.trim() || null,
                            }
                            : sem
                    )
                );
                setSyncExistingNotes(false);
            }

            setSchoolSettings(mergedSettings);

            // Sinkronkan store global agar Logo, TTD, Stempel & Mode Raport langsung aktif di seluruh modul
            if (data && school) {
                setSchool({
                    ...school,
                    ...data,
                });
            }

            const syncSuffix =
                syncedNotesCount > 0
                    ? isId
                        ? ` (${syncedNotesCount} catatan raport siswa ikut diperbarui)`
                        : ` (${syncedNotesCount} student report notes updated)`
                    : '';

            toast.success(
                isId
                    ? `Pengaturan identitas visual, pengesahan, dan tanggal raport berhasil disimpan.${syncSuffix}`
                    : `Visual branding, validation, and report date settings saved successfully.${syncSuffix}`
            );
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.';
            toast.error(msg);
        } finally {
            setIsSaving(false);
        }
    };

    if (!schoolId) {
        return (
            <Card className="border-amber-300/60 bg-amber-50/50">
                <CardContent className="flex items-center gap-3 p-6 text-amber-900">
                    <AlertCircle className="h-5 w-5 shrink-0" />
                    <p className="text-sm">
                        {isId
                            ? 'Silakan lengkapi Profil Sekolah terlebih dahulu sebelum mengatur Logo, TTD, Stempel, dan Tanggal Raport.'
                            : 'Please complete the School Profile first before configuring Logo, Signature, Stamp, and Report Dates.'}
                    </p>
                </CardContent>
            </Card>
        );
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                <span>
                    {isId
                        ? 'Memuat pengaturan identitas visual & raport...'
                        : 'Loading branding & report settings...'}
                </span>
            </div>
        );
    }

    const previewIdentityLine = formatSignerIdentityLine(
        {
            fullName: principalName || 'Nama Kepala Sekolah',
            nip: principalNip,
            nuptk: principalNuptk,
        },
        reportSignerIdMode
    );

    const effectivePreviewCity =
        reportCity.trim() || schoolCity.trim() || (isId ? 'Kota/Kabupaten' : 'City');
    const previewDateIso = sasReportDate.trim() || stsReportDate.trim();
    const formattedPreviewDate = previewDateIso
        ? formatReportDatePreview(previewDateIso, isId)
        : isId
            ? 'Tanggal Raport'
            : 'Report Date';

    // Metadata modal konfirmasi sesuai item yang dipilih
    const deleteDialogDetails = deleteTarget
        ? {
            logo: {
                title: isId ? 'Hapus Logo Resmi Sekolah?' : 'Delete Official School Logo?',
                desc: isId
                    ? 'File logo akan dihapus permanen dari bucket penyimpanan server dan dilepas dari tampilan Kiosk, Sidebar, serta Kop Raport.'
                    : 'The logo file will be permanently deleted from server storage and removed from Kiosk, Sidebar, and Report Headers.',
                previewUrl: logoUrl,
            },
            signature: {
                title: isId ? 'Hapus TTD Kepala Sekolah?' : 'Delete Principal Signature?',
                desc: isId
                    ? 'File tanda tangan Kepala Sekolah akan dihapus permanen dari bucket penyimpanan server sehingga tidak meninggalkan file sampah.'
                    : 'The principal signature file will be permanently removed from server storage.',
                previewUrl: principalSignatureUrl,
            },
            stamp: {
                title: isId ? 'Hapus Stempel Resmi Sekolah?' : 'Delete Official School Stamp?',
                desc: isId
                    ? 'File stempel resmi sekolah akan dihapus permanen dari bucket penyimpanan server.'
                    : 'The official school stamp file will be permanently removed from server storage.',
                previewUrl: schoolStampUrl,
            },
        }[deleteTarget]
        : null;

    return (
        <>
            {!canManage && (
                <Card className="mb-6 border-amber-300/70 bg-amber-50/70 dark:border-amber-800/60 dark:bg-amber-950/30">
                    <CardContent className="flex items-center gap-3 p-4 text-amber-900 dark:text-amber-200">
                        <Lock className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <p className="text-xs leading-relaxed">
                            {isId
                                ? 'Mode Lihat Saja: Pengaturan Logo, TTD, Stempel, dan Tanggal Pembagian Raport hanya dapat diubah oleh Super Admin atau Admin Sekolah.'
                                : 'View-Only Mode: Logo, Signature, Stamp, and Report Distribution Dates can only be modified by Super Admin or School Admin.'}
                        </p>
                    </CardContent>
                </Card>
            )}

            <form onSubmit={handleSave} className="space-y-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {/* KARTU 1: LOGO SEKOLAH */}
                    <Card className="border-border bg-card shadow-sm">
                        <CardContent className="flex h-full flex-col justify-between space-y-4 p-5">
                            <div className="space-y-4">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                                            <ImageIcon className="h-4 w-4 text-emerald-600" />
                                            {isId ? '1. Logo Resmi Sekolah' : '1. Official School Logo'}
                                        </h3>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {isId
                                                ? 'Tampil pada Pemilihan Sekolah (Tenant), Sidebar, Kartu Pelajar, dan Kop Raport.'
                                                : 'Displayed on Tenant Selector, Sidebar, ID Cards, and Report Headers.'}
                                        </p>
                                    </div>
                                    {logoUrl && (
                                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            {isId ? 'Aktif' : 'Active'}
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/30 p-5">
                                    {logoUrl ? (
                                        <img
                                            src={logoUrl}
                                            alt="Logo Sekolah"
                                            className="h-24 w-24 rounded-xl border border-border bg-white object-contain p-2 shadow-xs"
                                        />
                                    ) : (
                                        <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background text-muted-foreground">
                                            <ImageIcon className="h-7 w-7 opacity-40" />
                                            <span className="mt-1 text-[10px]">
                                                {isId ? 'Belum ada logo' : 'No logo'}
                                            </span>
                                        </div>
                                    )}

                                    <input
                                        ref={logoInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        disabled={!canManage}
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) void handleUploadImage(file, 'logo');
                                            e.target.value = '';
                                        }}
                                    />

                                    <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={!canManage || uploadingType === 'logo'}
                                            onClick={() => logoInputRef.current?.click()}
                                        >
                                            {uploadingType === 'logo' ? (
                                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Upload className="mr-1.5 h-3.5 w-3.5" />
                                            )}
                                            {isId ? 'Unggah Logo' : 'Upload Logo'}
                                        </Button>

                                        {logoUrl && canManage && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                title={isId ? 'Hapus Logo' : 'Delete Logo'}
                                                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                                onClick={() => setDeleteTarget('logo')}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                                    {isId ? 'Atau Tempel URL Logo' : 'Or Paste Logo URL'}
                                </label>
                                <input
                                    type="url"
                                    disabled={!canManage}
                                    value={logoUrl}
                                    onChange={(e) => setLogoUrl(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                />
                            </div>
                        </CardContent>
                    </Card>

                    {/* KARTU 2: DATA & TTD KEPALA SEKOLAH */}
                    <Card className="border-border bg-card shadow-sm">
                        <CardContent className="flex h-full flex-col justify-between space-y-4 p-5">
                            <div className="space-y-3.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                                            <PenTool className="h-4 w-4 text-emerald-600" />
                                            {isId ? '2. TTD Kepala Sekolah' : '2. Principal Signature'}
                                        </h3>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {isId
                                                ? 'Gambar tanda tangan murni (tanpa stempel) untuk pengesahan dokumen.'
                                                : 'Pure signature image (without stamp) for official validation.'}
                                        </p>
                                    </div>
                                    {principalSignatureUrl && (
                                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            {isId ? 'Aktif' : 'Active'}
                                        </span>
                                    )}
                                </div>

                                <div className="space-y-2.5">
                                    <div>
                                        <label className="mb-1 block text-[11px] font-semibold text-foreground">
                                            {isId ? 'Nama Kepala Sekolah & Gelar' : 'Principal Name'}
                                        </label>
                                        <input
                                            type="text"
                                            disabled={!canManage}
                                            value={principalName}
                                            onChange={(e) => setPrincipalName(e.target.value)}
                                            placeholder="Drs. H. Ahmad Fauzi, M.Pd."
                                            className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block text-[11px] font-semibold text-foreground">
                                                {isId ? 'NIP Kepala Sekolah' : 'Principal NIP'}
                                            </label>
                                            <input
                                                type="text"
                                                disabled={!canManage}
                                                value={principalNip}
                                                onChange={(e) => setPrincipalNip(e.target.value)}
                                                placeholder="19750412 200003 1 004"
                                                className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11px] font-semibold text-foreground">
                                                {isId ? 'NUPTK (Opsional)' : 'NUPTK (Optional)'}
                                            </label>
                                            <input
                                                type="text"
                                                disabled={!canManage}
                                                value={principalNuptk}
                                                onChange={(e) => setPrincipalNuptk(e.target.value)}
                                                placeholder="1234567890123456"
                                                className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/30 p-4">
                                    {principalSignatureUrl ? (
                                        <div className="flex h-20 w-full max-w-44 items-center justify-center rounded-lg border border-border bg-white p-2 shadow-xs">
                                            <img
                                                src={principalSignatureUrl}
                                                alt="TTD Kepala Sekolah"
                                                className="max-h-16 max-w-full object-contain"
                                            />
                                        </div>
                                    ) : (
                                        <div className="flex h-20 w-full max-w-44 flex-col items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
                                            <PenTool className="h-5 w-5 opacity-40" />
                                            <span className="mt-1 text-[10px]">
                                                {isId ? 'Belum ada TTD' : 'No signature'}
                                            </span>
                                        </div>
                                    )}

                                    <input
                                        ref={sigInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        disabled={!canManage}
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) void handleUploadImage(file, 'signature');
                                            e.target.value = '';
                                        }}
                                    />

                                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={!canManage || uploadingType === 'signature'}
                                            onClick={() => sigInputRef.current?.click()}
                                        >
                                            {uploadingType === 'signature' ? (
                                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Upload className="mr-1.5 h-3.5 w-3.5" />
                                            )}
                                            {isId ? 'Unggah TTD' : 'Upload Signature'}
                                        </Button>

                                        {principalSignatureUrl && canManage && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                title={isId ? 'Hapus TTD' : 'Delete Signature'}
                                                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                                onClick={() => setDeleteTarget('signature')}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* KARTU 3: STEMPEL RESMI SEKOLAH (TERPISAH) */}
                    <Card className="border-border bg-card shadow-sm">
                        <CardContent className="flex h-full flex-col justify-between space-y-4 p-5">
                            <div className="space-y-4">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                                            <Stamp className="h-4 w-4 text-emerald-600" />
                                            {isId ? '3. Stempel Resmi Sekolah' : '3. Official School Stamp'}
                                        </h3>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {isId
                                                ? 'Unggah gambar stempel terpisah (PNG transparan) untuk Kartu Pelajar & Raport.'
                                                : 'Upload separate stamp image (transparent PNG) for ID Cards & Reports.'}
                                        </p>
                                    </div>
                                    {schoolStampUrl && (
                                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            {isId ? 'Aktif' : 'Active'}
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/30 p-5">
                                    {schoolStampUrl ? (
                                        <img
                                            src={schoolStampUrl}
                                            alt="Stempel Sekolah"
                                            className="h-24 w-24 rounded-xl border border-border bg-white object-contain p-2 shadow-xs"
                                        />
                                    ) : (
                                        <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background text-muted-foreground">
                                            <Stamp className="h-7 w-7 opacity-40" />
                                            <span className="mt-1 text-[10px]">
                                                {isId ? 'Belum ada stempel' : 'No stamp'}
                                            </span>
                                        </div>
                                    )}

                                    <input
                                        ref={stampInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        disabled={!canManage}
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) void handleUploadImage(file, 'stamp');
                                            e.target.value = '';
                                        }}
                                    />

                                    <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={!canManage || uploadingType === 'stamp'}
                                            onClick={() => stampInputRef.current?.click()}
                                        >
                                            {uploadingType === 'stamp' ? (
                                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Upload className="mr-1.5 h-3.5 w-3.5" />
                                            )}
                                            {isId ? 'Unggah Stempel' : 'Upload Stamp'}
                                        </Button>

                                        {schoolStampUrl && canManage && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                title={isId ? 'Hapus Stempel' : 'Delete Stamp'}
                                                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                                onClick={() => setDeleteTarget('stamp')}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                                    {isId ? 'Atau Tempel URL Stempel' : 'Or Paste Stamp URL'}
                                </label>
                                <input
                                    type="url"
                                    disabled={!canManage}
                                    value={schoolStampUrl}
                                    onChange={(e) => setSchoolStampUrl(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                />
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* KARTU 4: PENGATURAN TEMPAT & TANGGAL PEMBAGIAN RAPORT (STS & SAS) */}
                <Card className="border-border bg-card shadow-sm">
                    <CardContent className="space-y-4 p-5">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                            <div>
                                <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                                    <Calendar className="h-4 w-4 text-emerald-600" />
                                    {isId
                                        ? '4. Tempat & Tanggal Pembagian Raport (STS & SAS)'
                                        : '4. Report Card Place & Distribution Dates (Midterm & Final)'}
                                </h3>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {isId
                                        ? 'Berlaku otomatis untuk seluruh kelas dan peserta didik pada semester terpilih (kecuali diubah khusus per siswa).'
                                        : 'Automatically applies to all classes and students in the selected semester (unless overridden per student).'}
                                </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                                <Lock className="h-3 w-3" />
                                {isId ? 'Khusus Admin & Super Admin' : 'Admin & Super Admin Only'}
                            </span>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                            {/* TEMPAT TITIMANGSA RAPORT */}
                            <div>
                                <label
                                    htmlFor="report-city-input"
                                    className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-foreground"
                                >
                                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                                    {isId ? 'Tempat Titimangsa Raport' : 'Report Issue Place'}
                                </label>
                                <input
                                    id="report-city-input"
                                    type="text"
                                    disabled={!canManage}
                                    value={reportCity}
                                    onChange={(e) => setReportCity(e.target.value)}
                                    placeholder={
                                        schoolCity
                                            ? `${isId ? 'Default:' : 'Default:'} ${schoolCity}`
                                            : isId
                                                ? 'Contoh: Sleman / Kalasan'
                                                : 'e.g. Sleman'
                                    }
                                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                />
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                    {isId
                                        ? `Kosongkan untuk memakai kota profil sekolah (${schoolCity || '-'}).`
                                        : `Leave blank to use school profile city (${schoolCity || '-'}).`}
                                </p>
                            </div>

                            {/* PILIH SEMESTER / TAHUN AJARAN */}
                            <div>
                                <label
                                    htmlFor="report-semester-select"
                                    className="mb-1 block text-[11px] font-semibold text-foreground"
                                >
                                    {isId ? 'Semester & Tahun Ajaran' : 'Semester & Academic Year'}
                                </label>
                                <select
                                    id="report-semester-select"
                                    disabled={!canManage || semesters.length === 0}
                                    value={selectedSemesterId}
                                    onChange={(e) => handleSelectSemester(e.target.value)}
                                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {semesters.length === 0 ? (
                                        <option value="">
                                            {isId
                                                ? 'Belum ada data semester'
                                                : 'No semester data available'}
                                        </option>
                                    ) : (
                                        semesters.map((sem) => {
                                            const semLabel =
                                                sem.type === 'GANJIL'
                                                    ? isId
                                                        ? 'Semester Ganjil'
                                                        : 'Odd Semester'
                                                    : sem.type === 'GENAP'
                                                        ? isId
                                                            ? 'Semester Genap'
                                                            : 'Even Semester'
                                                        : sem.type;
                                            const ayPrefix = sem.academicYearLabel
                                                ? `${sem.academicYearLabel} - `
                                                : '';
                                            const activeTag = sem.isActive
                                                ? isId
                                                    ? ' (Aktif)'
                                                    : ' (Active)'
                                                : '';
                                            return (
                                                <option key={sem.id} value={sem.id}>
                                                    {`${ayPrefix}${semLabel}${activeTag}`}
                                                </option>
                                            );
                                        })
                                    )}
                                </select>
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                    {isId
                                        ? 'Otomatis memilih semester aktif saat ini.'
                                        : 'Defaults to the currently active semester.'}
                                </p>
                            </div>

                            {/* TANGGAL RAPORT STS (TENGAH SEMESTER) */}
                            <div>
                                <label
                                    htmlFor="sts-report-date"
                                    className="mb-1 block text-[11px] font-semibold text-foreground"
                                >
                                    {isId
                                        ? 'Tanggal Raport STS (Tengah Semester)'
                                        : 'Midterm Report Date (STS)'}
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        id="sts-report-date"
                                        type="date"
                                        disabled={!canManage || !selectedSemesterId}
                                        value={stsReportDate}
                                        onChange={(e) => setStsReportDate(e.target.value)}
                                        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                    />
                                    {stsReportDate && canManage && (
                                        <button
                                            type="button"
                                            title={isId ? 'Kosongkan tanggal STS' : 'Clear STS date'}
                                            onClick={() => setStsReportDate('')}
                                            className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                    {stsReportDate
                                        ? formatReportDatePreview(stsReportDate, isId)
                                        : isId
                                            ? 'Belum diatur'
                                            : 'Not set'}
                                </p>
                            </div>

                            {/* TANGGAL RAPORT SAS (AKHIR SEMESTER) */}
                            <div>
                                <label
                                    htmlFor="sas-report-date"
                                    className="mb-1 block text-[11px] font-semibold text-foreground"
                                >
                                    {isId
                                        ? 'Tanggal Raport SAS (Akhir Semester)'
                                        : 'Final Report Date (SAS)'}
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        id="sas-report-date"
                                        type="date"
                                        disabled={!canManage || !selectedSemesterId}
                                        value={sasReportDate}
                                        onChange={(e) => setSasReportDate(e.target.value)}
                                        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                    />
                                    {sasReportDate && canManage && (
                                        <button
                                            type="button"
                                            title={isId ? 'Kosongkan tanggal SAS' : 'Clear SAS date'}
                                            onClick={() => setSasReportDate('')}
                                            className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                    {sasReportDate
                                        ? formatReportDatePreview(sasReportDate, isId)
                                        : isId
                                            ? 'Belum diatur'
                                            : 'Not set'}
                                </p>
                            </div>
                        </div>

                        {selectedSemesterId && canManage && (
                            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
                                <input
                                    type="checkbox"
                                    checked={syncExistingNotes}
                                    onChange={(e) => setSyncExistingNotes(e.target.checked)}
                                    className="mt-0.5 h-3.5 w-3.5 rounded border-border accent-emerald-600"
                                />
                                <span className="text-muted-foreground">
                                    <strong className="font-semibold text-foreground">
                                        {isId
                                            ? 'Sinkronkan juga ke catatan raport siswa yang sudah tersimpan pada semester ini'
                                            : 'Also sync to existing student report notes in this semester'}
                                    </strong>{' '}
                                    {isId
                                        ? '(Centang hanya jika ingin menimpa tanggal raport siswa yang sudah terlanjur dibuat sebelumnya).'
                                        : '(Check only if you want to overwrite dates on already-created student report records).'}
                                </span>
                            </label>
                        )}
                    </CardContent>
                </Card>

                {/* PENGATURAN FORMAT NOMOR INDUK RAPORT & PRATINJAU GABUNGAN PENGESAHAN */}
                <Card className="border-border bg-card shadow-sm">
                    <CardContent className="flex flex-col justify-between gap-5 p-5 lg:flex-row lg:items-center">
                        <div className="flex-1 space-y-3">
                            <div className="flex items-start gap-2.5 text-xs text-muted-foreground">
                                <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                <div className="space-y-1">
                                    <p className="font-semibold text-foreground">
                                        {isId
                                            ? 'Aturan Nomor Induk Penandatangan Raport & Pratinjau Pengesahan'
                                            : 'Report Signer ID Format & Digital Validation Preview'}
                                    </p>
                                    <p>
                                        {isId
                                            ? 'Berlaku untuk Kepala Sekolah dan Wali Kelas di Raport. Jika tidak diubah, sistem otomatis memakai NIP (jika ada) lalu fallback ke NUPTK.'
                                            : 'Applies to Principal and Homeroom Teacher on Reports. Defaults to automatic NIP priority with NUPTK fallback.'}
                                    </p>
                                </div>
                            </div>

                            <div className="max-w-md pl-6.5">
                                <label
                                    htmlFor="report-signer-id-mode"
                                    className="mb-1 block text-[11px] font-semibold text-foreground"
                                >
                                    {isId
                                        ? 'Mode Tampilan NIP / NUPTK di Raport'
                                        : 'Report NIP / NUPTK Display Mode'}
                                </label>
                                <select
                                    id="report-signer-id-mode"
                                    disabled={!canManage}
                                    value={reportSignerIdMode}
                                    onChange={(e) =>
                                        setReportSignerIdMode(
                                            resolveSignerIdDisplayMode(e.target.value)
                                        )
                                    }
                                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:border-emerald-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    <option value="AUTO">
                                        {isId
                                            ? 'Otomatis (Default): Tampilkan NIP, jika kosong tampilkan NUPTK'
                                            : 'Automatic (Default): Show NIP, fallback to NUPTK'}
                                    </option>
                                    <option value="NIP_ONLY">
                                        {isId
                                            ? 'Hanya NIP (Tampil "NIP. -" jika non-ASN)'
                                            : 'NIP Only (Shows "NIP. -" if unavailable)'}
                                    </option>
                                    <option value="NUPTK_ONLY">
                                        {isId
                                            ? 'Prioritaskan NUPTK (Cocok untuk sekolah swasta/yayasan)'
                                            : 'NUPTK Only (Suitable for private schools)'}
                                    </option>
                                    <option value="NONE">
                                        {isId
                                            ? 'Sembunyikan baris NIP / NUPTK'
                                            : 'Hide NIP / NUPTK line'}
                                    </option>
                                </select>
                            </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-center self-center rounded-xl border border-border bg-white px-7 py-3 text-center text-slate-900 shadow-2xs">
                            <span className="text-[10px] text-slate-600">
                                {`${effectivePreviewCity}, ${formattedPreviewDate}`}
                            </span>
                            <span className="text-[11px] text-slate-600">Kepala Sekolah,</span>
                            <div className="relative my-1 flex h-16 w-44 items-center justify-center">
                                {schoolStampUrl && (
                                    <img
                                        src={schoolStampUrl}
                                        alt="Stempel"
                                        className="pointer-events-none absolute left-3 h-15 w-15 object-contain opacity-85 mix-blend-multiply"
                                    />
                                )}
                                {principalSignatureUrl ? (
                                    <img
                                        src={principalSignatureUrl}
                                        alt="TTD"
                                        className="relative z-10 h-14 max-w-36 object-contain"
                                    />
                                ) : (
                                    <span className="text-[10px] italic text-slate-400">
                                        {isId ? '(Area TTD)' : '(Signature)'}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs font-bold underline">
                                {principalName || 'Nama Kepala Sekolah'}
                            </p>
                            {previewIdentityLine && (
                                <p className="font-mono text-[10px] text-slate-600">
                                    {previewIdentityLine}
                                </p>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {canManage && (
                    <div className="flex justify-end">
                        <Button
                            type="submit"
                            disabled={isSaving || uploadingType !== null || isDeletingAsset}
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            {isSaving ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                                <Save className="mr-2 h-4 w-4" />
                            )}
                            {isId ? 'Simpan Perubahan' : 'Save Changes'}
                        </Button>
                    </div>
                )}
            </form>

            {/* MODAL KONFIRMASI MODERN HAPUS ASET BUCKET */}
            {deleteTarget && deleteDialogDetails && canManage && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs animate-in fade-in duration-150"
                    onClick={() => {
                        if (!isDeletingAsset) setDeleteTarget(null);
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-branding-modal-title"
                        className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in zoom-in-95 duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                    <AlertTriangle className="h-5 w-5" />
                                </div>
                                <div>
                                    <h3
                                        id="delete-branding-modal-title"
                                        className="text-base font-bold text-foreground"
                                    >
                                        {deleteDialogDetails.title}
                                    </h3>
                                    <span className="inline-block text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                        {isId
                                            ? 'Tindakan ini menghapus file dari bucket server'
                                            : 'This permanently deletes the file from server storage'}
                                    </span>
                                </div>
                            </div>

                            <button
                                type="button"
                                disabled={isDeletingAsset}
                                onClick={() => setDeleteTarget(null)}
                                className="rounded-lg p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
                                aria-label="Tutup dialog"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <p className="mt-3.5 text-xs leading-relaxed text-muted-foreground">
                            {deleteDialogDetails.desc}
                        </p>

                        {deleteDialogDetails.previewUrl && (
                            <div className="mt-4 flex items-center justify-center rounded-xl border border-border bg-white p-3">
                                <img
                                    src={deleteDialogDetails.previewUrl}
                                    alt="Pratinjau Aset"
                                    className="max-h-20 max-w-36 object-contain"
                                />
                            </div>
                        )}

                        <div className="mt-6 flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isDeletingAsset}
                                onClick={() => setDeleteTarget(null)}
                            >
                                {isId ? 'Batal' : 'Cancel'}
                            </Button>

                            <Button
                                type="button"
                                size="sm"
                                disabled={isDeletingAsset}
                                onClick={() => void handleConfirmDeleteAsset()}
                                className="bg-rose-600 text-white hover:bg-rose-700"
                            >
                                {isDeletingAsset ? (
                                    <>
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                        {isId ? 'Menghapus...' : 'Deleting...'}
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                        {isId ? 'Ya, Hapus Permanen' : 'Yes, Delete Permanently'}
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}