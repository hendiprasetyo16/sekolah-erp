// src/modules/teachers/pages/TeacherDetailPage.tsx
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Edit,
  Edit3,
  Loader2,
  Mail,
  Phone,
  Briefcase,
  Award,
  GraduationCap,
  Building,
  UserCheck,
  UserX,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Camera,
  Trash2,
  History,
  ShieldCheck,
  Clock,
  ZoomIn,
  X,
  Globe,
  KeyRound,
  MonitorSmartphone,
  BookOpen,
  Plus,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import {
  teacherService,
  normalizeTeacherSchoolId,
} from '../services/teacher.service';
import type {
  PhotoRetentionDays,
  TeacherPhotoHistoryItem,
  TeacherSubjectAssignmentItem,
} from '../types/teacher.types';
import { useTranslation } from '@/hooks/useTranslation';
import { usePermission } from '@/hooks/usePermission';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { useAuthStore } from '@/modules/auth/store/auth.store';
import { formatDate, formatCurrency } from '@/utils/format';
import { parseUserAgentSummary } from '@/utils/deviceFingerprint';
import { cn } from '@/utils/cn';

type DeletePhotoDialogState =
  | { type: 'ACTIVE_PHOTO' }
  | { type: 'HISTORY_ITEM'; item: TeacherPhotoHistoryItem }
  | { type: 'PURGE_EXPIRED' }
  | null;

const isHomeroomTeacherPosition = (position?: string | null): boolean => {
  if (!position) return false;
  return position.toLowerCase().includes('guru kelas');
};

/**
 * Meringkas string User-Agent mentah menjadi label perangkat / model HP yang mudah dibaca,
 * selaras dengan TeacherListPage dan SecurityAuditPanel.
 */
const resolveAuditDeviceLabel = (userAgent?: string | null): string => {
  if (!userAgent || !userAgent.trim()) return '-';
  const parsed = parseUserAgentSummary(userAgent);
  const deviceName = parsed?.deviceName?.trim();
  if (deviceName && deviceName.toLowerCase() !== 'unknown') {
    return deviceName;
  }
  return userAgent.trim();
};

async function deleteAssignmentsInBatches(ids: string[], schoolId: string) {
  const uniqueIds = Array.from(new Set(ids));
  const chunkSize = 5;
  let deletedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const results = await Promise.allSettled(
      chunk.map((assignmentId) =>
        teacherService.deleteSubjectAssignment(assignmentId, schoolId)
      )
    );
    for (const result of results) {
      if (result.status === 'fulfilled') {
        deletedCount += 1;
      } else {
        failedCount += 1;
      }
    }
  }

  return { deletedCount, failedCount };
}

/**
 * Menerjemahkan error teknis (API, Supabase, Jaringan, atau UUID tidak valid)
 * menjadi pesan yang ramah bagi pengguna.
 */
const extractFriendlyErrorMessage = (
  error: unknown,
  locale: string,
  fallbackId: string,
  fallbackEn: string
): string => {
  const isId = locale === 'id';
  const fallback = isId ? fallbackId : fallbackEn;

  if (!error) return fallback;

  if (typeof error === 'object' && error !== null) {
    const errObj = error as {
      response?: {
        data?: {
          message?: string | string[];
          error?: string;
        };
      };
      message?: string;
      details?: string;
      code?: string;
    };

    const apiMessage = errObj.response?.data?.message;
    if (Array.isArray(apiMessage) && apiMessage.length > 0) {
      return apiMessage.join(', ');
    }
    if (typeof apiMessage === 'string' && apiMessage.trim() !== '') {
      return apiMessage;
    }
    if (
      typeof errObj.response?.data?.error === 'string' &&
      errObj.response.data.error.trim() !== ''
    ) {
      return errObj.response.data.error;
    }

    if (typeof errObj.message === 'string' && errObj.message.trim() !== '') {
      const rawMsg = errObj.message;
      const lowerMsg = rawMsg.toLowerCase();

      if (lowerMsg.includes('network error') || lowerMsg.includes('failed to fetch')) {
        return isId
          ? 'Koneksi ke server gagal. Periksa jaringan internet Anda lalu coba lagi.'
          : 'Connection to server failed. Check your internet connection and try again.';
      }

      if (lowerMsg.includes('invalid input syntax for type uuid') || errObj.code === '22P02') {
        return isId
          ? 'Format tautan atau ID data guru tidak valid.'
          : 'Invalid teacher ID format in URL.';
      }

      if (lowerMsg.includes('permission denied') || lowerMsg.includes('row-level security')) {
        return isId
          ? 'Anda tidak memiliki izin untuk melihat detail data guru ini.'
          : 'You do not have permission to view this teacher record.';
      }

      return rawMsg;
    }
  }

  if (typeof error === 'string' && error.trim() !== '') {
    return error;
  }

  return fallback;
};

