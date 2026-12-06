// src/modules/teacher-leave/services/teacher-leave.service.ts
import { supabase } from '@/services/supabase.client';
import {
  DEFAULT_ANNUAL_LEAVE_QUOTA,
  MAX_CARRY_OVER_LEAVE_DAYS,
  type ApplyDefaultQuotaOptions,
  type ApplyDefaultQuotaResult,
  type LeaveStatus,
  type ReviewTeacherLeavePayload,
  type SubmitTeacherLeavePayload,
  type TeacherLeaveQuota,
  type TeacherLeaveQuotaWithTeacher,
  type TeacherLeaveRequest,
  type TeacherSummaryRef,
  type UserSummaryRef,
} from '../types/teacher-leave.types';

const ALLOWED_ATTACHMENT_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024; // 2 MB sesuai batas bucket v22.9

async function runInBatches<T, R>(
  items: readonly T[],
  batchSize: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkResults = await Promise.all(chunk.map((item) => worker(item)));
    results.push(...chunkResults);
  }
  return results;
}

function normalizeLeaveQuota(raw: Record<string, unknown>): TeacherLeaveQuota {
  const annualQuota = Number(raw.annualQuota ?? raw.baseQuota ?? 0) || 0;
  const carriedOver = Number(raw.carriedOver ?? 0) || 0;
  const usedDays = Number(raw.usedDays ?? 0) || 0;
  const computedRemaining = Math.max(0, annualQuota + carriedOver - usedDays);

  const rawRemaining = raw.remainingDays;
  const remainingDays =
    typeof rawRemaining === 'number' && !Number.isNaN(rawRemaining)
      ? rawRemaining
      : computedRemaining;

  return {
    id: String(raw.id ?? ''),
    schoolId: String(raw.schoolId ?? ''),
    teacherId: String(raw.teacherId ?? ''),
    year: Number(raw.year ?? new Date().getFullYear()),
    annualQuota,
    carriedOver,
    usedDays,
    remainingDays,
    notes: (raw.notes as string | null) ?? null,
    createdAt: String(raw.createdAt ?? ''),
    updatedAt: String(raw.updatedAt ?? ''),
  };
}