const formatDateTimeShort = (isoString?: string | null): string => {
  if (!isoString) return '-';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatJakartaDateTime = (isoString?: string | null): string => {
  if (!isoString) return '-';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '-';
  return (
    dt.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB'
  );
};

function InfoItem({
  label,
  value,
  fallback = '-',
}: {
  label: string;
  value?: ReactNode;
  fallback?: string;
}) {
  return (
    <div className="border-b border-border/40 py-2.5 last:border-0">
      <div className="mb-1 text-xs font-medium text-muted-foreground">{label}</div>
      <div className="wrap-break-word text-sm font-medium text-foreground">
        {value || fallback}
      </div>
    </div>
  );
}

export function TeacherDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { locale } = useTranslation();
  const { school, user: currentUser } = useAuthStore();
  const { hasPermission } = usePermission();
  const isId = locale === 'id';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [previewModalUrl, setPreviewModalUrl] = useState<string | null>(null);
  const [previewModalCaption, setPreviewModalCaption] = useState<string>('');
  const [deleteDialogState, setDeleteDialogState] = useState<DeletePhotoDialogState>(null);
  const [selectedAssignmentYearId, setSelectedAssignmentYearId] = useState<string>('');

  // Toggle visibility for subject assignment list (collapsed by default for clean layout)
  const [isAssignmentsExpanded, setIsAssignmentsExpanded] = useState(false);

  // Multi-select & CRUD state for subject assignments on this teacher
  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState<string[]>([]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);

  const [isCreateAssignmentOpen, setIsCreateAssignmentOpen] = useState(false);
  const [formSubjectId, setFormSubjectId] = useState('');
  const [formClassIds, setFormClassIds] = useState<string[]>([]);
  const [formWeeklyHours, setFormWeeklyHours] = useState('2');
  const [formIsPrimary, setFormIsPrimary] = useState<'primary' | 'secondary'>('primary');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [editingAssignment, setEditingAssignment] =
    useState<TeacherSubjectAssignmentItem | null>(null);
  const [editWeeklyHours, setEditWeeklyHours] = useState('2');
  const [editIsPrimary, setEditIsPrimary] = useState<'primary' | 'secondary'>('primary');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingAssignment, setDeletingAssignment] =
    useState<TeacherSubjectAssignmentItem | null>(null);

  // Normalisasi role Super Admin agar selaras dengan TeacherSubjectAssignmentSection
  const isSuperAdmin = useMemo(() => {
    const normalizedRole = String(currentUser?.role ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    return normalizedRole === 'super_admin';
  }, [currentUser?.role]);

  // Mengecek izin pengelolaan guru & penugasan mengajar secara terpusat
  const canManageTeachers = hasPermission('teachers', 'update') || isSuperAdmin;
  const canCreateAssignment = hasPermission('teachers', 'create') || isSuperAdmin;
  const canUpdateAssignment = hasPermission('teachers', 'update') || isSuperAdmin;
  const canDeleteAssignment = hasPermission('teachers', 'delete') || isSuperAdmin;

  const activeSchoolId = useMemo(
    () =>
      normalizeTeacherSchoolId(school?.id) ?? normalizeTeacherSchoolId(currentUser?.schoolId),
    [school?.id, currentUser?.schoolId]
  );

  // Mengecek cakupan akses profil guru bagi pengguna yang sedang login
  const teacherScope = useTeacherScope(activeSchoolId);
  const isForbiddenTeacherView =
    !teacherScope.isLoading &&
    !teacherScope.hasFullAcademicAccess &&
    (!teacherScope.teacherId || teacherScope.teacherId !== id);

  // Kamus label teks
  const dict = {
    title: isId ? 'Profil Guru & PTK' : 'Teacher Profile',
    desc: isId
      ? 'Informasi detail kepegawaian dan biodata Dapodik PTK.'
      : 'Detailed employment and Dapodik PTK information.',
    back: isId ? 'Kembali ke Data Guru' : 'Back to Teachers',
    retry: isId ? 'Muat Ulang' : 'Retry',
    editBtn: isId ? 'Edit Data' : 'Edit Data',
    tabPersonal: isId ? 'Data Pribadi' : 'Personal Info',
    tabProf: isId ? 'Kepegawaian' : 'Employment',
    tabTask: isId ? 'Tugas & Lisensi' : 'Duties & Licenses',
    tabFamily: isId ? 'Keluarga & Finansial' : 'Family & Financial',
    noData: '-',
    yes: isId ? 'Ya' : 'Yes',
    no: isId ? 'Tidak' : 'No',
  };

  // Mengambil detail data guru berdasarkan ID dari URL
  const {
    data: response,
    isLoading: isDetailLoading,
    isError,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ['teacher', id, activeSchoolId],
    queryFn: () => teacherService.getById(id!, activeSchoolId ?? undefined),
    enabled: Boolean(id) && !teacherScope.isLoading && !isForbiddenTeacherView,
    retry: false,
  });

  const teacher = response?.data;

  useEffect(() => {
    setAvatarLoadError(false);
  }, [teacher?.photoUrl]);

  // Reset state modal & pilihan saat berpindah ID guru
  useEffect(() => {
    setIsAssignmentsExpanded(false);
    setSelectedAssignmentIds([]);
    setIsBulkDeleteOpen(false);
    setIsCreateAssignmentOpen(false);
    setEditingAssignment(null);
    setDeletingAssignment(null);
  }, [id]);

  // Reset tahun ajaran terpilih jika berpindah ke profil guru di sekolah berbeda
  useEffect(() => {
    setSelectedAssignmentYearId('');
  }, [teacher?.schoolId]);

  // Reset pilihan penugasan saat tahun ajaran berganti
  useEffect(() => {
    setSelectedAssignmentIds([]);
  }, [selectedAssignmentYearId]);

  // Query opsi tahun ajaran, mata pelajaran & kelas untuk penugasan mengajar guru ini
  const {
    data: assignmentOptions,
    isLoading: isAssignmentOptionsLoading,
  } = useQuery({
    queryKey: ['teacher-assignment-options', teacher?.schoolId, selectedAssignmentYearId || null],
    queryFn: () =>
      teacherService.getAssignmentFormOptions(
        teacher!.schoolId,
        selectedAssignmentYearId || null
      ),
    enabled: Boolean(teacher?.schoolId) && !isForbiddenTeacherView,
    retry: false,
  });

  useEffect(() => {
    const resolvedId = assignmentOptions?.activeAcademicYearId ?? '';
    if (resolvedId && !selectedAssignmentYearId) {
      setSelectedAssignmentYearId(resolvedId);
    }
  }, [assignmentOptions?.activeAcademicYearId, selectedAssignmentYearId]);

  const effectiveAssignmentYearId =
    selectedAssignmentYearId || assignmentOptions?.activeAcademicYearId || '';

  // Query penugasan mata pelajaran & kelas khusus untuk guru ini pada tahun ajaran terpilih
  const {
    data: teacherAssignments = [],
    isLoading: isAssignmentsLoading,
    isError: isAssignmentsError,
    refetch: refetchAssignments,
  } = useQuery<TeacherSubjectAssignmentItem[]>({
    queryKey: [
      'teacher-subject-assignments',
      teacher?.schoolId,
      effectiveAssignmentYearId,
      teacher?.id,
    ],
    queryFn: () =>
      teacherService.listSubjectAssignments({
        schoolId: teacher!.schoolId,
        academicYearId: effectiveAssignmentYearId || null,
        teacherId: teacher!.id,
      }),
    enabled:
      Boolean(teacher?.schoolId) &&
      Boolean(teacher?.id) &&
      Boolean(effectiveAssignmentYearId) &&
      !isForbiddenTeacherView,
    retry: false,
  });

  // Bersihkan ID terpilih jika item sudah terhapus
  useEffect(() => {
    if (selectedAssignmentIds.length === 0) return;
    const validIds = new Set(teacherAssignments.map((item) => item.id));
    setSelectedAssignmentIds((prev) => {
      const next = prev.filter((itemId) => validIds.has(itemId));
      return next.length === prev.length ? prev : next;
    });
  }, [teacherAssignments, selectedAssignmentIds.length]);

  const subjectsList = assignmentOptions?.subjects ?? [];
  const classesList = assignmentOptions?.classes ?? [];
  const academicYearsList = assignmentOptions?.academicYears ?? [];

  // Kelas perwalian guru ini pada tahun ajaran aktif/terpilih
  const homeroomClasses = useMemo(() => {
    if (!teacher?.id) return [];
    return classesList.filter((cls) => cls.homeroomTeacherId === teacher.id);
  }, [classesList, teacher?.id]);

  const homeroomClassNames = useMemo(
    () => homeroomClasses.map((cls) => cls.name),
    [homeroomClasses]
  );

  const homeroomClassIds = useMemo(
    () => homeroomClasses.map((cls) => cls.id),
    [homeroomClasses]
  );

  const totalAssignedHours = useMemo(
    () => teacherAssignments.reduce((sum, item) => sum + (item.weeklyHours || 0), 0),
    [teacherAssignments]
  );

  // Map kelas yang sudah memiliki penugasan untuk guru + mapel yang dipilih di modal tambah
  const existingClassAssignmentsForForm = useMemo(() => {
    const map = new Map<string, TeacherSubjectAssignmentItem>();
    if (!formSubjectId) return map;
    for (const item of teacherAssignments) {
      if (item.subjectId === formSubjectId) {
        map.set(item.classId, item);
      }
    }
    return map;
  }, [teacherAssignments, formSubjectId]);

  // Proyeksi beban JP saat menambah penugasan baru
  const createModalHoursPreview = useMemo(() => {
    if (!teacher || formClassIds.length === 0) return null;
    const maxHours = teacher.maxHoursPerWeek || 24;
    const safeHours = Math.max(1, Math.min(40, Math.trunc(Number(formWeeklyHours) || 0)));

    let delta = 0;
    for (const cid of formClassIds) {
      const existing = existingClassAssignmentsForForm.get(cid);
      if (existing) {
        delta += safeHours - existing.weeklyHours;
      } else {
        delta += safeHours;
      }
    }

    return {
      maxHours,
      currentHours: totalAssignedHours,
      projectedHours: totalAssignedHours + delta,
    };
  }, [
    teacher,
    formClassIds,
    formWeeklyHours,
    existingClassAssignmentsForForm,
    totalAssignedHours,
  ]);

  // Proyeksi beban JP saat mengubah penugasan
  const editModalHoursPreview = useMemo(() => {
    if (!teacher || !editingAssignment) return null;
    const maxHours = teacher.maxHoursPerWeek || 24;
    const safeHours = Math.max(1, Math.min(40, Math.trunc(Number(editWeeklyHours) || 0)));
    const projectedHours =
      totalAssignedHours - editingAssignment.weeklyHours + safeHours;

    return {
      maxHours,
      currentHours: totalAssignedHours,
      projectedHours,
    };
  }, [teacher, editingAssignment, editWeeklyHours, totalAssignedHours]);

  // Selection helpers for assignment list
  const selectedIdSet = useMemo(
    () => new Set(selectedAssignmentIds),
    [selectedAssignmentIds]
  );

  const isAllAssignmentsSelected =
    teacherAssignments.length > 0 &&
    selectedAssignmentIds.length === teacherAssignments.length;
  const isSomeAssignmentsSelected =
    selectedAssignmentIds.length > 0 &&
    selectedAssignmentIds.length < teacherAssignments.length;

  const toggleSelectAllAssignments = () => {
    if (isAllAssignmentsSelected) {
      setSelectedAssignmentIds([]);
    } else {
      setSelectedAssignmentIds(teacherAssignments.map((item) => item.id));
    }
  };

  const toggleSelectAssignmentRow = (assignmentId: string) => {
    setSelectedAssignmentIds((prev) =>
      prev.includes(assignmentId)
        ? prev.filter((item) => item !== assignmentId)
        : [...prev, assignmentId]
    );
  };

  const handleToggleAssignmentsVisibility = () => {
    setIsAssignmentsExpanded((prev) => {
      const next = !prev;
      if (!next) {
        setSelectedAssignmentIds([]);
      }
      return next;
    });
  };

  // Guru pemilik profil ATAU pengelola administrasi/Super Admin berhak mengganti foto
  const isOwnProfile = Boolean(
    teacher &&
    ((currentUser?.id && teacher.userId && currentUser.id === teacher.userId) ||
      (teacherScope.teacherId && teacherScope.teacherId === teacher.id))
  );
  const canEditPhoto = canManageTeachers || isOwnProfile;

  // Query khusus SUPER_ADMIN: Audit Login & Ganti Password guru ini (hanya jika tertaut akun)
  const {
    data: teacherSecurityAudit,
    isLoading: isSecurityAuditLoading,
    isError: isSecurityAuditError,
    refetch: refetchSecurityAudit,
  } = useQuery({
    queryKey: [
      'teacher-security-audit-single',
      teacher?.id,
      teacher?.schoolId,
      teacher?.userId,
    ],
    queryFn: async () => {
      const resolvedSchoolId = teacher?.schoolId ?? activeSchoolId ?? null;
      const primaryRes = await teacherService.getTeacherSecurityAuditList({
        schoolId: resolvedSchoolId,
        search: teacher?.fullName,
      });
      const matchedPrimary = primaryRes.data.find(
        (item) => item.teacherId === teacher?.id
      );
      if (matchedPrimary) return matchedPrimary;

      // Fallback tanpa filter nama jika nama di tabel users & teachers berbeda (misal gelar akademik)
      if (teacher?.fullName) {
        const fallbackRes = await teacherService.getTeacherSecurityAuditList({
          schoolId: resolvedSchoolId,
        });
        return (
          fallbackRes.data.find((item) => item.teacherId === teacher?.id) ?? null
        );
      }

      return null;
    },
    enabled: isSuperAdmin && Boolean(teacher?.id) && Boolean(teacher?.userId),
    retry: false,
  });

  // Query khusus SUPER_ADMIN: Konfigurasi masa simpan histori foto sekolah
  const { data: retentionDays = 30, isLoading: isRetentionLoading } = useQuery({
    queryKey: ['teacher-photo-retention', teacher?.schoolId],
    queryFn: () => teacherService.getPhotoRetentionDays(teacher!.schoolId),
    enabled: isSuperAdmin && Boolean(teacher?.schoolId),
    retry: false,
  });

  // Query khusus SUPER_ADMIN: Daftar histori foto lama guru ini
  const {
    data: historyResponse,
    isLoading: isHistoryLoading,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['teacher-photo-history', teacher?.id, teacher?.schoolId],
    queryFn: () => teacherService.getPhotoHistory(teacher!.id, teacher!.schoolId),
    enabled: isSuperAdmin && Boolean(teacher?.id),
    retry: false,
  });

  const photoHistory = historyResponse?.data ?? [];

  // Mutasi unggah & simpan foto profil baru
  const uploadPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!teacher) throw new Error('Data guru tidak tersedia.');
      return teacherService.uploadAndSaveTeacherPhoto({
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        file,
        linkedUserId: teacher.userId,
        schoolName: school?.id === teacher.schoolId ? school?.name : undefined,
        teacherName: teacher.fullName,
      });
    },
    onSuccess: (res) => {
      setAvatarLoadError(false);
      queryClient.invalidateQueries({ queryKey: ['teacher', id] });
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
      queryClient.invalidateQueries({ queryKey: ['users-list'] });
      if (isSuperAdmin && teacher?.id) {
        queryClient.invalidateQueries({ queryKey: ['teacher-photo-history', teacher.id] });
      }
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal memperbarui foto profil guru.',
        'Failed to update teacher profile photo.'
      );
      toast.error(msg, { duration: 5000 });
    },
  });

  // Mutasi hapus foto profil aktif (otomatis masuk ke histori)
  const removePhotoMutation = useMutation({
    mutationFn: async () => {
      if (!teacher) throw new Error('Data guru tidak tersedia.');
      return teacherService.updateTeacherPhoto(teacher.id, null, teacher.userId);
    },
    onSuccess: (res) => {
      setAvatarLoadError(false);
      setDeleteDialogState(null);
      queryClient.invalidateQueries({ queryKey: ['teacher', id] });
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
      queryClient.invalidateQueries({ queryKey: ['users-list'] });
      if (isSuperAdmin && teacher?.id) {
        queryClient.invalidateQueries({ queryKey: ['teacher-photo-history', teacher.id] });
      }
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal menghapus foto profil aktif.',
        'Failed to remove active profile photo.'
      );
      toast.error(msg, { duration: 5000 });
    },
  });

  // Mutasi khusus SUPER_ADMIN: Ubah masa simpan histori (7 / 14 / 30 hari)
  const retentionMutation = useMutation({
    mutationFn: async (days: PhotoRetentionDays) => {
      if (!teacher) throw new Error('Data sekolah tidak ditemukan.');
      return teacherService.setPhotoRetentionDays(teacher.schoolId, days);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({
        queryKey: ['teacher-photo-retention', teacher?.schoolId],
      });
      queryClient.invalidateQueries({
        queryKey: ['teacher-photo-history', teacher?.id],
      });
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal mengubah pengaturan retensi foto.',
        'Failed to update photo retention setting.'
      );
      toast.error(msg);
    },
  });

  // Mutasi khusus SUPER_ADMIN: Hapus satu histori foto permanen
  const deleteHistoryItemMutation = useMutation({
    mutationFn: (item: TeacherPhotoHistoryItem) =>
      teacherService.deletePhotoHistoryItem(item),
    onSuccess: (res) => {
      setDeleteDialogState(null);
      queryClient.invalidateQueries({
        queryKey: ['teacher-photo-history', teacher?.id],
      });
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal menghapus arsip foto lama.',
        'Failed to delete archived photo.'
      );
      toast.error(msg);
    },
  });

  // Mutasi khusus SUPER_ADMIN: Bersihkan seluruh histori kedaluwarsa pada sekolah ini
  const purgeExpiredMutation = useMutation({
    mutationFn: () => teacherService.purgeExpiredPhotoHistory(teacher?.schoolId),
    onSuccess: (res) => {
      setDeleteDialogState(null);
      queryClient.invalidateQueries({
        queryKey: ['teacher-photo-history', teacher?.id],
      });
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal membersihkan arsip foto kedaluwarsa.',
        'Failed to purge expired photo history.'
      );
      toast.error(msg);
    },
  });

  // Mutasi penugasan mata pelajaran untuk guru ini (tersinkron dengan TeacherSubjectAssignmentSection)
  const createAssignmentMutation = useMutation({
    mutationFn: async () => {
      if (!teacher?.schoolId || !teacher?.id) {
        throw new Error(
          isId ? 'Data guru tidak valid.' : 'Invalid teacher record.'
        );
      }
      if (!effectiveAssignmentYearId) {
        throw new Error(
          isId ? 'Tahun ajaran belum dipilih.' : 'Academic year is not selected.'
        );
      }
      if (!formSubjectId) {
        throw new Error(
          isId
            ? 'Pilih mata pelajaran terlebih dahulu.'
            : 'Please select a subject first.'
        );
      }
      if (formClassIds.length === 0) {
        throw new Error(
          isId
            ? 'Pilih minimal satu kelas / rombel tujuan.'
            : 'Select at least one target class.'
        );
      }
      const parsedHours = Math.trunc(Number(formWeeklyHours));
      if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 40) {
        throw new Error(
          isId
            ? 'Jam pelajaran per minggu harus antara 1 hingga 40 JP.'
            : 'Weekly teaching hours must be between 1 and 40 JP.'
        );
      }

      return teacherService.assignSubjectToClasses({
        schoolId: teacher.schoolId,
        academicYearId: effectiveAssignmentYearId,
        teacherId: teacher.id,
        subjectId: formSubjectId,
        classIds: formClassIds,
        weeklyHours: parsedHours,
        isPrimary: formIsPrimary === 'primary',
        notes: formNotes.trim() || null,
      });
    },
    onSuccess: (res) => {
      setFormError(null);
      setIsCreateAssignmentOpen(false);
      setIsAssignmentsExpanded(true);
      if (teacher?.schoolId) {
        queryClient.invalidateQueries({
          queryKey: ['teacher-subject-assignments', teacher.schoolId],
        });
      }
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal menyimpan penugasan mata pelajaran.',
        'Failed to save subject assignment.'
      );
      setFormError(msg);
      toast.error(msg);
    },
  });

  const updateAssignmentMutation = useMutation({
    mutationFn: async () => {
      if (!teacher?.schoolId || !editingAssignment) {
        throw new Error(
          isId ? 'Data penugasan tidak valid.' : 'Invalid assignment record.'
        );
      }
      const parsedHours = Math.trunc(Number(editWeeklyHours));
      if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 40) {
        throw new Error(
          isId
            ? 'Jam pelajaran per minggu harus antara 1 hingga 40 JP.'
            : 'Weekly teaching hours must be between 1 and 40 JP.'
        );
      }

      return teacherService.updateSubjectAssignment(
        editingAssignment.id,
        teacher.schoolId,
        {
          weeklyHours: parsedHours,
          isPrimary: editIsPrimary === 'primary',
          notes: editNotes.trim() || null,
        }
      );
    },
    onSuccess: (res) => {
      setEditError(null);
      setEditingAssignment(null);
      if (teacher?.schoolId) {
        queryClient.invalidateQueries({
          queryKey: ['teacher-subject-assignments', teacher.schoolId],
        });
      }
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal memperbarui penugasan mengajar.',
        'Failed to update teaching assignment.'
      );
      setEditError(msg);
      toast.error(msg);
    },
  });

  const deleteAssignmentMutation = useMutation({
    mutationFn: async () => {
      if (!teacher?.schoolId || !deletingAssignment) {
        throw new Error(
          isId ? 'Data penugasan tidak valid.' : 'Invalid assignment record.'
        );
      }
      return teacherService.deleteSubjectAssignment(
        deletingAssignment.id,
        teacher.schoolId
      );
    },
    onSuccess: (res) => {
      const deletedId = deletingAssignment?.id;
      setDeletingAssignment(null);
      if (deletedId) {
        setSelectedAssignmentIds((prev) => prev.filter((itemId) => itemId !== deletedId));
      }
      if (teacher?.schoolId) {
        queryClient.invalidateQueries({
          queryKey: ['teacher-subject-assignments', teacher.schoolId],
        });
      }
      toast.success(res.message);
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal menghapus penugasan mata pelajaran.',
        'Failed to delete subject assignment.'
      );
      setDeletingAssignment(null);
      toast.error(msg);
    },
  });

  const bulkDeleteAssignmentsMutation = useMutation({
    mutationFn: async () => {
      if (!teacher?.schoolId) {
        throw new Error(
          isId ? 'Data sekolah tidak valid.' : 'Invalid school record.'
        );
      }
      if (selectedAssignmentIds.length === 0) {
        throw new Error(
          isId
            ? 'Tidak ada penugasan yang dipilih.'
            : 'No assignments selected.'
        );
      }
      return deleteAssignmentsInBatches(selectedAssignmentIds, teacher.schoolId);
    },
    onSuccess: ({ deletedCount, failedCount }) => {
      setIsBulkDeleteOpen(false);
      setSelectedAssignmentIds([]);
      if (teacher?.schoolId) {
        queryClient.invalidateQueries({
          queryKey: ['teacher-subject-assignments', teacher.schoolId],
        });
      }

      if (failedCount === 0) {
        toast.success(
          isId
            ? `${deletedCount} penugasan mengajar berhasil dihapus.`
            : `${deletedCount} teaching assignment(s) removed.`
        );
      } else {
        toast.warning(
          isId
            ? `${deletedCount} penugasan dihapus, ${failedCount} gagal dihapus.`
            : `${deletedCount} removed, ${failedCount} failed.`
        );
      }
    },
    onError: (err: unknown) => {
      const msg = extractFriendlyErrorMessage(
        err,
        locale,
        'Gagal menghapus penugasan terpilih.',
        'Failed to delete selected assignments.'
      );
      setIsBulkDeleteOpen(false);
      toast.error(msg);
    },
  });

  const isDeleteConfirmPending =
    removePhotoMutation.isPending ||
    deleteHistoryItemMutation.isPending ||
    purgeExpiredMutation.isPending;

  const isAssignmentMutationPending =
    createAssignmentMutation.isPending ||
    updateAssignmentMutation.isPending ||
    deleteAssignmentMutation.isPending ||
    bulkDeleteAssignmentsMutation.isPending;

  // Tutup modal via tombol Escape saat tidak sedang memproses mutasi
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewModalUrl) {
        setPreviewModalUrl(null);
        return;
      }
      if (deleteDialogState && !isDeleteConfirmPending) {
        setDeleteDialogState(null);
        return;
      }
      if (!isAssignmentMutationPending) {
        if (isBulkDeleteOpen) {
          setIsBulkDeleteOpen(false);
        } else if (deletingAssignment) {
          setDeletingAssignment(null);
        } else if (editingAssignment) {
          setEditingAssignment(null);
        } else if (isCreateAssignmentOpen) {
          setIsCreateAssignmentOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    previewModalUrl,
    deleteDialogState,
    isDeleteConfirmPending,
    isAssignmentMutationPending,
    isBulkDeleteOpen,
    deletingAssignment,
    editingAssignment,
    isCreateAssignmentOpen,
  ]);

  const handlePhotoFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    uploadPhotoMutation.mutate(file);
  };

  const handleConfirmDeleteDialog = () => {
    if (!deleteDialogState || isDeleteConfirmPending) return;
    if (deleteDialogState.type === 'ACTIVE_PHOTO') {
      removePhotoMutation.mutate();
    } else if (deleteDialogState.type === 'HISTORY_ITEM') {
      deleteHistoryItemMutation.mutate(deleteDialogState.item);
    } else if (deleteDialogState.type === 'PURGE_EXPIRED') {
      purgeExpiredMutation.mutate();
    }
  };

  const openCreateAssignmentModal = () => {
    const shouldAutoSelectHomeroom = isHomeroomTeacherPosition(teacher?.position);
    setFormSubjectId('');
    setFormClassIds(shouldAutoSelectHomeroom ? homeroomClassIds : []);
    setFormWeeklyHours('2');
    setFormIsPrimary('primary');
    setFormNotes('');
    setFormError(null);
    setIsCreateAssignmentOpen(true);
  };

  const toggleFormClass = (classId: string) => {
    setFormClassIds((prev) =>
      prev.includes(classId) ? prev.filter((cid) => cid !== classId) : [...prev, classId]
    );
  };

  const openEditAssignmentModal = (item: TeacherSubjectAssignmentItem) => {
    setEditingAssignment(item);
    setEditWeeklyHours(String(item.weeklyHours));
    setEditIsPrimary(item.isPrimary ? 'primary' : 'secondary');
    setEditNotes(item.notes ?? '');
    setEditError(null);
  };

  const isPhotoBusy = uploadPhotoMutation.isPending || removePhotoMutation.isPending;

  // Tampilan saat data atau hak akses sedang dimuat
  if (teacherScope.isLoading || isDetailLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  // Blokir akses jika akun guru biasa mencoba membuka profil guru lain lewat URL
  if (isForbiddenTeacherView) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3 p-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-foreground">
          {isId ? 'Akses Profil Dibatasi' : 'Profile Access Restricted'}
        </h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {isId
            ? 'Anda hanya diperbolehkan melihat biodata kepegawaian milik Anda sendiri.'
            : 'You are only permitted to view your own employment profile.'}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {teacherScope.teacherId && (
            <Button
              type="button"
              className="bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={() => navigate(`/teachers/${teacherScope.teacherId}`, { replace: true })}
            >
              {isId ? 'Buka Profil Saya' : 'Open My Profile'}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => navigate('/teachers')}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {dict.back}
          </Button>
        </div>
      </div>
    );
  }

  // Tampilan jika data tidak ditemukan atau gagal dimuat
  if (!id || isError || !teacher) {
    const errorDescription = !id
      ? isId
        ? 'ID guru tidak ditemukan pada alamat halaman.'
        : 'Teacher ID is missing from the page URL.'
      : extractFriendlyErrorMessage(
        queryError,
        locale,
        'Data guru tidak ditemukan atau terjadi gangguan saat mengambil data dari server.',
        'Teacher record not found or an error occurred while fetching data from the server.'
      );

    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3 p-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-400">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-foreground">
          {isId ? 'Gagal Memuat Profil Guru' : 'Failed to Load Teacher Profile'}
        </h2>
        <p className="max-w-md text-sm text-muted-foreground">{errorDescription}</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {Boolean(id) && isError && (
            <Button type="button" variant="outline" onClick={() => refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              {dict.retry}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => navigate('/teachers')}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {dict.back}
          </Button>
        </div>
      </div>
    );
  }

  const getInitials = (name?: string | null) =>
    (name || '?').trim().charAt(0).toUpperCase() || '?';

  const hasValidPhoto = Boolean(teacher.photoUrl && !avatarLoadError);
  const expiredHistoryCount = photoHistory.filter(
    (item) => new Date(item.expiresAt).getTime() <= Date.now()
  ).length;

  const maxWeeklyHours = teacher.maxHoursPerWeek || 24;
  const workloadRatio = maxWeeklyHours > 0 ? totalAssignedHours / maxWeeklyHours : 0;
  const isWorkloadOver = totalAssignedHours > maxWeeklyHours;
  const isWorkloadNearLimit = !isWorkloadOver && workloadRatio >= 0.85;
  const workloadBarWidth = Math.min(100, Math.round(workloadRatio * 100));

  const resolvedAuditDeviceLabel = resolveAuditDeviceLabel(
    teacherSecurityAudit?.lastLoginUserAgent
  );

  // Warna lencana status kepegawaian
  const statusColorMap: Record<string, string> = {
    PNS: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    CPNS: 'bg-blue-100 text-blue-800 border-blue-200 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300',
    PPPK: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:border-cyan-500/30 dark:bg-cyan-500/15 dark:text-cyan-300',
    HONORER: 'bg-orange-100 text-orange-800 border-orange-200 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300',
    GTY: 'bg-purple-100 text-purple-800 border-purple-200 dark:border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-300',
    GTT: 'bg-gray-100 text-gray-800 border-gray-200 dark:border-border dark:bg-muted dark:text-muted-foreground',
  };

  const normalizedStatus = teacher.status?.toUpperCase();
  const normalizedGender = teacher.gender?.toUpperCase();

  const genderText =
    normalizedGender === 'L'
      ? isId
        ? 'Laki-laki'
        : 'Male'
      : normalizedGender === 'P'
        ? isId
          ? 'Perempuan'
          : 'Female'
        : dict.noData;

  const rtRwText =
    teacher.rt || teacher.rw
      ? `RT ${teacher.rt || '-'} / RW ${teacher.rw || '-'}`
      : dict.noData;

  const fullAddressParts = [
    teacher.address,
    teacher.dusun ? `Dusun ${teacher.dusun}` : null,
    teacher.rt || teacher.rw ? `RT ${teacher.rt || '-'}/RW ${teacher.rw || '-'}` : null,
    teacher.kelurahan,
    teacher.kecamatan,
    teacher.city,
    teacher.province,
    teacher.postalCode,
  ].filter(Boolean);

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* ================= DIALOG KONFIRMASI HAPUS FOTO MODERN ================= */}
      {deleteDialogState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-photo-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!isDeleteConfirmPending) setDeleteDialogState(null);
          }}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Dialog */}
            <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 pt-5 pb-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="delete-photo-dialog-title"
                    className="text-base font-semibold leading-snug text-foreground"
                  >
                    {deleteDialogState.type === 'ACTIVE_PHOTO'
                      ? isId
                        ? 'Hapus Foto Profil Aktif?'
                        : 'Remove Active Profile Photo?'
                      : deleteDialogState.type === 'HISTORY_ITEM'
                        ? isId
                          ? 'Hapus Permanen Arsip Foto?'
                          : 'Permanently Delete Archived Photo?'
                        : isId
                          ? 'Bersihkan Arsip Foto Kedaluwarsa?'
                          : 'Purge Expired Archived Photos?'}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {isId
                      ? 'Konfirmasi tindakan administrasi foto PTK'
                      : 'Confirm teacher photo administration action'}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isDeleteConfirmPending}
                onClick={() => setDeleteDialogState(null)}
                aria-label={isId ? 'Tutup dialog' : 'Close dialog'}
                className="h-8 w-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Konten Dialog */}
            <div className="space-y-4 px-5 py-4 text-sm">
              {deleteDialogState.type === 'ACTIVE_PHOTO' && (
                <>
                  <div className="flex items-center gap-3.5 rounded-xl border border-border/70 bg-muted/40 p-3">
                    {hasValidPhoto ? (
                      <img
                        src={teacher.photoUrl!}
                        alt={teacher.fullName}
                        className="h-14 w-14 shrink-0 rounded-full border-2 border-border object-cover shadow-xs"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-lg font-bold text-white">
                        {getInitials(teacher.fullName)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{teacher.fullName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {teacher.position || 'Guru'} {teacher.nip ? `• NIP ${teacher.nip}` : ''}
                      </p>
                      <Badge
                        variant="outline"
                        className="mt-1.5 border-rose-200 bg-rose-50 text-[11px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                      >
                        {isId ? 'Foto Profil Saat Ini' : 'Current Profile Photo'}
                      </Badge>
                    </div>
                  </div>

                  <p className="leading-relaxed text-muted-foreground">
                    {isId
                      ? 'Foto profil aktif akan dihapus dari tampilan biodata guru dan akun login terkait.'
                      : 'The active profile photo will be removed from the teacher profile and linked login account.'}
                  </p>

                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
                    {isId
                      ? `Sesuai kebijakan retensi sekolah (${retentionDays} hari), foto ini otomatis dipindahkan ke Arsip Histori Foto Super Admin sebelum dihapus permanen.`
                      : `Per school retention policy (${retentionDays} days), this photo will be moved to the Super Admin Photo Archive before permanent deletion.`}
                  </div>
                </>
              )}

              {deleteDialogState.type === 'HISTORY_ITEM' && (
                <>
                  <div className="flex items-center gap-3.5 rounded-xl border border-border/70 bg-muted/40 p-3">
                    <img
                      src={deleteDialogState.item.photoUrl}
                      alt="Arsip foto"
                      className="h-16 w-16 shrink-0 rounded-xl border border-border object-cover shadow-xs"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate font-semibold text-foreground">{teacher.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {isId ? 'Diganti pada:' : 'Replaced at:'}{' '}
                        <span className="font-medium text-foreground">
                          {formatDateTimeShort(deleteDialogState.item.replacedAt)}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isId ? 'Jadwal hapus otomatis:' : 'Auto-purge:'}{' '}
                        <span className="font-medium text-foreground">
                          {formatDateTimeShort(deleteDialogState.item.expiresAt)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs leading-relaxed text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                    <span className="font-semibold">
                      {isId ? 'Peringatan Penghapusan Permanen: ' : 'Permanent Deletion Warning: '}
                    </span>
                    {isId
                      ? 'File foto ini akan dihapus secara permanen dari penyimpanan server maupun catatan histori dan tidak dapat dipulihkan kembali.'
                      : 'This photo file will be permanently erased from server storage and history logs and cannot be recovered.'}
                  </div>
                </>
              )}

              {deleteDialogState.type === 'PURGE_EXPIRED' && (
                <>
                  <p className="leading-relaxed text-muted-foreground">
                    {isId
                      ? 'Sistem akan menghapus secara permanen seluruh arsip foto lama di sekolah ini yang telah melewati masa retensi.'
                      : 'The system will permanently remove all archived photos in this school that have passed their retention period.'}
                  </p>

                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
                    {isId
                      ? `Masa retensi aktif sekolah: ${retentionDays} hari${expiredHistoryCount > 0 ? ` (${expiredHistoryCount} arsip kedaluwarsa terdeteksi pada guru ini)` : ''}. Tindakan ini tidak dapat dibatalkan.`
                      : `Active school retention: ${retentionDays} days${expiredHistoryCount > 0 ? ` (${expiredHistoryCount} expired item(s) detected for this teacher)` : ''}. This action cannot be undone.`}
                  </div>
                </>
              )}
            </div>

            {/* Footer Aksi Dialog */}
            <div className="flex flex-col-reverse gap-2 border-t border-border/60 bg-muted/25 px-5 py-3.5 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleteConfirmPending}
                onClick={() => setDeleteDialogState(null)}
                className="w-full sm:w-auto"
              >
                {isId ? 'Batal' : 'Cancel'}
              </Button>
              <Button
                type="button"
                disabled={isDeleteConfirmPending}
                onClick={handleConfirmDeleteDialog}
                className="w-full bg-rose-600 text-white shadow-xs hover:bg-rose-700 sm:w-auto"
              >
                {isDeleteConfirmPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {isId ? 'Menghapus...' : 'Deleting...'}
                  </>
                ) : (
                  <>
                    <Trash2 className="mr-2 h-4 w-4" />
                    {deleteDialogState.type === 'ACTIVE_PHOTO'
                      ? isId
                        ? 'Ya, Hapus Foto'
                        : 'Yes, Remove Photo'
                      : deleteDialogState.type === 'HISTORY_ITEM'
                        ? isId
                          ? 'Ya, Hapus Permanen'
                          : 'Yes, Delete Permanently'
                        : isId
                          ? 'Ya, Bersihkan Sekarang'
                          : 'Yes, Purge Now'}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL PRATINJAU FOTO ================= */}
      {previewModalUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewModalCaption || (isId ? 'Pratinjau foto' : 'Photo preview')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewModalUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-lg overflow-hidden rounded-2xl border border-border bg-card p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <span className="truncate text-xs font-medium text-muted-foreground">
                {previewModalCaption}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={isId ? 'Tutup pratinjau' : 'Close preview'}
                onClick={() => setPreviewModalUrl(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <img
              src={previewModalUrl}
              alt={previewModalCaption}
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* ================= MODAL: TAMBAH PENUGASAN MULTI-KELAS UNTUK GURU INI ================= */}
      {isCreateAssignmentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-detail-create-assignment-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => {
            if (!createAssignmentMutation.isPending) setIsCreateAssignmentOpen(false);
          }}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div>
                <h3
                  id="modal-detail-create-assignment-title"
                  className="text-lg font-semibold"
                >
                  {isId
                    ? 'Tambah Penugasan Mata Pelajaran'
                    : 'Assign Subject to Classes'}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {isId ? (
                    <>
                      Guru pengampu:{' '}
                      <strong className="text-foreground">{teacher.fullName}</strong> • Centang
                      satu atau beberapa rombel tujuan sekaligus.
                    </>
                  ) : (
                    <>
                      Teacher:{' '}
                      <strong className="text-foreground">{teacher.fullName}</strong> • Check one
                      or more target classes at once.
                    </>
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={createAssignmentMutation.isPending}
                onClick={() => setIsCreateAssignmentOpen(false)}
                aria-label={isId ? 'Tutup dialog' : 'Close dialog'}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createAssignmentMutation.mutate();
              }}
              className="mt-5 space-y-4"
            >
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                >
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  {isId ? 'Mata Pelajaran' : 'Subject'}{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <Select value={formSubjectId || undefined} onValueChange={setFormSubjectId}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        isId
                          ? '-- Pilih Mata Pelajaran --'
                          : '-- Select Subject --'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {subjectsList.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.code ? `[${s.code}] ${s.name}` : s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Multi-class checkbox selector */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {isId ? 'Kelas / Rombel Tujuan' : 'Target Classes'}{' '}
                    <span className="text-rose-600">*</span> ({formClassIds.length}{' '}
                    {isId ? 'dipilih' : 'selected'})
                  </span>
                  {classesList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {homeroomClassIds.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setFormClassIds(homeroomClassIds)}
                            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                          >
                            {isId
                              ? `Kelas Perwalian (${homeroomClassIds.length})`
                              : `Homeroom (${homeroomClassIds.length})`}
                          </button>
                          <span className="text-muted-foreground">|</span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setFormClassIds(classesList.map((c) => c.id))}
                        className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                      >
                        {isId ? 'Pilih Semua' : 'Select All'}
                      </button>
                      <span className="text-muted-foreground">|</span>
                      <button
                        type="button"
                        onClick={() => setFormClassIds([])}
                        className="text-muted-foreground hover:underline"
                      >
                        {isId ? 'Kosongkan' : 'Clear'}
                      </button>
                    </div>
                  )}
                </div>

                {classesList.length === 0 ? (
                  <p className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    {isId
                      ? 'Belum ada data kelas aktif pada tahun ajaran yang dipilih.'
                      : 'No active classes found for the selected academic year.'}
                  </p>
                ) : (
                  <div className="mt-2 grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-2">
                    {classesList.map((cls) => {
                      const checked = formClassIds.includes(cls.id);
                      const existing = existingClassAssignmentsForForm.get(cls.id);
                      const isTeacherHomeroom = cls.homeroomTeacherId === teacher.id;
                      return (
                        <label
                          key={cls.id}
                          className={cn(
                            'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition',
                            checked
                              ? 'border-emerald-600 bg-emerald-500/10'
                              : 'border-border bg-card hover:border-emerald-500/50'
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFormClass(cls.id)}
                            className="mt-0.5 h-4 w-4 rounded border-border accent-emerald-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                              <span>
                                {cls.name} {cls.major ? `(${cls.major})` : ''}
                              </span>
                              {isTeacherHomeroom && (
                                <span className="rounded bg-sky-500/15 px-1.5 py-0.2 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                                  {isId ? 'Perwalian' : 'Homeroom'}
                                </span>
                              )}
                            </div>
                            {cls.homeroomTeacherName && (
                              <div className="truncate text-[11px] text-muted-foreground">
                                {isId ? 'Wali:' : 'Homeroom:'} {cls.homeroomTeacherName}
                              </div>
                            )}
                            {existing && (
                              <div className="mt-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                {isId
                                  ? `Sudah terpasang (${existing.weeklyHours} JP — akan diperbarui)`
                                  : `Already assigned (${existing.weeklyHours} JP — will update)`}
                              </div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="detail-create-weekly-hours"
                    className="text-xs font-semibold text-foreground"
                  >
                    {isId
                      ? 'Jam Pelajaran per Minggu (per Kelas)'
                      : 'Weekly Hours (per Class)'}{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    id="detail-create-weekly-hours"
                    type="number"
                    min={1}
                    max={40}
                    step={1}
                    value={formWeeklyHours}
                    onChange={(e) => setFormWeeklyHours(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {isId ? 'Status Pengampu' : 'Teacher Role'}
                  </label>
                  <Select
                    value={formIsPrimary}
                    onValueChange={(v) => setFormIsPrimary(v as 'primary' | 'secondary')}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="primary">
                        {isId ? 'Guru Pengampu Utama' : 'Primary Subject Teacher'}
                      </SelectItem>
                      <SelectItem value="secondary">
                        {isId
                          ? 'Guru Pendamping / Tim Teaching'
                          : 'Co-Teacher / Team Teaching'}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="detail-create-notes"
                  className="text-xs font-semibold text-foreground"
                >
                  {isId ? 'Catatan Penugasan (Opsional)' : 'Assignment Notes (Optional)'}
                </label>
                <Input
                  id="detail-create-notes"
                  type="text"
                  maxLength={200}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder={
                    isId
                      ? 'Contoh: Semester Ganjil, Praktikum Lab, atau Nomor SK'
                      : 'e.g., Odd Semester, Lab Session, or Decree Number'
                  }
                />
              </div>

              {/* Live Workload Projection */}
              {createModalHoursPreview && (
                <div
                  className={cn(
                    'rounded-xl border px-4 py-3 text-xs',
                    createModalHoursPreview.projectedHours > createModalHoursPreview.maxHours
                      ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  )}
                >
                  {isId ? 'Estimasi beban mengajar' : 'Projected teaching load'}{' '}
                  <strong>{teacher.fullName}</strong>:{' '}
                  <strong>
                    {createModalHoursPreview.currentHours} JP →{' '}
                    {createModalHoursPreview.projectedHours} JP
                  </strong>{' '}
                  (
                  {isId
                    ? `batas maksimal ${createModalHoursPreview.maxHours} JP/minggu`
                    : `max limit ${createModalHoursPreview.maxHours} JP/week`}
                  ).
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateAssignmentOpen(false)}
                  disabled={createAssignmentMutation.isPending}
                >
                  {isId ? 'Batal' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  disabled={createAssignmentMutation.isPending}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {createAssignmentMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {isId ? 'Simpan Penugasan' : 'Save Assignment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: UBAH PENUGASAN ================= */}
      {editingAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-detail-edit-assignment-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => {
            if (!updateAssignmentMutation.isPending) setEditingAssignment(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="modal-detail-edit-assignment-title"
              className="text-lg font-semibold"
            >
              {isId ? 'Ubah Penugasan Mengajar' : 'Edit Teaching Assignment'}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {teacher.fullName} — {editingAssignment.subjectName} (
              {isId ? 'Kelas' : 'Class'} {editingAssignment.className})
            </p>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                updateAssignmentMutation.mutate();
              }}
              className="mt-4 space-y-4"
            >
              {editError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                >
                  {editError}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="detail-edit-weekly-hours"
                  className="text-xs font-semibold text-foreground"
                >
                  {isId ? 'Jam Pelajaran per Minggu' : 'Weekly Teaching Hours'}{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <Input
                  id="detail-edit-weekly-hours"
                  type="number"
                  min={1}
                  max={40}
                  step={1}
                  value={editWeeklyHours}
                  onChange={(e) => setEditWeeklyHours(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  {isId ? 'Status Pengampu' : 'Teacher Role'}
                </label>
                <Select
                  value={editIsPrimary}
                  onValueChange={(v) => setEditIsPrimary(v as 'primary' | 'secondary')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="primary">
                      {isId ? 'Guru Pengampu Utama' : 'Primary Subject Teacher'}
                    </SelectItem>
                    <SelectItem value="secondary">
                      {isId
                        ? 'Guru Pendamping / Tim Teaching'
                        : 'Co-Teacher / Team Teaching'}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="detail-edit-notes"
                  className="text-xs font-semibold text-foreground"
                >
                  {isId ? 'Catatan (Opsional)' : 'Notes (Optional)'}
                </label>
                <Input
                  id="detail-edit-notes"
                  type="text"
                  maxLength={200}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>

              {editModalHoursPreview && (
                <div
                  className={cn(
                    'rounded-xl border px-3.5 py-2.5 text-xs',
                    editModalHoursPreview.projectedHours > editModalHoursPreview.maxHours
                      ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  )}
                >
                  {isId ? 'Total beban JP:' : 'Projected total JP:'}{' '}
                  <strong>
                    {editModalHoursPreview.currentHours} JP →{' '}
                    {editModalHoursPreview.projectedHours} JP
                  </strong>{' '}
                  / {editModalHoursPreview.maxHours} JP
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingAssignment(null)}
                  disabled={updateAssignmentMutation.isPending}
                >
                  {isId ? 'Batal' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  disabled={updateAssignmentMutation.isPending}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {updateAssignmentMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {isId ? 'Simpan Perubahan' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: KONFIRMASI HAPUS PENUGASAN SATUAN ================= */}
      {deletingAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-detail-delete-assignment-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => {
            if (!deleteAssignmentMutation.isPending) setDeletingAssignment(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="modal-detail-delete-assignment-title"
              className="text-lg font-semibold"
            >
              {isId ? 'Hapus Penugasan Mengajar?' : 'Remove Teaching Assignment?'}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {isId ? (
                <>
                  Penugasan{' '}
                  <strong className="text-foreground">
                    {deletingAssignment.subjectName}
                  </strong>{' '}
                  untuk{' '}
                  <strong className="text-foreground">{teacher.fullName}</strong> di kelas{' '}
                  <strong className="text-foreground">{deletingAssignment.className}</strong> (
                  {deletingAssignment.weeklyHours} JP) akan dihapus.
                </>
              ) : (
                <>
                  The assignment of{' '}
                  <strong className="text-foreground">
                    {deletingAssignment.subjectName}
                  </strong>{' '}
                  for <strong className="text-foreground">{teacher.fullName}</strong> in class{' '}
                  <strong className="text-foreground">{deletingAssignment.className}</strong> (
                  {deletingAssignment.weeklyHours} JP) will be removed.
                </>
              )}
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeletingAssignment(null)}
                disabled={deleteAssignmentMutation.isPending}
              >
                {isId ? 'Batal' : 'Cancel'}
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => deleteAssignmentMutation.mutate()}
                disabled={deleteAssignmentMutation.isPending}
              >
                {deleteAssignmentMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isId ? 'Ya, Hapus' : 'Yes, Remove'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: KONFIRMASI HAPUS TERPILIH (BULK DELETE) ================= */}
      {isBulkDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-detail-bulk-delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => {
            if (!bulkDeleteAssignmentsMutation.isPending) setIsBulkDeleteOpen(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="modal-detail-bulk-delete-title"
              className="text-lg font-semibold"
            >
              {isId
                ? `Hapus ${selectedAssignmentIds.length} Penugasan Terpilih?`
                : `Delete ${selectedAssignmentIds.length} Selected Assignment(s)?`}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {isId
                ? `Sebanyak ${selectedAssignmentIds.length} data penugasan mata pelajaran milik ${teacher.fullName} yang Anda centang akan dihapus secara permanen.`
                : `${selectedAssignmentIds.length} checked subject assignment record(s) for ${teacher.fullName} will be permanently removed.`}
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsBulkDeleteOpen(false)}
                disabled={bulkDeleteAssignmentsMutation.isPending}
              >
                {isId ? 'Batal' : 'Cancel'}
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => bulkDeleteAssignmentsMutation.mutate()}
                disabled={bulkDeleteAssignmentsMutation.isPending}
              >
                {bulkDeleteAssignmentsMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isId
                  ? `Ya, Hapus (${selectedAssignmentIds.length})`
                  : `Yes, Delete (${selectedAssignmentIds.length})`}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= BAGIAN 1: HEADER ================= */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0"
            onClick={() => navigate('/teachers')}
            aria-label={dict.back}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight">{dict.title}</h1>
            <p className="text-sm text-muted-foreground">{dict.desc}</p>
          </div>
        </div>

        {canManageTeachers && (
          <Button
            type="button"
            onClick={() => navigate(`/teachers/${id}/edit`)}
            className="w-fit shrink-0 bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
          >
            <Edit className="mr-2 h-4 w-4" />
            {dict.editBtn}
          </Button>
        )}
      </div>

      {/* ================= BAGIAN 2: GRID UTAMA ================= */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* KOLOM KIRI: KARTU PROFIL + AUDIT KEAMANAN + PANEL RETENTION SUPER ADMIN */}
        <div className="space-y-4">
          <Card className="h-fit border-border shadow-sm">
            <CardContent className="flex flex-col items-center pt-6 text-center">
              {/* AVATAR FOTO PROFIL / INISIAL */}
              <div className="relative mb-3">
                {hasValidPhoto ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewModalUrl(teacher.photoUrl!);
                      setPreviewModalCaption(teacher.fullName);
                    }}
                    title={isId ? 'Klik untuk memperbesar foto' : 'Click to enlarge photo'}
                    className="group relative h-28 w-28 overflow-hidden rounded-full border-4 border-emerald-500/20 bg-muted shadow-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <img
                      src={teacher.photoUrl!}
                      alt={teacher.fullName}
                      onError={() => setAvatarLoadError(true)}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                      <ZoomIn className="h-5 w-5 text-white" />
                    </span>
                  </button>
                ) : (
                  <div className="flex h-28 w-28 items-center justify-center rounded-full bg-linear-to-br from-emerald-500 to-teal-600 text-3xl font-bold text-white shadow-lg">
                    {getInitials(teacher.fullName)}
                  </div>
                )}

                {canEditPhoto && (
                  <button
                    type="button"
                    disabled={isPhotoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    title={isId ? 'Ganti foto profil' : 'Change profile photo'}
                    className="absolute right-0 bottom-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-card bg-emerald-600 text-white shadow-md transition-colors hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {uploadPhotoMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handlePhotoFileChange}
                />
              </div>

              {/* AKSI FOTO PROFIL */}
              {canEditPhoto && (
                <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPhotoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 px-2.5 text-xs"
                  >
                    {uploadPhotoMutation.isPending ? (
                      <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                    ) : (
                      <Camera className="mr-1.5 h-3 w-3 text-emerald-600" />
                    )}
                    {hasValidPhoto
                      ? isId
                        ? 'Ganti Foto'
                        : 'Change Photo'
                      : isId
                        ? 'Unggah Foto'
                        : 'Upload Photo'}
                  </Button>

                  {hasValidPhoto && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPhotoBusy}
                      onClick={() => setDeleteDialogState({ type: 'ACTIVE_PHOTO' })}
                      className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      {removePhotoMutation.isPending ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <Trash2 className="mr-1 h-3 w-3" />
                      )}
                      {isId ? 'Hapus' : 'Remove'}
                    </Button>
                  )}
                </div>
              )}

              <h2 className="text-lg font-bold leading-tight text-foreground">{teacher.fullName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{teacher.position || 'Guru'}</p>

              <div className="mt-3 mb-5 flex flex-wrap justify-center gap-2">
                <Badge
                  className={cn(
                    normalizedStatus && statusColorMap[normalizedStatus]
                      ? statusColorMap[normalizedStatus]
                      : 'bg-muted'
                  )}
                  variant="outline"
                >
                  {teacher.status || (isId ? 'Belum Diatur' : 'Not Set')}
                </Badge>
                {!teacher.isActive && (
                  <Badge
                    className="border-rose-200 bg-rose-100 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                    variant="outline"
                  >
                    {isId ? 'Nonaktif' : 'Inactive'}
                  </Badge>
                )}
                {homeroomClassNames.length > 0 && (
                  <Badge
                    variant="outline"
                    className="border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300"
                  >
                    {isId ? 'Wali Kelas:' : 'Homeroom:'} {homeroomClassNames.join(', ')}
                  </Badge>
                )}
                {teacher.tugasTambahan && (
                  <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                  >
                    <Briefcase className="mr-1 h-3 w-3 shrink-0" />
                    <span className="max-w-44 truncate">{teacher.tugasTambahan}</span>
                  </Badge>
                )}
              </div>

              <div className="w-full space-y-2.5 border-t border-border/50 pt-5 text-sm">
                {teacher.phone && (
                  <div className="flex items-center justify-center gap-2.5 text-muted-foreground">
                    <Phone className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate">{teacher.phone}</span>
                  </div>
                )}
                {teacher.email && (
                  <div className="flex items-center justify-center gap-2.5 text-muted-foreground">
                    <Mail className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate" title={teacher.email}>
                      {teacher.email}
                    </span>
                  </div>
                )}
                {teacher.isCertified && (
                  <div className="mt-2 flex items-center justify-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 py-1.5 px-2 text-xs font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Award className="h-4 w-4 shrink-0" />
                    <span>{isId ? 'Guru Tersertifikasi' : 'Certified Teacher'}</span>
                  </div>
                )}
                {teacher.userId ? (
                  <div className="flex items-center justify-center gap-2 rounded-md border border-blue-200 bg-blue-50 py-1.5 px-2 text-xs font-medium text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>{isId ? 'Terhubung Akun Login' : 'Login Account Linked'}</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 rounded-md border border-border bg-muted/50 py-1.5 px-2 text-xs font-medium text-muted-foreground">
                    <UserX className="h-3.5 w-3.5 shrink-0" />
                    <span>{isId ? 'Belum Punya Akun Login' : 'No Login Account'}</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* ================= PANEL KHUSUS SUPER ADMIN: AUDIT LOGIN & PASSWORD ================= */}
          {isSuperAdmin && (
            <Card className="border-amber-200/80 bg-amber-50/30 shadow-sm dark:border-amber-500/25 dark:bg-amber-500/5">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm font-semibold text-amber-900 dark:text-amber-300">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      {isId ? 'Audit Login & Password' : 'Login & Password Audit'}
                    </span>
                  </CardTitle>
                  {Boolean(teacher.userId) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => refetchSecurityAudit()}
                      title={isId ? 'Segarkan audit login' : 'Refresh login audit'}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {!teacher.userId ? (
                  <p className="text-muted-foreground">
                    {isId
                      ? 'Guru ini belum tertaut ke akun login aplikasi.'
                      : 'This teacher is not yet linked to a login account.'}
                  </p>
                ) : isSecurityAuditLoading ? (
                  <div className="flex justify-center py-3">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : isSecurityAuditError ? (
                  <div className="rounded-lg border border-rose-200 bg-rose-50/80 p-2.5 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                    {isId
                      ? 'Gagal memuat riwayat login. Klik tombol segarkan di atas.'
                      : 'Failed to load login audit. Click refresh above.'}
                  </div>
                ) : (
                  <>
                    <div className="space-y-1 rounded-lg border border-border/70 bg-background p-2">
                      <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                        <Clock className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{isId ? 'Login Terakhir:' : 'Last Login:'}</span>
                      </div>
                      <p className="pl-5 font-semibold text-foreground">
                        {teacherSecurityAudit?.lastLogin
                          ? formatJakartaDateTime(teacherSecurityAudit.lastLogin)
                          : isId
                            ? 'Belum pernah login'
                            : 'Never logged in'}
                      </p>
                    </div>

                    <div className="space-y-1 rounded-lg border border-border/70 bg-background p-2">
                      <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                        <Globe className="h-3.5 w-3.5 text-blue-600" />
                        <span>{isId ? 'Alamat IP Login:' : 'Login IP Address:'}</span>
                      </div>
                      <p className="break-all pl-5 font-mono font-semibold text-foreground">
                        {teacherSecurityAudit?.lastLoginIp || '-'}
                      </p>
                      {teacherSecurityAudit?.lastLoginUserAgent && (
                        <div
                          className="flex items-start gap-1.5 pl-5 pt-0.5 text-[11px] text-muted-foreground"
                          title={teacherSecurityAudit.lastLoginUserAgent}
                        >
                          <MonitorSmartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                          <span className="line-clamp-2 wrap-break-word font-medium text-foreground/85">
                            {resolvedAuditDeviceLabel}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 rounded-lg border border-border/70 bg-background p-2">
                      <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                        <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                        <span>{isId ? 'Status Password:' : 'Password Status:'}</span>
                      </div>
                      {(teacherSecurityAudit?.passwordChangeCount ?? 0) > 0 ||
                        teacherSecurityAudit?.passwordChangedAt ? (
                        <div className="space-y-0.5 pl-5">
                          <p className="font-semibold text-blue-700 dark:text-blue-300">
                            {isId
                              ? `Sudah Diganti (${Math.max(1, teacherSecurityAudit?.passwordChangeCount ?? 1)}x)`
                              : `Changed (${Math.max(1, teacherSecurityAudit?.passwordChangeCount ?? 1)}x)`}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {isId ? 'Terakhir:' : 'Last:'}{' '}
                            {formatJakartaDateTime(teacherSecurityAudit?.passwordChangedAt)}
                          </p>
                          {teacherSecurityAudit?.passwordChangedIp && (
                            <p className="break-all font-mono text-[10px] text-muted-foreground">
                              IP: {teacherSecurityAudit.passwordChangedIp}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="pl-5 text-muted-foreground">
                          {isId ? 'Belum pernah mengganti password' : 'Password never changed'}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* ================= PANEL KHUSUS SUPER ADMIN: RETENSI & HISTORI FOTO ================= */}
          {isSuperAdmin && (
            <Card className="border-amber-200/80 bg-amber-50/30 shadow-sm dark:border-amber-500/25 dark:bg-amber-500/5">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm font-semibold text-amber-900 dark:text-amber-300">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{isId ? 'Arsip & Retensi Foto' : 'Photo Retention'}</span>
                  </CardTitle>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => refetchHistory()}
                    title={isId ? 'Segarkan histori' : 'Refresh history'}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {/* Pengaturan Masa Simpan Sekolah (7 / 14 / 30 Hari) */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1 font-medium text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {isId
                        ? 'Masa Simpan Histori Foto Sekolah'
                        : 'School Photo Retention Period'}
                    </span>
                  </label>
                  <Select
                    value={String(retentionDays)}
                    disabled={isRetentionLoading || retentionMutation.isPending}
                    onValueChange={(val) =>
                      retentionMutation.mutate(Number(val) as PhotoRetentionDays)
                    }
                  >
                    <SelectTrigger className="h-8 bg-background text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="7">7 {isId ? 'Hari' : 'Days'}</SelectItem>
                      <SelectItem value="14">14 {isId ? 'Hari' : 'Days'}</SelectItem>
                      <SelectItem value="30">
                        30 {isId ? 'Hari (Default)' : 'Days (Default)'}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Tombol Bersihkan Foto Kedaluwarsa */}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={purgeExpiredMutation.isPending}
                  onClick={() => setDeleteDialogState({ type: 'PURGE_EXPIRED' })}
                  className="h-7 w-full justify-center bg-background text-xs"
                >
                  {purgeExpiredMutation.isPending ? (
                    <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="mr-1.5 h-3 w-3 text-amber-600" />
                  )}
                  {isId ? 'Bersihkan Foto Kedaluwarsa' : 'Purge Expired Photos'}
                </Button>

                {/* Daftar Histori Foto Lama */}
                <div className="border-t border-border/60 pt-2.5">
                  <div className="mb-2 flex items-center justify-between font-medium text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <History className="h-3.5 w-3.5" />
                      {isId ? 'Riwayat Foto Diganti' : 'Replaced Photos'}
                    </span>
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                      {photoHistory.length}
                    </Badge>
                  </div>

                  {isHistoryLoading ? (
                    <div className="flex justify-center py-3">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  ) : photoHistory.length === 0 ? (
                    <p className="py-2 text-center text-[11px] text-muted-foreground">
                      {isId
                        ? 'Belum ada riwayat pergantian foto.'
                        : 'No archived photos found.'}
                    </p>
                  ) : (
                    <div className="max-h-60 space-y-2 overflow-y-auto pr-0.5">
                      {photoHistory.map((item) => {
                        const isExpired = new Date(item.expiresAt).getTime() <= Date.now();
                        return (
                          <div
                            key={item.id}
                            className="flex items-center gap-2 rounded-lg border border-border/70 bg-background p-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewModalUrl(item.photoUrl);
                                setPreviewModalCaption(
                                  `${teacher.fullName} — ${isId ? 'Diganti' : 'Replaced'} ${formatDateTimeShort(item.replacedAt)}`
                                );
                              }}
                              className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border bg-muted"
                              title={isId ? 'Lihat foto arsip' : 'View archived photo'}
                            >
                              <img
                                src={item.photoUrl}
                                alt="Arsip foto"
                                className="h-full w-full object-cover"
                              />
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[11px] font-medium text-foreground">
                                {formatDateTimeShort(item.replacedAt)}
                              </div>
                              <div
                                className={cn(
                                  'truncate text-[10px]',
                                  isExpired
                                    ? 'font-medium text-rose-600 dark:text-rose-400'
                                    : 'text-muted-foreground'
                                )}
                              >
                                {isExpired
                                  ? isId
                                    ? 'Kedaluwarsa'
                                    : 'Expired'
                                  : `${isId ? 'Hapus otomatis:' : 'Expires:'} ${formatDateTimeShort(item.expiresAt)}`}
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={deleteHistoryItemMutation.isPending}
                              onClick={() =>
                                setDeleteDialogState({ type: 'HISTORY_ITEM', item })
                              }
                              title={isId ? 'Hapus permanen' : 'Delete permanently'}
                              className="h-7 w-7 shrink-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* ================= BAGIAN 3: KONTEN TAB DETAIL (KANAN) ================= */}
        <Tabs defaultValue="personal" className="w-full min-w-0">
          <div className="mb-4 w-full overflow-x-auto pb-1">
            <TabsList className="inline-flex h-auto w-fit max-w-full flex-wrap items-center gap-1 rounded-lg bg-muted/60 p-1">
              <TabsTrigger
                value="personal"
                className="whitespace-nowrap rounded-md px-3.5 py-2 text-sm text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:hover:text-white"
              >
                <GraduationCap className="mr-2 h-4 w-4 shrink-0" />
                {dict.tabPersonal}
              </TabsTrigger>

              <TabsTrigger
                value="professional"
                className="whitespace-nowrap rounded-md px-3.5 py-2 text-sm text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:hover:text-white"
              >
                <Building className="mr-2 h-4 w-4 shrink-0" />
                {dict.tabProf}
              </TabsTrigger>

              <TabsTrigger
                value="tasks"
                className="whitespace-nowrap rounded-md px-3.5 py-2 text-sm text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:hover:text-white"
              >
                <Award className="mr-2 h-4 w-4 shrink-0" />
                {dict.tabTask}
              </TabsTrigger>

              <TabsTrigger
                value="family"
                className="whitespace-nowrap rounded-md px-3.5 py-2 text-sm text-muted-foreground transition-all hover:text-foreground data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:hover:text-white"
              >
                <Briefcase className="mr-2 h-4 w-4 shrink-0" />
                {dict.tabFamily}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* TAB 1: Data Pribadi & Alamat Dapodik */}
          <TabsContent value="personal" className="m-0 space-y-4">
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">
                  {isId ? 'Informasi Dasar (Dapodik)' : 'Basic Information (Dapodik)'}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-6 sm:grid-cols-2">
                <InfoItem
                  label={isId ? 'Nama Lengkap' : 'Full Name'}
                  value={teacher.fullName}
                />
                <InfoItem label={isId ? 'Jenis Kelamin' : 'Gender'} value={genderText} />
                <InfoItem label="NIK" value={teacher.nik} />
                <InfoItem label={isId ? 'No. KK' : 'Family Card No.'} value={teacher.noKk} />
                <InfoItem
                  label={isId ? 'Tempat, Tanggal Lahir' : 'Birth Place & Date'}
                  value={`${teacher.birthPlace || dict.noData}, ${teacher.birthDate ? formatDate(teacher.birthDate) : dict.noData
                    }`}
                />
                <InfoItem
                  label={isId ? 'Agama / Kepercayaan' : 'Religion'}
                  value={teacher.religion}
                />
                <InfoItem
                  label={isId ? 'Kewarganegaraan' : 'Nationality'}
                  value={teacher.kewarganegaraan}
                />
                <InfoItem
                  label={isId ? 'Nama Ibu Kandung' : 'Mother Name'}
                  value={teacher.namaIbuKandung}
                />
                <InfoItem label="No. HP / WhatsApp" value={teacher.phone} />
                <InfoItem
                  label={isId ? 'Telepon Rumah' : 'Home Phone'}
                  value={teacher.telepon}
                />
                <div className="sm:col-span-2">
                  <InfoItem
                    label={isId ? 'Alamat Lengkap' : 'Full Address'}
                    value={fullAddressParts.length > 0 ? fullAddressParts.join(', ') : dict.noData}
                  />
                </div>
                <InfoItem label={isId ? 'Dusun' : 'Hamlet / Dusun'} value={teacher.dusun} />
                <InfoItem label="RT / RW" value={rtRwText} />
                <InfoItem
                  label={isId ? 'Desa / Kelurahan' : 'Village / Sub-district'}
                  value={teacher.kelurahan}
                />
                <InfoItem
                  label={isId ? 'Kecamatan' : 'District'}
                  value={teacher.kecamatan}
                />
                <InfoItem
                  label={isId ? 'Kabupaten / Kota' : 'City / Regency'}
                  value={teacher.city}
                />
                <InfoItem
                  label={isId ? 'Provinsi / Kode Pos' : 'Province / Postal Code'}
                  value={`${teacher.province || '-'} (${teacher.postalCode || '-'})`}
                />
                <InfoItem label="Lintang (Latitude)" value={teacher.lintang} />
                <InfoItem label="Bujur (Longitude)" value={teacher.bujur} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: Kepegawaian */}
          <TabsContent value="professional" className="m-0 space-y-4">
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">
                  {isId ? 'Status & SK Pengangkatan' : 'Employment Status & Decrees'}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-6 sm:grid-cols-2">
                <InfoItem
                  label={isId ? 'Status Kepegawaian' : 'Employment Status'}
                  value={teacher.status}
                />
                <InfoItem
                  label={isId ? 'Jenis PTK / Jabatan' : 'Position / Role'}
                  value={teacher.position}
                />
                <InfoItem label="NIP" value={teacher.nip} />
                <InfoItem label="NUPTK" value={teacher.nuptk} />
                <InfoItem label="SK CPNS" value={teacher.skCpns} />
                <InfoItem
                  label={isId ? 'Tanggal CPNS' : 'CPNS Date'}
                  value={teacher.tanggalCpns ? formatDate(teacher.tanggalCpns) : dict.noData}
                />
                <InfoItem
                  label={isId ? 'SK Pengangkatan' : 'Appointment Decree'}
                  value={teacher.skPengangkatan}
                />
                <InfoItem
                  label={isId ? 'TMT Pengangkatan' : 'Appointment Effective Date'}
                  value={
                    teacher.tmtPengangkatan ? formatDate(teacher.tmtPengangkatan) : dict.noData
                  }
                />
                <InfoItem
                  label={isId ? 'Lembaga Pengangkatan' : 'Appointing Institution'}
                  value={teacher.lembagaPengangkatan}
                />
                <InfoItem
                  label={isId ? 'Pangkat / Golongan' : 'Rank / Grade'}
                  value={teacher.pangkatGolongan}
                />
                <InfoItem
                  label={isId ? 'Sumber Gaji' : 'Salary Source'}
                  value={teacher.sumberGaji}
                />
                <InfoItem
                  label="TMT PNS"
                  value={teacher.tmtPns ? formatDate(teacher.tmtPns) : dict.noData}
                />
                <InfoItem label="Karpeg" value={teacher.karpeg} />
                <InfoItem
                  label={isId ? 'Tanggal Bergabung' : 'Join Date'}
                  value={teacher.joinDate ? formatDate(teacher.joinDate) : dict.noData}
                />
                <InfoItem
                  label={
                    isId
                      ? 'Izinkan Presensi via Komputer/Laptop'
                      : 'Allow Desktop Attendance'
                  }
                  value={
                    teacher.allowDesktopAttendance ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        {isId ? 'Diizinkan (Komputer/Laptop)' : 'Allowed (Desktop)'}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-muted-foreground">
                        {isId ? 'Hanya Perangkat HP' : 'Mobile Only'}
                      </Badge>
                    )
                  }
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: Tugas & Lisensi */}
          <TabsContent value="tasks" className="m-0 space-y-4">
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">
                  {isId
                    ? 'Akademik, Tugas Tambahan & Kompetensi'
                    : 'Academics, Additional Duties & Competencies'}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-6 sm:grid-cols-2">
                <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:col-span-2 dark:border-amber-500/20 dark:bg-amber-500/10">
                  <div className="mb-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {isId ? 'Tugas Tambahan Saat Ini' : 'Current Additional Duty'}
                  </div>
                  <div className="text-sm font-medium text-amber-950 dark:text-amber-100">
                    {teacher.tugasTambahan ||
                      (isId ? 'Tidak ada tugas tambahan' : 'No additional duty')}
                  </div>
                  {homeroomClassNames.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-sky-800 dark:text-sky-300">
                      <span className="font-semibold">
                        {isId ? 'Kelas Perwalian Aktif:' : 'Active Homeroom Class:'}
                      </span>
                      <span>{homeroomClassNames.join(', ')}</span>
                    </div>
                  )}
                </div>

                <InfoItem
                  label={isId ? 'Pendidikan Terakhir' : 'Latest Education'}
                  value={`${teacher.education || dict.noData} - ${teacher.major || dict.noData}`}
                />
                <InfoItem
                  label={isId ? 'Universitas / Institusi' : 'University / Institution'}
                  value={teacher.university}
                />
                <InfoItem
                  label={isId ? 'Sertifikasi Guru' : 'Teacher Certification'}
                  value={
                    teacher.isCertified
                      ? `${dict.yes} (No: ${teacher.certificationNumber || '-'})`
                      : dict.no
                  }
                />
                <InfoItem
                  label={isId ? 'Maksimal Jam Mengajar' : 'Max Weekly Hours'}
                  value={`${maxWeeklyHours} ${isId ? 'Jam / Minggu' : 'JP / Week'}`}
                />
                <InfoItem label="NUKS" value={teacher.nuks} />

                <div className="mt-4 grid gap-4 rounded-lg border border-border/50 bg-muted/30 p-4 sm:col-span-2 sm:grid-cols-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {isId ? 'Lisensi Kepala Sekolah' : 'Principal License'}
                    </span>
                    <Badge variant={teacher.sudahLisensiKepalaSekolah ? 'default' : 'secondary'}>
                      {teacher.sudahLisensiKepalaSekolah ? dict.yes : dict.no}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {isId ? 'Diklat Kepengawasan' : 'Supervisory Training'}
                    </span>
                    <Badge variant={teacher.pernahDiklatKepengawasan ? 'default' : 'secondary'}>
                      {teacher.pernahDiklatKepengawasan ? dict.yes : dict.no}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {isId ? 'Keahlian Braille' : 'Braille Proficiency'}
                    </span>
                    <Badge variant={teacher.keahlianBraille ? 'default' : 'secondary'}>
                      {teacher.keahlianBraille ? dict.yes : dict.no}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {isId ? 'Keahlian Bahasa Isyarat' : 'Sign Language Proficiency'}
                    </span>
                    <Badge variant={teacher.keahlianBahasaIsyarat ? 'default' : 'secondary'}>
                      {teacher.keahlianBahasaIsyarat ? dict.yes : dict.no}
                    </Badge>
                  </div>
                </div>

                {/* PENUGASAN MATA PELAJARAN & ROMBEL AKTIF (TERSINKRON DENGAN REKAP PENUGASAN) */}
                <div className="mt-5 space-y-3.5 border-t border-border/50 pt-5 sm:col-span-2">
                  {/* Header Seksi: Baris 1 (Judul + TA satu baris), Baris 2 (Tombol Aksi berwarna di bawah TA) */}
                  <div className="space-y-2.5">
                    {/* Baris 1: Judul Seksi (Kiri) & Dropdown Tahun Ajaran (Kanan) */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        className="flex flex-1 items-center gap-2"
                        style={{ minWidth: 'min(100%, 16rem)' }}
                      >
                        <BookOpen className="h-4 w-4 shrink-0 text-emerald-600" />
                        <h3
                          title={
                            isId
                              ? 'Penugasan Mata Pelajaran & Kelas (Rombel)'
                              : 'Assigned Subjects & Classes'
                          }
                          className="truncate text-sm font-semibold text-foreground"
                        >
                          {isId
                            ? 'Penugasan Mata Pelajaran & Kelas (Rombel)'
                            : 'Assigned Subjects & Classes'}
                        </h3>
                        {!isAssignmentOptionsLoading && !isAssignmentsLoading && (
                          <Badge variant="secondary" className="h-5 shrink-0 px-2 text-xs">
                            {teacherAssignments.length}
                          </Badge>
                        )}
                      </div>

                      {academicYearsList.length > 0 && (
                        <div
                          className="shrink-0"
                          style={{ width: '12.5rem', maxWidth: '100%' }}
                        >
                          <Select
                            value={effectiveAssignmentYearId || undefined}
                            onValueChange={setSelectedAssignmentYearId}
                            disabled={isAssignmentOptionsLoading}
                          >
                            <SelectTrigger className="h-8 w-full border-border bg-muted/40 text-xs font-medium hover:bg-muted/70">
                              <SelectValue
                                placeholder={
                                  isId ? 'Pilih Tahun Ajaran' : 'Select Academic Year'
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {academicYearsList.map((yr) => (
                                <SelectItem key={yr.id} value={yr.id}>
                                  {isId ? 'TA' : 'AY'} {yr.name}{' '}
                                  {yr.isActive ? (isId ? '(Aktif)' : '(Active)') : ''}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>

                    {/* Baris 2: Tombol Aksi Berwarna di Bawah Dropdown TA */}
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      {canCreateAssignment && effectiveAssignmentYearId && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={openCreateAssignmentModal}
                          disabled={isAssignmentOptionsLoading}
                          className="h-8 shrink-0 bg-emerald-600 px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          {isId ? 'Tambah Penugasan' : 'Add Assignment'}
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        aria-expanded={isAssignmentsExpanded}
                        aria-controls="teacher-assignments-collapsible-panel"
                        onClick={handleToggleAssignmentsVisibility}
                        className={cn(
                          'h-8 shrink-0 gap-1.5 px-3 text-xs font-medium shadow-xs transition-colors',
                          isAssignmentsExpanded
                            ? 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500'
                            : 'border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25'
                        )}
                      >
                        {isAssignmentsExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>
                              {isId ? 'Sembunyikan Daftar' : 'Hide List'}
                            </span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>
                              {isId
                                ? `Tampilkan Daftar (${teacherAssignments.length})`
                                : `Show List (${teacherAssignments.length})`}
                            </span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Ringkasan Beban Jam Pelajaran Mingguan (Selalu terlihat agar ringkas) */}
                  <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-muted-foreground">
                        {isId
                          ? 'Total Beban Mengajar Terjadwal'
                          : 'Total Scheduled Weekly Load'}
                      </span>
                      <span
                        className={cn(
                          isWorkloadOver
                            ? 'font-bold text-rose-600 dark:text-rose-400'
                            : isWorkloadNearLimit
                              ? 'font-semibold text-amber-600 dark:text-amber-400'
                              : 'font-semibold text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        {totalAssignedHours} / {maxWeeklyHours} JP
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          isWorkloadOver
                            ? 'bg-rose-600'
                            : isWorkloadNearLimit
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                        )}
                        style={{ width: `${workloadBarWidth}%` }}
                      />
                    </div>
                  </div>

                  {/* Daftar Rincian Penugasan (Dapat di-Hide / Show) */}
                  {isAssignmentsExpanded && (
                    <div id="teacher-assignments-collapsible-panel" className="space-y-2.5">
                      {isAssignmentOptionsLoading || isAssignmentsLoading ? (
                        <div className="flex items-center justify-center py-6">
                          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                        </div>
                      ) : isAssignmentsError ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                          <span>
                            {isId
                              ? 'Gagal memuat rincian penugasan mengajar.'
                              : 'Failed to load subject assignments.'}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => void refetchAssignments()}
                          >
                            <RefreshCw className="mr-1 h-3 w-3" />
                            {dict.retry}
                          </Button>
                        </div>
                      ) : teacherAssignments.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border p-5 text-center">
                          <p className="text-xs text-muted-foreground">
                            {isId
                              ? 'Belum ada penugasan mata pelajaran & rombel pada tahun ajaran ini.'
                              : 'No subject and class assignments recorded for this academic year.'}
                          </p>
                          {canCreateAssignment && effectiveAssignmentYearId && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={openCreateAssignmentModal}
                              className="mt-3 h-8 text-xs"
                            >
                              <Plus className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                              {isId ? 'Tambah Penugasan Pertama' : 'Add First Assignment'}
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {/* Bar Pilih Semua & Hapus Terpilih (Bulk Delete) */}
                          {canDeleteAssignment && (
                            <div
                              className={cn(
                                'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs transition-colors',
                                selectedAssignmentIds.length > 0
                                  ? 'border-rose-200 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-500/10'
                                  : 'border-border/70 bg-muted/30'
                              )}
                            >
                              <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                                <input
                                  type="checkbox"
                                  ref={(el) => {
                                    if (el) {
                                      el.indeterminate = isSomeAssignmentsSelected;
                                    }
                                  }}
                                  checked={isAllAssignmentsSelected}
                                  onChange={toggleSelectAllAssignments}
                                  aria-label={
                                    isId
                                      ? 'Pilih semua mata pelajaran guru ini'
                                      : 'Select all subjects for this teacher'
                                  }
                                  className="h-4 w-4 cursor-pointer rounded border-border accent-emerald-600"
                                />
                                <span>
                                  {selectedAssignmentIds.length > 0
                                    ? isId
                                      ? `${selectedAssignmentIds.length} dari ${teacherAssignments.length} penugasan dipilih`
                                      : `${selectedAssignmentIds.length} of ${teacherAssignments.length} selected`
                                    : isId
                                      ? `Pilih Semua (${teacherAssignments.length} mapel/rombel)`
                                      : `Select All (${teacherAssignments.length} assignment(s))`}
                                </span>
                              </label>

                              {selectedAssignmentIds.length > 0 && (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedAssignmentIds([])}
                                    className="text-rose-700 underline hover:text-rose-900 dark:text-rose-300"
                                  >
                                    {isId ? 'Batalkan' : 'Clear'}
                                  </button>
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => setIsBulkDeleteOpen(true)}
                                    disabled={isAssignmentMutationPending}
                                    className="h-7 px-2.5 text-xs"
                                  >
                                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                                    {isId
                                      ? `Hapus Terpilih (${selectedAssignmentIds.length})`
                                      : `Delete Selected (${selectedAssignmentIds.length})`}
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="divide-y divide-border rounded-xl border border-border/70 bg-background">
                            {teacherAssignments.map((item, idx) => {
                              const isOwnHomeroom = item.homeroomTeacherId === teacher.id;
                              const isItemSelected = selectedIdSet.has(item.id);
                              return (
                                <div
                                  key={item.id}
                                  className={cn(
                                    'flex flex-col gap-2.5 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between',
                                    isItemSelected
                                      ? 'bg-emerald-500/5 hover:bg-emerald-500/10'
                                      : 'hover:bg-muted/20'
                                  )}
                                >
                                  <div className="flex items-start gap-3">
                                    {canDeleteAssignment && (
                                      <input
                                        type="checkbox"
                                        checked={isItemSelected}
                                        onChange={() => toggleSelectAssignmentRow(item.id)}
                                        aria-label={
                                          isId
                                            ? `Pilih mapel ${item.subjectName} kelas ${item.className}`
                                            : `Select ${item.subjectName} class ${item.className}`
                                        }
                                        className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-border accent-emerald-600"
                                      />
                                    )}

                                    <span className="mt-0.5 inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-muted px-1.5 font-mono text-xs font-semibold tabular-nums text-muted-foreground">
                                      {idx + 1}
                                    </span>

                                    <div className="space-y-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold text-foreground">
                                          {item.subjectName}
                                        </span>
                                        {item.subjectCode && (
                                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                            {item.subjectCode}
                                          </span>
                                        )}
                                        <Badge
                                          variant="outline"
                                          className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                                        >
                                          {isId ? 'Kelas' : 'Class'} {item.className}
                                          {item.classMajor ? ` (${item.classMajor})` : ''}
                                        </Badge>
                                        <Badge
                                          variant="secondary"
                                          className={cn(
                                            'text-[11px]',
                                            !item.isPrimary &&
                                            'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                          )}
                                        >
                                          {item.isPrimary
                                            ? isId
                                              ? 'Pengampu Utama'
                                              : 'Primary Teacher'
                                            : isId
                                              ? 'Pendamping'
                                              : 'Co-Teacher'}
                                        </Badge>
                                        {isOwnHomeroom && (
                                          <Badge
                                            variant="outline"
                                            className="border-sky-200 bg-sky-500/10 text-[11px] text-sky-700 dark:border-sky-500/30 dark:text-sky-300"
                                          >
                                            {isId ? 'Kelas Perwalian' : 'Homeroom Class'}
                                          </Badge>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                        {item.homeroomTeacherName && (
                                          <span>
                                            {isId ? 'Wali Kelas:' : 'Homeroom:'}{' '}
                                            {item.homeroomTeacherName}
                                          </span>
                                        )}
                                        {item.notes && (
                                          <span>
                                            {isId ? 'Catatan:' : 'Notes:'} {item.notes}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                                    <span className="w-fit shrink-0 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-semibold text-foreground">
                                      {item.weeklyHours} JP / {isId ? 'minggu' : 'week'}
                                    </span>

                                    {(canUpdateAssignment || canDeleteAssignment) && (
                                      <div className="flex items-center gap-1">
                                        {canUpdateAssignment && (
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            disabled={isAssignmentMutationPending}
                                            onClick={() => openEditAssignmentModal(item)}
                                            className="h-8 px-2 text-xs"
                                          >
                                            <Edit3 className="mr-1 h-3.5 w-3.5" />
                                            {isId ? 'Ubah' : 'Edit'}
                                          </Button>
                                        )}
                                        {canDeleteAssignment && (
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            disabled={isAssignmentMutationPending}
                                            onClick={() => setDeletingAssignment(item)}
                                            className="h-8 px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                                          >
                                            <Trash2 className="mr-1 h-3.5 w-3.5" />
                                            {isId ? 'Hapus' : 'Delete'}
                                          </Button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Referensi Mapel dari Biodata Dapodik (Tetap ditampilkan di bawah) */}
                  {teacher.subjects && (
                    <div className="pt-2">
                      <div className="mb-2 text-xs font-medium text-muted-foreground">
                        {isId
                          ? 'Referensi Mata Pelajaran (Biodata Dapodik)'
                          : 'Dapodik Subject Reference'}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {String(teacher.subjects)
                          .split(',')
                          .map((sub, i) => (
                            <Badge key={i} variant="outline" className="bg-background text-xs">
                              {sub.trim()}
                            </Badge>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 4: Keluarga & Finansial */}
          <TabsContent value="family" className="m-0 space-y-4">
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">
                  {isId ? 'Keluarga & Pajak' : 'Family & Tax'}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-6 sm:grid-cols-2">
                <InfoItem
                  label={isId ? 'Status Perkawinan' : 'Marital Status'}
                  value={teacher.statusPerkawinan}
                />
                <InfoItem
                  label={isId ? 'Nama Suami/Istri' : 'Spouse Name'}
                  value={teacher.namaSuamiIstri}
                />
                <InfoItem
                  label={isId ? 'NIP Suami/Istri' : 'Spouse NIP'}
                  value={teacher.nipSuamiIstri}
                />
                <InfoItem
                  label={isId ? 'Pekerjaan Suami/Istri' : 'Spouse Occupation'}
                  value={teacher.pekerjaanSuamiIstri}
                />
                <InfoItem label="Karis / Karsu" value={teacher.karisKarsu} />
                <div className="col-span-1 hidden sm:block" />

                <InfoItem label="NPWP" value={teacher.npwp} />
                <InfoItem
                  label={isId ? 'Nama Wajib Pajak' : 'Taxpayer Name'}
                  value={teacher.namaWajibPajak}
                />
                <InfoItem
                  label={isId ? 'Gaji Pokok' : 'Base Salary'}
                  value={teacher.baseSalary ? formatCurrency(teacher.baseSalary) : dict.noData}
                />
              </CardContent>
            </Card>

            <Card className="border-border shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">
                  {isId ? 'Informasi Rekening Bank' : 'Bank Account Information'}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-6 sm:grid-cols-2">
                <InfoItem label={isId ? 'Nama Bank' : 'Bank Name'} value={teacher.bank} />
                <InfoItem
                  label={isId ? 'Nomor Rekening' : 'Account Number'}
                  value={teacher.nomorRekeningBank}
                />
                <InfoItem
                  label={isId ? 'Rekening Atas Nama' : 'Account Holder Name'}
                  value={teacher.rekeningAtasNama}
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default TeacherDetailPage;