export const teacherLeaveService = {
  async getCurrentTeacherProfile(
    userId: string,
    schoolId: string
  ): Promise<TeacherSummaryRef | null> {
    const { data, error } = await supabase
      .from('teachers')
      .select('id, fullName, nip, nuptk, photoUrl')
      .eq('userId', userId)
      .eq('schoolId', schoolId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return (data as TeacherSummaryRef | null) ?? null;
  },

  async getActiveSchoolTeachers(
    schoolId: string,
    excludeTeacherId?: string
  ): Promise<TeacherSummaryRef[]> {
    let query = supabase
      .from('teachers')
      .select('id, fullName, nip, nuptk, photoUrl')
      .eq('schoolId', schoolId)
      .eq('isActive', true)
      .order('fullName', { ascending: true });

    if (excludeTeacherId) {
      query = query.neq('id', excludeTeacherId);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data as TeacherSummaryRef[]) ?? [];
  },

  async calculateWorkDays(
    schoolId: string,
    startDate: string,
    endDate: string
  ): Promise<number> {
    const { data, error } = await supabase.rpc('calculate_school_work_days', {
      p_school_id: schoolId,
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (error) throw new Error(error.message);
    return typeof data === 'number' ? data : Number(data ?? 0);
  },

  async ensureTeacherQuota(
    schoolId: string,
    teacherId: string,
    year: number
  ): Promise<TeacherLeaveQuota> {
    const { data, error } = await supabase.rpc('ensure_teacher_leave_quota', {
      p_school_id: schoolId,
      p_teacher_id: teacherId,
      p_year: year,
    });

    if (error) throw new Error(error.message);
    const rawRow = Array.isArray(data) ? data[0] : data;
    return normalizeLeaveQuota((rawRow ?? {}) as Record<string, unknown>);
  },

  async initializeSchoolQuotasForYear(
    schoolId: string,
    year: number
  ): Promise<number> {
    const activeTeachers = await this.getActiveSchoolTeachers(schoolId);
    if (activeTeachers.length === 0) return 0;

    await runInBatches(activeTeachers, 10, (teacher) =>
      this.ensureTeacherQuota(schoolId, teacher.id, year)
    );

    return activeTeachers.length;
  },

  /**
   * Mengisi jatah cuti tahunan default sesuai regulasi (12 hari/tahun)
   * beserta opsi penarikan sisa cuti tahun lalu (maks. 6 hari) untuk PTK aktif.
   */
  async applyDefaultRegulatoryQuotas(
    options: ApplyDefaultQuotaOptions
  ): Promise<ApplyDefaultQuotaResult> {
    const { schoolId, year, mode, includeCarryOverFromPrevYear } = options;

    const activeTeachers = await this.getActiveSchoolTeachers(schoolId);
    if (activeTeachers.length === 0) {
      return {
        totalActiveTeachers: 0,
        updatedCount: 0,
        skippedProtectedCount: 0,
      };
    }

    // 1. Pastikan seluruh PTK aktif memiliki baris kuota pada tahun berjalan
    await runInBatches(activeTeachers, 10, (teacher) =>
      this.ensureTeacherQuota(schoolId, teacher.id, year)
    );

    // 2. Ambil daftar kuota tahun aktif (& tahun sebelumnya jika opsi carry-over dicentang)
    const [currentQuotas, prevYearQuotas] = await Promise.all([
      this.getSchoolQuotas(schoolId, year),
      includeCarryOverFromPrevYear
        ? this.getSchoolQuotas(schoolId, year - 1)
        : Promise.resolve<TeacherLeaveQuotaWithTeacher[]>([]),
    ]);

    const activeTeacherIds = new Set(activeTeachers.map((t) => t.id));
    const prevQuotaByTeacher = new Map<string, TeacherLeaveQuotaWithTeacher>(
      prevYearQuotas.map((q) => [q.teacherId, q])
    );

    const targetRows = currentQuotas.filter((q) => activeTeacherIds.has(q.teacherId));
    let updatedCount = 0;
    let skippedProtectedCount = 0;

    const defaultRegulationNote = `Jatah default regulasi (${DEFAULT_ANNUAL_LEAVE_QUOTA} hari/tahun)`;

    await runInBatches(targetRows, 10, async (row) => {
      let nextAnnualQuota = row.annualQuota;
      if (mode === 'ALL_ACTIVE') {
        nextAnnualQuota = DEFAULT_ANNUAL_LEAVE_QUOTA;
      } else if (mode === 'MISSING_OR_ZERO' && row.annualQuota <= 0) {
        nextAnnualQuota = DEFAULT_ANNUAL_LEAVE_QUOTA;
      }

      let nextCarriedOver = row.carriedOver;
      if (includeCarryOverFromPrevYear) {
        const prev = prevQuotaByTeacher.get(row.teacherId);
        const prevRemaining = prev ? Math.max(0, Number(prev.remainingDays) || 0) : 0;
        nextCarriedOver = Math.min(MAX_CARRY_OVER_LEAVE_DAYS, prevRemaining);
      }

      // Lindungi integritas data: total kuota tersedia tidak boleh lebih kecil dari hari yang sudah terpakai
      if (nextAnnualQuota + nextCarriedOver < row.usedDays) {
        skippedProtectedCount += 1;
        return;
      }

      const needsUpdate =
        nextAnnualQuota !== row.annualQuota ||
        nextCarriedOver !== row.carriedOver ||
        (!row.notes && nextAnnualQuota === DEFAULT_ANNUAL_LEAVE_QUOTA);

      if (!needsUpdate) return;

      const nextNotes =
        row.notes && row.notes.trim().length > 0
          ? row.notes
          : includeCarryOverFromPrevYear && nextCarriedOver > 0
            ? `${defaultRegulationNote} + sisa ${year - 1} (${nextCarriedOver} hari)`
            : defaultRegulationNote;

      await this.updateTeacherQuota({
        quotaId: row.id,
        schoolId,
        annualQuota: nextAnnualQuota,
        carriedOver: nextCarriedOver,
        notes: nextNotes,
      });

      updatedCount += 1;
    });

    return {
      totalActiveTeachers: activeTeachers.length,
      updatedCount,
      skippedProtectedCount,
    };
  },

  async updateTeacherQuota(params: {
    quotaId: string;
    schoolId: string;
    annualQuota: number;
    carriedOver: number;
    notes: string | null;
  }): Promise<TeacherLeaveQuota> {
    const { data, error } = await supabase
      .from('teacher_leave_quotas')
      .update({
        annualQuota: params.annualQuota,
        carriedOver: params.carriedOver,
        notes: params.notes,
        updatedAt: new Date().toISOString(),
      })
      .eq('id', params.quotaId)
      .eq('schoolId', params.schoolId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return normalizeLeaveQuota((data ?? {}) as Record<string, unknown>);
  },

  async getSchoolQuotas(
    schoolId: string,
    year: number
  ): Promise<TeacherLeaveQuotaWithTeacher[]> {
    const { data, error } = await supabase
      .from('teacher_leave_quotas')
      .select(
        `
        *,
        teacher:teachers!teacher_leave_quotas_teacherId_fkey (
          id, fullName, nip, nuptk, photoUrl
        )
      `
      )
      .eq('schoolId', schoolId)
      .eq('year', year)
      .order('updatedAt', { ascending: false });

    if (error) throw new Error(error.message);

    const rows = (data as unknown as Array<Record<string, unknown>>) ?? [];
    return rows.map((row) => ({
      ...normalizeLeaveQuota(row),
      teacher: (row.teacher as TeacherSummaryRef | null) ?? null,
    }));
  },

  async getLeaveRequests(params: {
    schoolId: string;
    teacherId?: string;
    status?: LeaveStatus | 'ALL';
    year?: number;
  }): Promise<TeacherLeaveRequest[]> {
    let query = supabase
      .from('teacher_leave_requests')
      .select(
        `
        *,
        teacher:teachers!teacher_leave_requests_teacherId_fkey (
          id, fullName, nip, nuptk, photoUrl
        ),
        substituteTeacher:teachers!teacher_leave_requests_substituteTeacherId_fkey (
          id, fullName, nip, nuptk, photoUrl
        )
      `
      )
      .eq('schoolId', params.schoolId)
      .order('createdAt', { ascending: false });

    if (params.teacherId) {
      query = query.eq('teacherId', params.teacherId);
    }
    if (params.status && params.status !== 'ALL') {
      query = query.eq('status', params.status);
    }
    if (params.year) {
      query = query
        .gte('startDate', `${params.year}-01-01`)
        .lte('startDate', `${params.year}-12-31`);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const rows = (data as unknown as TeacherLeaveRequest[]) ?? [];
    if (rows.length === 0) return [];

    // Ambil profil verifier & reviewer dalam 1 batch query tanpa bergantung pada FK hint PostgREST
    const reviewerIds = Array.from(
      new Set(
        rows
          .flatMap((row) => [row.verifiedBy, row.reviewedBy])
          .filter((id): id is string => Boolean(id))
      )
    );

    const userMap = new Map<string, UserSummaryRef>();
    if (reviewerIds.length > 0) {
      const { data: usersData } = await supabase
        .from('users')
        .select('id, fullName, role')
        .in('id', reviewerIds);

      if (usersData) {
        for (const u of usersData as UserSummaryRef[]) {
          userMap.set(u.id, u);
        }
      }
    }

    return rows.map((row) => ({
      ...row,
      verifier: row.verifiedBy ? userMap.get(row.verifiedBy) ?? null : null,
      reviewer: row.reviewedBy ? userMap.get(row.reviewedBy) ?? null : null,
    }));
  },

  async uploadLeaveAttachment(
    schoolId: string,
    teacherId: string,
    file: File
  ): Promise<{ storagePath: string; fileName: string }> {
    if (!ALLOWED_ATTACHMENT_MIME.has(file.type)) {
      throw new Error('Format file harus PDF, JPG, PNG, atau WEBP.');
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error('Ukuran lampiran maksimal 2 MB.');
    }

    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${schoolId}/leaves/${teacherId}/${Date.now()}_${sanitizedName}`;

    const { error } = await supabase.storage
      .from('attendance-attachments')
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type,
      });

    if (error) throw new Error(error.message);
    return { storagePath, fileName: file.name };
  },

  async getAttachmentSignedUrl(storagePath: string): Promise<string> {
    if (storagePath.startsWith('http://') || storagePath.startsWith('https://')) {
      return storagePath;
    }

    const { data, error } = await supabase.storage
      .from('attendance-attachments')
      .createSignedUrl(storagePath, 3600);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'Gagal membuka pratinjau lampiran.');
    }
    return data.signedUrl;
  },

  async submitLeaveRequest(payload: SubmitTeacherLeavePayload): Promise<TeacherLeaveRequest> {
    const { data, error } = await supabase.rpc('submit_teacher_leave_request', {
      p_school_id: payload.schoolId,
      p_teacher_id: payload.teacherId,
      p_leave_type: payload.leaveType,
      p_start_date: payload.startDate,
      p_end_date: payload.endDate,
      p_reason: payload.reason,
      p_attachment_url: payload.attachmentUrl ?? null,
      p_attachment_name: payload.attachmentName ?? null,
      p_substitute_teacher_id: payload.substituteTeacherId ?? null,
      p_delegation_notes: payload.delegationNotes ?? null,
      p_academic_year_id: payload.academicYearId ?? null,
      p_semester_id: payload.semesterId ?? null,
    });

    if (error) throw new Error(error.message);
    return data as TeacherLeaveRequest;
  },

  async reviewLeaveRequest(payload: ReviewTeacherLeavePayload): Promise<TeacherLeaveRequest> {
    const { data, error } = await supabase.rpc('review_teacher_leave_request', {
      p_leave_request_id: payload.leaveRequestId,
      p_action: payload.action,
      p_notes: payload.notes ?? null,
    });

    if (error) throw new Error(error.message);
    return data as TeacherLeaveRequest;
  },
};