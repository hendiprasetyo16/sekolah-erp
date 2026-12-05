-- ============================================================================
-- ERP SEKOLAH v23.2.0-BASECOMPAT (v23.1.5 + device binding v23.2.0 + patch P1,P2) — CONSOLIDATED, HARDENED & BUG-FIXED PRODUCTION SQL
-- Pembaruan & Perbaikan dari v23.1.4-OPT:
-- 1. [RLS-AMBIGUITY-FIX] Memperbaiki 12 policy SELECT pada tabel siswa, nilai,
-- presensi, keuangan, & perpustakaan yang terdampak ambiguitas referensi kolom
-- ("id" / "studentId" / "teacherId") pada subquery user_student_links.
-- 2. [PRIVILEGE-ESCALATION-FIX] Memperketat trigger protect_teacher_privilege_fields()
-- agar PTK biasa tidak dapat memodifikasi tugasTambahan, NIP, NUPTK, NIK,
-- status sertifikasi, status aktif, maupun jabatan mereka sendiri.
-- 3. [WA-CONFIG & STORAGE-HARDENING] Membatasi akses baca konfigurasi API/token
-- WhatsApp Gateway khusus Admin/KS/TU, membatasi akses baca lampiran izin,
-- serta memisahkan izin hapus foto PTK khusus Admin/KS.
-- 4. [CLEAN-CONSOLIDATED] Seluruh patch digabung utuh dalam satu transaksi
-- tunggal (`BEGIN; ... COMMIT;`), bersih dari indeks duplikat, dan aman
-- dijalankan ulang (idempotent & non-destruktif) di Supabase.
-- ============================================================================
BEGIN;

-- ============================================================================
-- 01. EXTENSIONS & PEMBERSIHAN FUNGSI/TRIGGER LAMA (NON-DESTRUKTIF TERHADAP DATA)
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DROP TRIGGER IF EXISTS trg_audit_auth_password_update ON auth.users;

DROP FUNCTION IF EXISTS public.library_loan_trigger() CASCADE;
DROP FUNCTION IF EXISTS public.sync_library_book_copies(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.library_book_total_copies_trigger() CASCADE;
DROP FUNCTION IF EXISTS public.payment_change_trigger() CASCADE;
DROP FUNCTION IF EXISTS public.recalculate_student_bill(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.student_bill_amount_change_trigger() CASCADE;
DROP FUNCTION IF EXISTS public.inventory_transaction_trigger() CASCADE;
DROP FUNCTION IF EXISTS public.inventory_item_initial_stock_trigger() CASCADE;
DROP FUNCTION IF EXISTS public.inventory_item_quantity_sync_trigger() CASCADE;
DROP FUNCTION IF EXISTS public.sync_inventory_quantity(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.protect_school_sensitive_settings() CASCADE;
DROP FUNCTION IF EXISTS public.protect_user_security_fields() CASCADE;
DROP FUNCTION IF EXISTS public.protect_teacher_privilege_fields() CASCADE;
DROP FUNCTION IF EXISTS public.protect_attendance_approval() CASCADE;
DROP FUNCTION IF EXISTS public.protect_teacher_attendance_integrity() CASCADE;
DROP FUNCTION IF EXISTS public.protect_teacher_leave_mutation() CASCADE;
DROP FUNCTION IF EXISTS public.protect_teacher_leave_quota_mutation() CASCADE;
DROP FUNCTION IF EXISTS public.append_special_event_note_to_attendance() CASCADE;
DROP FUNCTION IF EXISTS public.update_updated_at_column() CASCADE;
DROP FUNCTION IF EXISTS public.erp_set_updated_at() CASCADE;
DROP FUNCTION IF EXISTS public.auto_delete_auth_on_student_delete() CASCADE;
DROP FUNCTION IF EXISTS public.auto_delete_auth_on_teacher_delete() CASCADE;
DROP FUNCTION IF EXISTS public.sync_new_teacher_desktop_attendance() CASCADE;
DROP FUNCTION IF EXISTS public.init_teacher_leave_quota_on_insert() CASCADE;
DROP FUNCTION IF EXISTS public.trg_fn_audit_auth_password_change() CASCADE;

-- RPC & Business Logic Functions (Seluruh Variasi Signature Lama & Baru)
DROP FUNCTION IF EXISTS public.resolve_user_email(TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_student_wa_recipient(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.get_school_teachers_directory(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.check_teacher_attendance_allowed(DATE) CASCADE;
DROP FUNCTION IF EXISTS public.check_teacher_attendance_allowed(UUID, DATE) CASCADE;
DROP FUNCTION IF EXISTS public.calculate_school_work_days(UUID, DATE, DATE) CASCADE;
DROP FUNCTION IF EXISTS public.calculate_school_work_days(UUID, DATE, DATE, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS public.ensure_teacher_leave_quota(UUID, UUID, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.submit_teacher_leave_request(UUID, UUID, TEXT, DATE, DATE, TEXT, TEXT, TEXT, UUID, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.submit_teacher_leave_request(TEXT, DATE, DATE, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.review_teacher_leave_request(UUID, TEXT, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.set_active_academic_year(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.set_active_semester(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.erp_set_active_academic_year(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.create_school_for_current_user(JSONB) CASCADE;
DROP FUNCTION IF EXISTS public.setup_new_tenant(TEXT, TEXT, TEXT, INTEGER, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.set_teacher_desktop_attendance(UUID, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS public.set_teacher_desktop_attendance(TEXT, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS public.set_school_desktop_attendance_global(UUID, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS public.set_school_desktop_attendance_global(TEXT, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS public.submit_teacher_gps_attendance(TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, BOOLEAN, TEXT[], JSONB, UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.bulk_import_students(JSONB) CASCADE;
DROP FUNCTION IF EXISTS public.bulk_import_teachers(JSONB) CASCADE;
DROP FUNCTION IF EXISTS public.clean_dapodik_str(TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.parse_dapodik_bool(TEXT, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS public.get_class_grade_rankings(UUID, UUID, UUID, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.sync_report_attendance_from_daily(UUID, UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.get_report_signers(UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.set_semester_report_dates(UUID, UUID, DATE, DATE, TEXT, BOOLEAN) CASCADE;
DROP FUNCTION IF EXISTS public.get_report_print_context(UUID, UUID, UUID, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.update_own_teacher_photo(UUID, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.set_teacher_photo_retention_days(UUID, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.extract_request_ip() CASCADE;
DROP FUNCTION IF EXISTS public.extract_request_user_agent() CASCADE;
DROP FUNCTION IF EXISTS public.record_user_login_activity() CASCADE;
DROP FUNCTION IF EXISTS public.record_user_login_activity(TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.record_user_login_activity(TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.record_password_change_activity(UUID, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.record_password_change_activity(UUID, TEXT, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_teacher_security_audit_list(UUID, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_teacher_security_audit_list(UUID, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_student_parent_security_audit_list(UUID, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_user_security_audit_logs(UUID, UUID, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.get_user_security_audit_logs(UUID, UUID, INTEGER, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_user_security_audit_logs(UUID, UUID, INTEGER, TEXT, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.deduplicate_parent_accounts() CASCADE;

-- Security, Geodesic & Multi-Role Helper Functions
DROP FUNCTION IF EXISTS public.calculate_haversine_meters(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) CASCADE;
DROP FUNCTION IF EXISTS public.is_own_school_storage_folder(TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_school_timezone(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.map_tugas_tambahan_to_roles(TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_user_all_roles() CASCADE;
DROP FUNCTION IF EXISTS public.get_user_school_id() CASCADE;
DROP FUNCTION IF EXISTS public.get_user_role() CASCADE;
DROP FUNCTION IF EXISTS public.is_user_active() CASCADE;
DROP FUNCTION IF EXISTS public.is_super_admin() CASCADE;
DROP FUNCTION IF EXISTS public.is_school_admin() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_users() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_academic() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_students() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_student_attendance() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_finance() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_inventory() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_library() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_can_manage_administration() CASCADE;
DROP FUNCTION IF EXISTS public.current_user_is_parent_or_student() CASCADE;
DROP FUNCTION IF EXISTS public.erp_current_user_role() CASCADE;
DROP FUNCTION IF EXISTS public.erp_current_user_school_id() CASCADE;
DROP FUNCTION IF EXISTS public.erp_has_school_access(UUID, BOOLEAN) CASCADE;

-- ============================================================================
-- 02. CORE TENANT & AKADEMIK DASAR (IDEMPOTENT CREATE + ADD COLUMN)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.schools (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "name" TEXT NOT NULL,
 "npsn" TEXT NOT NULL,
 "level" TEXT NOT NULL DEFAULT 'BELUM_DIATUR',
 "type" TEXT NOT NULL DEFAULT 'BELUM_DIATUR',
 "address" TEXT NOT NULL DEFAULT '-',
 "city" TEXT NOT NULL DEFAULT '-',
 "reportCity" TEXT,
 "province" TEXT NOT NULL DEFAULT '-',
 "postalCode" TEXT,
 "phone" TEXT,
 "email" TEXT,
 "logoUrl" TEXT,
 "principalName" TEXT,
 "principalNip" TEXT,
 "principalSignatureUrl" TEXT,
 "schoolStampUrl" TEXT,
 "latitude" DOUBLE PRECISION,
 "longitude" DOUBLE PRECISION,
 "attendanceRadiusMeters" INTEGER NOT NULL DEFAULT 200,
 "workStartTime" TEXT NOT NULL DEFAULT '07:30',
 "workEndTime" TEXT NOT NULL DEFAULT '14:30',
 "workDaysMode" TEXT NOT NULL DEFAULT 'SIX_DAYS',
 "lateToleranceMinutes" INTEGER NOT NULL DEFAULT 0,
 "requireSelfieCheckIn" BOOLEAN NOT NULL DEFAULT true,
 "requireSelfieCheckOut" BOOLEAN NOT NULL DEFAULT true,
 "allowDesktopAttendanceGlobal" BOOLEAN NOT NULL DEFAULT false,
 "defaultAnnualLeaveQuota" INTEGER NOT NULL DEFAULT 12,
 "maxLeaveCarryOverDays" INTEGER NOT NULL DEFAULT 6,
 "studentWorkStartTime" TEXT NOT NULL DEFAULT '07:00',
 "studentLateToleranceMinutes" INTEGER NOT NULL DEFAULT 15,
 "studentWorkEndTime" TEXT NOT NULL DEFAULT '14:00',
 "studentCheckOutStartTime" TEXT NOT NULL DEFAULT '12:00',
 "enableStudentKiosk" BOOLEAN NOT NULL DEFAULT true,
 "enableStudentClassAttendance" BOOLEAN NOT NULL DEFAULT true,
 "enableStudentCheckOut" BOOLEAN NOT NULL DEFAULT true,
 "settings" JSONB NOT NULL DEFAULT '{}'::jsonb,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT schools_pkey PRIMARY KEY ("id")
);

ALTER TABLE public.schools
 ADD COLUMN IF NOT EXISTS "level" TEXT NOT NULL DEFAULT 'BELUM_DIATUR',
 ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'BELUM_DIATUR',
 ADD COLUMN IF NOT EXISTS "address" TEXT NOT NULL DEFAULT '-',
 ADD COLUMN IF NOT EXISTS "city" TEXT NOT NULL DEFAULT '-',
 ADD COLUMN IF NOT EXISTS "reportCity" TEXT,
 ADD COLUMN IF NOT EXISTS "province" TEXT NOT NULL DEFAULT '-',
 ADD COLUMN IF NOT EXISTS "postalCode" TEXT,
 ADD COLUMN IF NOT EXISTS "phone" TEXT,
 ADD COLUMN IF NOT EXISTS "email" TEXT,
 ADD COLUMN IF NOT EXISTS "logoUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "principalName" TEXT,
 ADD COLUMN IF NOT EXISTS "principalNip" TEXT,
 ADD COLUMN IF NOT EXISTS "principalSignatureUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "schoolStampUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "attendanceRadiusMeters" INTEGER NOT NULL DEFAULT 200,
 ADD COLUMN IF NOT EXISTS "workStartTime" TEXT NOT NULL DEFAULT '07:30',
 ADD COLUMN IF NOT EXISTS "workEndTime" TEXT NOT NULL DEFAULT '14:30',
 ADD COLUMN IF NOT EXISTS "workDaysMode" TEXT NOT NULL DEFAULT 'SIX_DAYS',
 ADD COLUMN IF NOT EXISTS "lateToleranceMinutes" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "requireSelfieCheckIn" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "requireSelfieCheckOut" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "allowDesktopAttendanceGlobal" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "defaultAnnualLeaveQuota" INTEGER NOT NULL DEFAULT 12,
 ADD COLUMN IF NOT EXISTS "maxLeaveCarryOverDays" INTEGER NOT NULL DEFAULT 6,
 ADD COLUMN IF NOT EXISTS "studentWorkStartTime" TEXT NOT NULL DEFAULT '07:00',
 ADD COLUMN IF NOT EXISTS "studentLateToleranceMinutes" INTEGER NOT NULL DEFAULT 15,
 ADD COLUMN IF NOT EXISTS "studentWorkEndTime" TEXT NOT NULL DEFAULT '14:00',
 ADD COLUMN IF NOT EXISTS "studentCheckOutStartTime" TEXT NOT NULL DEFAULT '12:00',
 ADD COLUMN IF NOT EXISTS "enableStudentKiosk" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "enableStudentClassAttendance" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "enableStudentCheckOut" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "settings" JSONB NOT NULL DEFAULT '{}'::jsonb,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS schools_npsn_key ON public.schools ("npsn");

CREATE TABLE IF NOT EXISTS public.academic_years (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "name" TEXT NOT NULL,
 "startYear" INTEGER NOT NULL,
 "endYear" INTEGER NOT NULL,
 "isActive" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT academic_years_pkey PRIMARY KEY ("id"),
 CONSTRAINT academic_years_year_check CHECK ("endYear" = "startYear" + 1),
 CONSTRAINT academic_years_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE public.academic_years
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS academic_years_school_year_key
 ON public.academic_years ("schoolId", "startYear", "endYear");
CREATE UNIQUE INDEX IF NOT EXISTS academic_years_one_active_per_school
 ON public.academic_years ("schoolId") WHERE ("isActive" = true);
CREATE UNIQUE INDEX IF NOT EXISTS academic_years_school_id_key
 ON public.academic_years ("schoolId", "id");

CREATE TABLE IF NOT EXISTS public.semesters (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "type" TEXT NOT NULL,
 "startDate" DATE NOT NULL,
 "endDate" DATE NOT NULL,
 "stsReportDate" DATE,
 "sasReportDate" DATE,
 "isActive" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT semesters_pkey PRIMARY KEY ("id"),
 CONSTRAINT semesters_type_check CHECK ("type" IN ('GANJIL', 'GENAP')),
 CONSTRAINT semesters_date_check CHECK ("endDate" > "startDate"),
 CONSTRAINT semesters_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT semesters_academic_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT
);

ALTER TABLE public.semesters
 ADD COLUMN IF NOT EXISTS "stsReportDate" DATE,
 ADD COLUMN IF NOT EXISTS "sasReportDate" DATE,
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.semesters_academic_year_idx;
CREATE UNIQUE INDEX IF NOT EXISTS semesters_academic_year_type_key
 ON public.semesters ("academicYearId", "type");
CREATE UNIQUE INDEX IF NOT EXISTS semesters_one_active_per_year
 ON public.semesters ("academicYearId") WHERE ("isActive" = true);
CREATE UNIQUE INDEX IF NOT EXISTS semesters_one_active_per_school
 ON public.semesters ("schoolId") WHERE ("isActive" = true);
CREATE UNIQUE INDEX IF NOT EXISTS semesters_school_id_key
 ON public.semesters ("schoolId", "id");

-- ============================================================================
-- 03. AUTENTIKASI, OTORISASI, TELEMETRI KEAMANAN TERISOLASI & REFRESH TOKENS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.users (
 "id" UUID NOT NULL,
 "schoolId" UUID,
 "email" TEXT NOT NULL,
 "fullName" TEXT NOT NULL,
 "role" TEXT NOT NULL DEFAULT 'OPERATOR',
 "additionalRoles" TEXT[] NOT NULL DEFAULT '{}'::text[],
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "avatarUrl" TEXT,
 "lastLogin" TIMESTAMPTZ,
 "passwordChangedAt" TIMESTAMPTZ,
 "passwordChangeCount" INTEGER NOT NULL DEFAULT 0,
 "isFirstLogin" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT users_pkey PRIMARY KEY ("id"),
 CONSTRAINT users_school_id_key UNIQUE ("schoolId", "id"),
 CONSTRAINT users_auth_fkey
 FOREIGN KEY ("id") REFERENCES auth.users("id")
 ON DELETE CASCADE,
 CONSTRAINT users_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT
);

ALTER TABLE public.users
 ADD COLUMN IF NOT EXISTS "additionalRoles" TEXT[] NOT NULL DEFAULT '{}'::text[],
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "lastLogin" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "passwordChangedAt" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "passwordChangeCount" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "isFirstLogin" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
 IF NOT EXISTS (
 SELECT 1 FROM pg_constraint
 WHERE conrelid = 'public.users'::regclass AND conname = 'users_school_id_key'
 ) THEN
 ALTER TABLE public.users ADD CONSTRAINT users_school_id_key UNIQUE ("schoolId", "id");
 END IF;
END $$;

UPDATE public.users
SET "schoolId" = NULL, "additionalRoles" = '{}'::text[]
WHERE "role" = 'SUPER_ADMIN' AND ("schoolId" IS NOT NULL OR "additionalRoles" <> '{}'::text[]);

-- [PATCH P1] Dulu: akun non-admin tanpa schoolId diam-diam dinaikkan jadi ADMIN
-- (risiko eskalasi hak akses pada data lama). Sekarang: migrasi dibatalkan agar
-- akun tersebut diperbaiki manual. Tidak ada efek pada database kosong/bersih.
DO $guard$
DECLARE
  v_orphans INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_orphans
  FROM public.users
  WHERE "role" NOT IN ('SUPER_ADMIN', 'ADMIN') AND "schoolId" IS NULL;

  IF v_orphans > 0 THEN
    RAISE EXCEPTION 'Migrasi dibatalkan: % akun non-admin tidak punya schoolId. Isi schoolId atau nonaktifkan akun tersebut secara manual, lalu jalankan ulang.', v_orphans;
  END IF;
END
$guard$;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (
 "role" IN (
 'SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','BENDAHARA',
 'WALI_KELAS','GURU','STAFF_TU','STAFF_SARPRAS','STAFF_PERPUS',
 'ORANG_TUA','SISWA'
 )
);

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_additional_roles_check;
ALTER TABLE public.users ADD CONSTRAINT users_additional_roles_check CHECK (
 "additionalRoles" <@ ARRAY[
 'ADMIN','KEPALA_SEKOLAH','OPERATOR','BENDAHARA',
 'WALI_KELAS','GURU','STAFF_TU','STAFF_SARPRAS','STAFF_PERPUS'
 ]::text[]
);

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_scope_check;
ALTER TABLE public.users ADD CONSTRAINT users_scope_check CHECK (
 ("role" = 'SUPER_ADMIN' AND "schoolId" IS NULL AND "additionalRoles" = '{}'::text[])
 OR
 ("role" = 'ADMIN')
 OR
 ("role" NOT IN ('SUPER_ADMIN', 'ADMIN') AND "schoolId" IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON public.users (lower("email"));
CREATE INDEX IF NOT EXISTS users_school_active_idx ON public.users ("schoolId", "isActive");
CREATE INDEX IF NOT EXISTS users_school_role_idx ON public.users ("schoolId", "role");
CREATE INDEX IF NOT EXISTS users_additional_roles_gin_idx ON public.users USING GIN ("additionalRoles");

CREATE TABLE IF NOT EXISTS public.user_security_profiles (
 "userId" UUID NOT NULL,
 "lastLoginIp" TEXT,
 "lastLoginUserAgent" TEXT,
 "passwordChangedIp" TEXT,
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT user_security_profiles_pkey PRIMARY KEY ("userId"),
 CONSTRAINT user_security_profiles_user_fkey
 FOREIGN KEY ("userId") REFERENCES public.users("id")
 ON DELETE CASCADE
);

DO $$
BEGIN
 IF EXISTS (
 SELECT 1 FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'lastLoginIp'
 ) THEN
 EXECUTE $mig$
 INSERT INTO public.user_security_profiles ("userId", "lastLoginIp", "lastLoginUserAgent", "passwordChangedIp", "updatedAt")
 SELECT "id", "lastLoginIp", "lastLoginUserAgent", "passwordChangedIp", now()
 FROM public.users
 WHERE "lastLoginIp" IS NOT NULL OR "lastLoginUserAgent" IS NOT NULL OR "passwordChangedIp" IS NOT NULL
 ON CONFLICT ("userId") DO UPDATE SET
 "lastLoginIp" = COALESCE(EXCLUDED."lastLoginIp", public.user_security_profiles."lastLoginIp"),
 "lastLoginUserAgent" = COALESCE(EXCLUDED."lastLoginUserAgent", public.user_security_profiles."lastLoginUserAgent"),
 "passwordChangedIp" = COALESCE(EXCLUDED."passwordChangedIp", public.user_security_profiles."passwordChangedIp"),
 "updatedAt" = now()
 $mig$;

 EXECUTE 'REVOKE SELECT ("lastLoginIp", "lastLoginUserAgent", "passwordChangedIp") ON public.users FROM authenticated';
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.refresh_tokens (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "userId" UUID NOT NULL,
 "token" TEXT NOT NULL,
 "expiresAt" TIMESTAMPTZ NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT refresh_tokens_pkey PRIMARY KEY ("id"),
 CONSTRAINT refresh_tokens_user_fkey
 FOREIGN KEY ("userId") REFERENCES public.users("id")
 ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS refresh_tokens_token_key ON public.refresh_tokens ("token");
CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON public.refresh_tokens ("userId");

CREATE TABLE IF NOT EXISTS public.audit_logs (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "userId" UUID,
 "schoolId" UUID,
 "action" TEXT NOT NULL,
 "module" TEXT NOT NULL,
 "entityType" TEXT,
 "entityId" TEXT,
 "oldValues" JSONB,
 "newValues" JSONB,
 "ipAddress" TEXT,
 "userAgent" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT audit_logs_pkey PRIMARY KEY ("id"),
 CONSTRAINT audit_logs_user_fkey
 FOREIGN KEY ("userId") REFERENCES public.users("id")
 ON DELETE SET NULL,
 CONSTRAINT audit_logs_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE SET NULL
);

ALTER TABLE public.audit_logs
 ADD COLUMN IF NOT EXISTS "entityType" TEXT,
 ADD COLUMN IF NOT EXISTS "entityId" TEXT,
 ADD COLUMN IF NOT EXISTS "oldValues" JSONB,
 ADD COLUMN IF NOT EXISTS "newValues" JSONB,
 ADD COLUMN IF NOT EXISTS "ipAddress" TEXT,
 ADD COLUMN IF NOT EXISTS "userAgent" TEXT,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.audit_logs_school_idx;
CREATE INDEX IF NOT EXISTS audit_logs_school_action_created_idx
 ON public.audit_logs ("schoolId", "action", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS audit_logs_user_idx ON public.audit_logs ("userId");
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON public.audit_logs ("createdAt" DESC);

-- ============================================================================
-- 04. KEPEGAWAIAN, HISTORI FOTO PTK & KESISWAAN
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.teachers (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "userId" UUID,
 "nuptk" TEXT,
 "nip" TEXT,
 "nik" TEXT,
 "fullName" TEXT NOT NULL,
 "gender" TEXT NOT NULL,
 "birthDate" DATE,
 "birthPlace" TEXT,
 "religion" TEXT,
 "address" TEXT,
 "dusun" TEXT,
 "rt" TEXT,
 "rw" TEXT,
 "kelurahan" TEXT,
 "kecamatan" TEXT,
 "city" TEXT,
 "province" TEXT,
 "postalCode" TEXT,
 "telepon" TEXT,
 "phone" TEXT,
 "email" TEXT,
 "photoUrl" TEXT,
 "education" TEXT,
 "major" TEXT,
 "university" TEXT,
 "status" TEXT,
 "position" TEXT,
 "isCertified" BOOLEAN NOT NULL DEFAULT false,
 "certificationNumber" TEXT,
 "joinDate" DATE,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "allowDesktopAttendance" BOOLEAN NOT NULL DEFAULT false,
 "baseSalary" NUMERIC(15,2),
 "subjects" TEXT,
 "maxHoursPerWeek" INTEGER NOT NULL DEFAULT 24,
 "tugasTambahan" TEXT,
 "skCpns" TEXT,
 "tanggalCpns" DATE,
 "skPengangkatan" TEXT,
 "tmtPengangkatan" DATE,
 "lembagaPengangkatan" TEXT,
 "pangkatGolongan" TEXT,
 "sumberGaji" TEXT,
 "namaIbuKandung" TEXT,
 "statusPerkawinan" TEXT,
 "namaSuamiIstri" TEXT,
 "nipSuamiIstri" TEXT,
 "pekerjaanSuamiIstri" TEXT,
 "tmtPns" DATE,
 "sudahLisensiKepalaSekolah" BOOLEAN NOT NULL DEFAULT false,
 "pernahDiklatKepengawasan" BOOLEAN NOT NULL DEFAULT false,
 "keahlianBraille" BOOLEAN NOT NULL DEFAULT false,
 "keahlianBahasaIsyarat" BOOLEAN NOT NULL DEFAULT false,
 "npwp" TEXT,
 "namaWajibPajak" TEXT,
 "kewarganegaraan" TEXT DEFAULT 'Indonesia',
 "bank" TEXT,
 "nomorRekeningBank" TEXT,
 "rekeningAtasNama" TEXT,
 "noKk" TEXT,
 "karpeg" TEXT,
 "karisKarsu" TEXT,
 "lintang" TEXT,
 "bujur" TEXT,
 "nuks" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT teachers_pkey PRIMARY KEY ("id"),
 CONSTRAINT teachers_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT teachers_user_fkey
 FOREIGN KEY ("userId") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.teachers
 ADD COLUMN IF NOT EXISTS "dusun" TEXT,
 ADD COLUMN IF NOT EXISTS "rt" TEXT,
 ADD COLUMN IF NOT EXISTS "rw" TEXT,
 ADD COLUMN IF NOT EXISTS "kelurahan" TEXT,
 ADD COLUMN IF NOT EXISTS "kecamatan" TEXT,
 ADD COLUMN IF NOT EXISTS "city" TEXT,
 ADD COLUMN IF NOT EXISTS "province" TEXT,
 ADD COLUMN IF NOT EXISTS "postalCode" TEXT,
 ADD COLUMN IF NOT EXISTS "telepon" TEXT,
 ADD COLUMN IF NOT EXISTS "allowDesktopAttendance" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "tugasTambahan" TEXT,
 ADD COLUMN IF NOT EXISTS "skCpns" TEXT,
 ADD COLUMN IF NOT EXISTS "tanggalCpns" DATE,
 ADD COLUMN IF NOT EXISTS "skPengangkatan" TEXT,
 ADD COLUMN IF NOT EXISTS "tmtPengangkatan" DATE,
 ADD COLUMN IF NOT EXISTS "lembagaPengangkatan" TEXT,
 ADD COLUMN IF NOT EXISTS "pangkatGolongan" TEXT,
 ADD COLUMN IF NOT EXISTS "sumberGaji" TEXT,
 ADD COLUMN IF NOT EXISTS "namaIbuKandung" TEXT,
 ADD COLUMN IF NOT EXISTS "statusPerkawinan" TEXT,
 ADD COLUMN IF NOT EXISTS "namaSuamiIstri" TEXT,
 ADD COLUMN IF NOT EXISTS "nipSuamiIstri" TEXT,
 ADD COLUMN IF NOT EXISTS "pekerjaanSuamiIstri" TEXT,
 ADD COLUMN IF NOT EXISTS "tmtPns" DATE,
 ADD COLUMN IF NOT EXISTS "sudahLisensiKepalaSekolah" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "pernahDiklatKepengawasan" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "keahlianBraille" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "keahlianBahasaIsyarat" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "npwp" TEXT,
 ADD COLUMN IF NOT EXISTS "namaWajibPajak" TEXT,
 ADD COLUMN IF NOT EXISTS "kewarganegaraan" TEXT DEFAULT 'Indonesia',
 ADD COLUMN IF NOT EXISTS "bank" TEXT,
 ADD COLUMN IF NOT EXISTS "nomorRekeningBank" TEXT,
 ADD COLUMN IF NOT EXISTS "rekeningAtasNama" TEXT,
 ADD COLUMN IF NOT EXISTS "noKk" TEXT,
 ADD COLUMN IF NOT EXISTS "karpeg" TEXT,
 ADD COLUMN IF NOT EXISTS "karisKarsu" TEXT,
 ADD COLUMN IF NOT EXISTS "lintang" TEXT,
 ADD COLUMN IF NOT EXISTS "bujur" TEXT,
 ADD COLUMN IF NOT EXISTS "nuks" TEXT,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.teachers
SET "gender" = CASE
 WHEN upper(trim("gender")) IN ('P', 'PEREMPUAN', 'WANITA') THEN 'P'
 ELSE 'L'
END
WHERE "gender" IS NULL OR "gender" NOT IN ('L', 'P');

ALTER TABLE public.teachers DROP CONSTRAINT IF EXISTS teachers_gender_check;
ALTER TABLE public.teachers ADD CONSTRAINT teachers_gender_check CHECK ("gender" IN ('L', 'P'));

CREATE UNIQUE INDEX IF NOT EXISTS teachers_school_id_key ON public.teachers ("schoolId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS teachers_user_unique_key
 ON public.teachers ("userId") WHERE "userId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS teachers_school_nuptk_key
 ON public.teachers ("schoolId", "nuptk") WHERE "nuptk" IS NOT NULL AND trim("nuptk") <> '';
CREATE UNIQUE INDEX IF NOT EXISTS teachers_school_nip_key
 ON public.teachers ("schoolId", "nip") WHERE "nip" IS NOT NULL AND trim("nip") <> '';
CREATE UNIQUE INDEX IF NOT EXISTS teachers_school_nik_key
 ON public.teachers ("schoolId", "nik") WHERE "nik" IS NOT NULL AND trim("nik") <> '';
CREATE INDEX IF NOT EXISTS teachers_school_active_idx ON public.teachers ("schoolId", "isActive");
CREATE INDEX IF NOT EXISTS teachers_name_idx ON public.teachers ("fullName");
CREATE INDEX IF NOT EXISTS teachers_status_idx ON public.teachers ("schoolId", "status");
CREATE INDEX IF NOT EXISTS teachers_certified_idx ON public.teachers ("schoolId", "isCertified");

CREATE TABLE IF NOT EXISTS public.teacher_photo_history (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "teacherId" UUID NOT NULL,
 "photoUrl" TEXT NOT NULL,
 "storagePath" TEXT NOT NULL,
 "replacedBy" UUID,
 "replacedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "expiresAt" TIMESTAMPTZ NOT NULL,
 CONSTRAINT teacher_photo_history_pkey PRIMARY KEY ("id"),
 CONSTRAINT teacher_photo_history_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE,
 CONSTRAINT teacher_photo_history_teacher_fkey
 FOREIGN KEY ("teacherId") REFERENCES public.teachers("id")
 ON DELETE CASCADE,
 CONSTRAINT teacher_photo_history_replaced_by_fkey
 FOREIGN KEY ("replacedBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS teacher_photo_history_teacher_idx
 ON public.teacher_photo_history ("teacherId", "replacedAt" DESC);
CREATE INDEX IF NOT EXISTS teacher_photo_history_expires_idx
 ON public.teacher_photo_history ("expiresAt");

CREATE TABLE IF NOT EXISTS public.classes (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "name" TEXT NOT NULL,
 "gradeLevel" INTEGER NOT NULL,
 "major" TEXT,
 "homeroomTeacherId" UUID,
 "stsReportDate" DATE,
 "sasReportDate" DATE,
 "capacity" INTEGER NOT NULL DEFAULT 36,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT classes_pkey PRIMARY KEY ("id"),
 CONSTRAINT classes_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT classes_academic_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT classes_homeroom_teacher_fkey
 FOREIGN KEY ("schoolId", "homeroomTeacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE SET NULL ("homeroomTeacherId")
);

ALTER TABLE public.classes
 ADD COLUMN IF NOT EXISTS "major" TEXT,
 ADD COLUMN IF NOT EXISTS "homeroomTeacherId" UUID,
 ADD COLUMN IF NOT EXISTS "stsReportDate" DATE,
 ADD COLUMN IF NOT EXISTS "sasReportDate" DATE,
 ADD COLUMN IF NOT EXISTS "capacity" INTEGER NOT NULL DEFAULT 36,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS classes_school_id_key ON public.classes ("schoolId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS classes_school_year_name_key
 ON public.classes ("schoolId", "academicYearId", "name");
CREATE INDEX IF NOT EXISTS classes_year_idx ON public.classes ("academicYearId");
CREATE INDEX IF NOT EXISTS classes_homeroom_idx ON public.classes ("homeroomTeacherId");

CREATE TABLE IF NOT EXISTS public.students (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "nis" TEXT,
 "nisn" TEXT NOT NULL,
 "nik" TEXT NOT NULL,
 "noKk" TEXT,
 "fullName" TEXT NOT NULL,
 "nickname" TEXT,
 "gender" TEXT NOT NULL,
 "birthDate" DATE NOT NULL,
 "birthPlace" TEXT NOT NULL,
 "religion" TEXT,
 "address" TEXT NOT NULL,
 "rt" TEXT,
 "rw" TEXT,
 "dusun" TEXT,
 "kelurahan" TEXT,
 "kecamatan" TEXT,
 "city" TEXT NOT NULL,
 "province" TEXT NOT NULL,
 "postalCode" TEXT,
 "telepon" TEXT,
 "phone" TEXT,
 "email" TEXT,
 "photoUrl" TEXT,
 "status" TEXT NOT NULL DEFAULT 'AKTIF',
 "entryDate" DATE NOT NULL DEFAULT CURRENT_DATE,
 "classId" UUID,
 "skhun" TEXT,
 "noPesertaUn" TEXT,
 "noIjazah" TEXT,
 "noAktaLahir" TEXT,
 "anakKe" INTEGER,
 "jmlSaudara" INTEGER,
 "lintang" TEXT,
 "bujur" TEXT,
 "beratBadan" NUMERIC(8,2),
 "tinggiBadan" NUMERIC(8,2),
 "lingkarKepala" NUMERIC(8,2),
 "jarakSekolah" NUMERIC(10,2),
 "jenisTinggal" TEXT,
 "alatTransportasi" TEXT,
 "kebutuhanKhusus" TEXT,
 "sekolahAsal" TEXT,
 "bank" TEXT,
 "noRekening" TEXT,
 "namaRekening" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT students_pkey PRIMARY KEY ("id"),
 CONSTRAINT students_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT students_class_fkey
 FOREIGN KEY ("schoolId", "classId")
 REFERENCES public.classes("schoolId", "id")
 ON DELETE SET NULL ("classId")
);

ALTER TABLE public.students
 ADD COLUMN IF NOT EXISTS "noKk" TEXT,
 ADD COLUMN IF NOT EXISTS "nickname" TEXT,
 ADD COLUMN IF NOT EXISTS "rt" TEXT,
 ADD COLUMN IF NOT EXISTS "rw" TEXT,
 ADD COLUMN IF NOT EXISTS "dusun" TEXT,
 ADD COLUMN IF NOT EXISTS "kelurahan" TEXT,
 ADD COLUMN IF NOT EXISTS "kecamatan" TEXT,
 ADD COLUMN IF NOT EXISTS "postalCode" TEXT,
 ADD COLUMN IF NOT EXISTS "telepon" TEXT,
 ADD COLUMN IF NOT EXISTS "skhun" TEXT,
 ADD COLUMN IF NOT EXISTS "noPesertaUn" TEXT,
 ADD COLUMN IF NOT EXISTS "noIjazah" TEXT,
 ADD COLUMN IF NOT EXISTS "noAktaLahir" TEXT,
 ADD COLUMN IF NOT EXISTS "anakKe" INTEGER,
 ADD COLUMN IF NOT EXISTS "jmlSaudara" INTEGER,
 ADD COLUMN IF NOT EXISTS "lintang" TEXT,
 ADD COLUMN IF NOT EXISTS "bujur" TEXT,
 ADD COLUMN IF NOT EXISTS "beratBadan" NUMERIC(8,2),
 ADD COLUMN IF NOT EXISTS "tinggiBadan" NUMERIC(8,2),
 ADD COLUMN IF NOT EXISTS "lingkarKepala" NUMERIC(8,2),
 ADD COLUMN IF NOT EXISTS "jarakSekolah" NUMERIC(10,2),
 ADD COLUMN IF NOT EXISTS "jenisTinggal" TEXT,
 ADD COLUMN IF NOT EXISTS "alatTransportasi" TEXT,
 ADD COLUMN IF NOT EXISTS "kebutuhanKhusus" TEXT,
 ADD COLUMN IF NOT EXISTS "sekolahAsal" TEXT,
 ADD COLUMN IF NOT EXISTS "bank" TEXT,
 ADD COLUMN IF NOT EXISTS "noRekening" TEXT,
 ADD COLUMN IF NOT EXISTS "namaRekening" TEXT,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.students
SET "gender" = CASE
 WHEN upper(trim("gender")) IN ('P', 'PEREMPUAN', 'WANITA') THEN 'P'
 ELSE 'L'
END
WHERE "gender" IS NULL OR "gender" NOT IN ('L', 'P');

ALTER TABLE public.students DROP CONSTRAINT IF EXISTS students_gender_check;
ALTER TABLE public.students ADD CONSTRAINT students_gender_check CHECK ("gender" IN ('L', 'P'));

CREATE UNIQUE INDEX IF NOT EXISTS students_school_id_key ON public.students ("schoolId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS students_school_nisn_key ON public.students ("schoolId", "nisn");
CREATE UNIQUE INDEX IF NOT EXISTS students_school_nis_key
 ON public.students ("schoolId", "nis") WHERE "nis" IS NOT NULL AND trim("nis") <> '';
CREATE UNIQUE INDEX IF NOT EXISTS students_school_nik_key ON public.students ("schoolId", "nik");
CREATE INDEX IF NOT EXISTS students_school_status_idx ON public.students ("schoolId", "status");
CREATE INDEX IF NOT EXISTS students_school_class_idx ON public.students ("schoolId", "classId");
CREATE INDEX IF NOT EXISTS students_class_idx ON public.students ("classId");
CREATE INDEX IF NOT EXISTS students_name_idx ON public.students ("fullName");

CREATE TABLE IF NOT EXISTS public.student_class_history (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "classId" UUID NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT student_class_history_pkey PRIMARY KEY ("id"),
 CONSTRAINT student_history_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT student_history_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT student_history_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_history_class_fkey
 FOREIGN KEY ("schoolId", "classId")
 REFERENCES public.classes("schoolId", "id")
 ON DELETE RESTRICT
);

DELETE FROM public.student_class_history a
USING public.student_class_history b
WHERE a.ctid < b.ctid
 AND a."studentId" = b."studentId"
 AND a."academicYearId" = b."academicYearId";

CREATE UNIQUE INDEX IF NOT EXISTS student_history_unique
 ON public.student_class_history ("studentId", "academicYearId");
CREATE INDEX IF NOT EXISTS student_history_school_idx ON public.student_class_history ("schoolId");
CREATE INDEX IF NOT EXISTS student_history_year_idx ON public.student_class_history ("academicYearId");
CREATE INDEX IF NOT EXISTS student_history_class_idx ON public.student_class_history ("classId");

CREATE TABLE IF NOT EXISTS public.user_student_links (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "userId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "relationship" TEXT NOT NULL,
 "isPrimary" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT user_student_links_pkey PRIMARY KEY ("id"),
 CONSTRAINT user_student_links_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT user_student_links_user_fkey
 FOREIGN KEY ("schoolId", "userId")
 REFERENCES public.users("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT user_student_links_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE
);

DELETE FROM public.user_student_links a
USING public.user_student_links b
WHERE a.ctid < b.ctid
 AND a."userId" = b."userId"
 AND a."studentId" = b."studentId";

CREATE UNIQUE INDEX IF NOT EXISTS user_student_links_unique
 ON public.user_student_links ("userId", "studentId");
CREATE UNIQUE INDEX IF NOT EXISTS user_student_links_one_primary_per_student
 ON public.user_student_links ("studentId") WHERE ("isPrimary" = true);
CREATE INDEX IF NOT EXISTS user_student_links_school_idx ON public.user_student_links ("schoolId");
CREATE INDEX IF NOT EXISTS user_student_links_student_user_idx ON public.user_student_links ("studentId", "userId");

CREATE TABLE IF NOT EXISTS public.student_parents (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "relation" TEXT NOT NULL,
 "fullName" TEXT NOT NULL,
 "nik" TEXT,
 "birthYear" TEXT,
 "phone" TEXT,
 "email" TEXT,
 "education" TEXT,
 "occupation" TEXT,
 "monthlyIncome" TEXT,
 "isAlive" BOOLEAN NOT NULL DEFAULT true,
 "address" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT student_parents_pkey PRIMARY KEY ("id"),
 CONSTRAINT student_parents_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT student_parents_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE
);

ALTER TABLE public.student_parents
 ADD COLUMN IF NOT EXISTS "nik" TEXT,
 ADD COLUMN IF NOT EXISTS "birthYear" TEXT,
 ADD COLUMN IF NOT EXISTS "phone" TEXT,
 ADD COLUMN IF NOT EXISTS "email" TEXT,
 ADD COLUMN IF NOT EXISTS "education" TEXT,
 ADD COLUMN IF NOT EXISTS "occupation" TEXT,
 ADD COLUMN IF NOT EXISTS "monthlyIncome" TEXT,
 ADD COLUMN IF NOT EXISTS "isAlive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "address" TEXT,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DELETE FROM public.student_parents a
USING public.student_parents b
WHERE a.ctid < b.ctid
 AND a."studentId" = b."studentId"
 AND a."relation" = b."relation";

CREATE UNIQUE INDEX IF NOT EXISTS student_parents_student_relation_key
 ON public.student_parents ("studentId", "relation");
CREATE INDEX IF NOT EXISTS parents_school_idx ON public.student_parents ("schoolId");

CREATE TABLE IF NOT EXISTS public.student_economics (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "hasKip" BOOLEAN NOT NULL DEFAULT false,
 "kipNumber" TEXT,
 "namaKip" TEXT,
 "layakPip" BOOLEAN NOT NULL DEFAULT false,
 "alasanLayakPip" TEXT,
 "hasKks" BOOLEAN NOT NULL DEFAULT false,
 "kksNumber" TEXT,
 "hasPkh" BOOLEAN NOT NULL DEFAULT false,
 "isDtks" BOOLEAN NOT NULL DEFAULT false,
 "houseOwnership" TEXT,
 "houseCondition" TEXT,
 "dependentsCount" INTEGER,
 "isOrphan" BOOLEAN NOT NULL DEFAULT false,
 "orphanType" TEXT,
 "pipScore" NUMERIC(8,2),
 "economicCategory" TEXT,
 "scoringDetails" JSONB,
 "desil" INTEGER,
 "scoredAt" TIMESTAMPTZ,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT student_economics_pkey PRIMARY KEY ("id"),
 CONSTRAINT student_economics_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT student_economics_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE
);

ALTER TABLE public.student_economics
 ADD COLUMN IF NOT EXISTS "namaKip" TEXT,
 ADD COLUMN IF NOT EXISTS "layakPip" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "alasanLayakPip" TEXT,
 ADD COLUMN IF NOT EXISTS "hasKks" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "kksNumber" TEXT,
 ADD COLUMN IF NOT EXISTS "hasPkh" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "isDtks" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "houseOwnership" TEXT,
 ADD COLUMN IF NOT EXISTS "houseCondition" TEXT,
 ADD COLUMN IF NOT EXISTS "dependentsCount" INTEGER,
 ADD COLUMN IF NOT EXISTS "isOrphan" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "orphanType" TEXT,
 ADD COLUMN IF NOT EXISTS "pipScore" NUMERIC(8,2),
 ADD COLUMN IF NOT EXISTS "economicCategory" TEXT,
 ADD COLUMN IF NOT EXISTS "scoringDetails" JSONB,
 ADD COLUMN IF NOT EXISTS "desil" INTEGER,
 ADD COLUMN IF NOT EXISTS "scoredAt" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DELETE FROM public.student_economics a
USING public.student_economics b
WHERE a.ctid < b.ctid
 AND a."studentId" = b."studentId";

CREATE UNIQUE INDEX IF NOT EXISTS student_economics_student_key ON public.student_economics ("studentId");
CREATE INDEX IF NOT EXISTS economics_school_idx ON public.student_economics ("schoolId");

CREATE TABLE IF NOT EXISTS public.student_achievements (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "academicYearId" UUID,
 "semesterId" UUID,
 "title" TEXT NOT NULL,
 "category" TEXT NOT NULL DEFAULT 'NON_AKADEMIK',
 "level" TEXT NOT NULL DEFAULT 'SEKOLAH',
 "rank" TEXT,
 "year" INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER,
 "organizer" TEXT,
 "notes" TEXT,
 "certificateUrl" TEXT,
 "showOnReport" BOOLEAN NOT NULL DEFAULT true,
 "createdBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT student_achievements_pkey PRIMARY KEY ("id"),
 CONSTRAINT student_achievements_category_check
 CHECK ("category" IN ('AKADEMIK', 'NON_AKADEMIK', 'OLAHRAGA', 'SENI', 'KEAGAMAAN', 'LAINNYA')),
 CONSTRAINT student_achievements_level_check
 CHECK ("level" IN ('SEKOLAH', 'KECAMATAN', 'KABUPATEN', 'PROVINSI', 'NASIONAL', 'INTERNASIONAL')),
 CONSTRAINT student_achievements_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE,
 CONSTRAINT student_achievements_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT student_achievements_ay_fkey
 FOREIGN KEY ("academicYearId") REFERENCES public.academic_years("id")
 ON DELETE SET NULL,
 CONSTRAINT student_achievements_semester_fkey
 FOREIGN KEY ("semesterId") REFERENCES public.semesters("id")
 ON DELETE SET NULL,
 CONSTRAINT student_achievements_created_by_fkey
 FOREIGN KEY ("createdBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.student_achievements
 ADD COLUMN IF NOT EXISTS "academicYearId" UUID,
 ADD COLUMN IF NOT EXISTS "semesterId" UUID,
 ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'NON_AKADEMIK',
 ADD COLUMN IF NOT EXISTS "level" TEXT NOT NULL DEFAULT 'SEKOLAH',
 ADD COLUMN IF NOT EXISTS "rank" TEXT,
 ADD COLUMN IF NOT EXISTS "organizer" TEXT,
 ADD COLUMN IF NOT EXISTS "notes" TEXT,
 ADD COLUMN IF NOT EXISTS "certificateUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "showOnReport" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS student_achievements_student_idx
 ON public.student_achievements ("studentId");
CREATE INDEX IF NOT EXISTS student_achievements_report_idx
 ON public.student_achievements ("schoolId", "studentId", "showOnReport");

-- ============================================================================
-- 05. MODUL PENGAJUAN CUTI RESMI PEGAWAI / GURU (NON-REDUNDANT v23.1)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_leave_quotas (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "teacherId" UUID NOT NULL,
 "year" INTEGER NOT NULL,
 "annualQuota" INTEGER NOT NULL DEFAULT 12,
 "carryOverDays" INTEGER NOT NULL DEFAULT 0,
 "usedDays" INTEGER NOT NULL DEFAULT 0,
 "pendingDays" INTEGER NOT NULL DEFAULT 0,
 "notes" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT teacher_leave_quotas_pkey PRIMARY KEY ("id"),
 CONSTRAINT teacher_leave_quotas_year_check
 CHECK ("year" BETWEEN 2020 AND 2150),
 CONSTRAINT teacher_leave_quotas_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE,
 CONSTRAINT uq_teacher_leave_quota_year UNIQUE ("schoolId", "teacherId", "year")
);

ALTER TABLE public.teacher_leave_quotas
 ADD COLUMN IF NOT EXISTS "annualQuota" INTEGER NOT NULL DEFAULT 12,
 ADD COLUMN IF NOT EXISTS "carryOverDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "usedDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "pendingDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "notes" TEXT,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

-- Pre-clean nilai kuota lama sebelum validasi constraint
UPDATE public.teacher_leave_quotas
SET
 "annualQuota" = GREATEST(COALESCE("annualQuota", 12), 0),
 "carryOverDays" = LEAST(GREATEST(COALESCE("carryOverDays", 0), 0), 6),
 "usedDays" = GREATEST(COALESCE("usedDays", 0), 0),
 "pendingDays" = GREATEST(COALESCE("pendingDays", 0), 0);

UPDATE public.teacher_leave_quotas
SET "annualQuota" = ("usedDays" + "pendingDays") - "carryOverDays"
WHERE ("usedDays" + "pendingDays") > ("annualQuota" + "carryOverDays");

ALTER TABLE public.teacher_leave_quotas
 DROP CONSTRAINT IF EXISTS teacher_leave_quotas_carry_over_check,
 DROP CONSTRAINT IF EXISTS teacher_leave_quotas_values_check,
 DROP CONSTRAINT IF EXISTS teacher_leave_quotas_teacher_fkey,
 DROP CONSTRAINT IF EXISTS "teacher_leave_quotas_teacherId_fkey",
 DROP CONSTRAINT IF EXISTS teacher_leave_quotas_teacherid_fkey,
 DROP CONSTRAINT IF EXISTS teacher_leave_quotas_teacher_id_fkey;

ALTER TABLE public.teacher_leave_quotas
 ADD CONSTRAINT teacher_leave_quotas_carry_over_check
 CHECK ("carryOverDays" >= 0 AND "carryOverDays" <= 6),
 ADD CONSTRAINT teacher_leave_quotas_values_check
 CHECK (
 "annualQuota" >= 0
 AND "usedDays" >= 0
 AND "pendingDays" >= 0
 AND ("usedDays" + "pendingDays") <= ("annualQuota" + "carryOverDays")
 ),
 ADD CONSTRAINT teacher_leave_quotas_teacher_fkey
 FOREIGN KEY ("schoolId", "teacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE CASCADE,
 ADD CONSTRAINT "teacher_leave_quotas_teacherId_fkey"
 FOREIGN KEY ("teacherId") REFERENCES public.teachers("id")
 ON DELETE CASCADE;

DROP INDEX IF EXISTS public.idx_teacher_leave_quotas_lookup;

CREATE TABLE IF NOT EXISTS public.teacher_leave_requests (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "teacherId" UUID NOT NULL,
 "requestNumber" TEXT,
 "leaveType" TEXT NOT NULL,
 "startDate" DATE NOT NULL,
 "endDate" DATE NOT NULL,
 "totalWorkDays" INTEGER NOT NULL,
 "totalCalendarDays" INTEGER NOT NULL,
 "deductsAnnualQuota" BOOLEAN NOT NULL DEFAULT false,
 "reason" TEXT NOT NULL,
 "addressDuringLeave" TEXT,
 "emergencyPhone" TEXT,
 "substituteTeacherId" UUID,
 "handoverNotes" TEXT,
 "attachmentUrl" TEXT,
 "status" TEXT NOT NULL DEFAULT 'PENDING',
 "decisionLetterNumber" TEXT,
 "verifiedBy" UUID,
 "verifiedAt" TIMESTAMPTZ,
 "reviewedBy" UUID,
 "reviewedAt" TIMESTAMPTZ,
 "reviewNotes" TEXT,
 "createdBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT teacher_leave_requests_pkey PRIMARY KEY ("id"),
 CONSTRAINT teacher_leave_requests_type_check CHECK (
 "leaveType" IN (
 'CUTI_TAHUNAN',
 'CUTI_BESAR',
 'CUTI_MELAHIRKAN',
 'CUTI_ALASAN_PENTING',
 'CUTI_BERSAMA',
 'CUTI_DI_LUAR_TANGGUNGAN_NEGARA',
 'CUTI_IBADAH'
 )
 ),
 CONSTRAINT chk_leave_date_range
 CHECK ("endDate" >= "startDate" AND "totalWorkDays" >= 1 AND "totalCalendarDays" >= 1),
 CONSTRAINT teacher_leave_requests_status_check
 CHECK ("status" IN ('PENDING', 'VERIFIED_TU', 'APPROVED', 'REJECTED', 'CANCELLED')),
 CONSTRAINT teacher_leave_requests_substitute_check
 CHECK ("substituteTeacherId" IS NULL OR "substituteTeacherId" <> "teacherId"),
 CONSTRAINT teacher_leave_requests_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE
);

ALTER TABLE public.teacher_leave_requests
 ADD COLUMN IF NOT EXISTS "requestNumber" TEXT,
 ADD COLUMN IF NOT EXISTS "totalWorkDays" INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS "totalCalendarDays" INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS "deductsAnnualQuota" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "addressDuringLeave" TEXT,
 ADD COLUMN IF NOT EXISTS "emergencyPhone" TEXT,
 ADD COLUMN IF NOT EXISTS "substituteTeacherId" UUID,
 ADD COLUMN IF NOT EXISTS "handoverNotes" TEXT,
 ADD COLUMN IF NOT EXISTS "attachmentUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PENDING',
 ADD COLUMN IF NOT EXISTS "decisionLetterNumber" TEXT,
 ADD COLUMN IF NOT EXISTS "verifiedBy" UUID,
 ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "reviewedBy" UUID,
 ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "reviewNotes" TEXT,
 ADD COLUMN IF NOT EXISTS "createdBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.teacher_leave_requests r
SET "substituteTeacherId" = NULL
WHERE "substituteTeacherId" IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM public.teachers t WHERE t."id" = r."substituteTeacherId" AND t."schoolId" = r."schoolId");

UPDATE public.teacher_leave_requests r
SET "verifiedBy" = NULL
WHERE "verifiedBy" IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u."id" = r."verifiedBy");

UPDATE public.teacher_leave_requests r
SET "reviewedBy" = NULL
WHERE "reviewedBy" IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u."id" = r."reviewedBy");

UPDATE public.teacher_leave_requests r
SET "createdBy" = NULL
WHERE "createdBy" IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u."id" = r."createdBy");

ALTER TABLE public.teacher_leave_requests
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_teacher_fkey,
 DROP CONSTRAINT IF EXISTS "teacher_leave_requests_teacherId_fkey",
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_teacherid_fkey,
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_teacher_id_fkey,
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_substitute_fkey,
 DROP CONSTRAINT IF EXISTS "teacher_leave_requests_substituteTeacherId_fkey",
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_substituteteacherid_fkey,
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_substitute_teacher_id_fkey,
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_verified_by_fkey,
 DROP CONSTRAINT IF EXISTS "teacher_leave_requests_verifiedBy_fkey",
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_verifiedby_fkey,
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_reviewed_by_fkey,
 DROP CONSTRAINT IF EXISTS "teacher_leave_requests_reviewedBy_fkey",
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_reviewedby_fkey,
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_created_by_fkey,
 DROP CONSTRAINT IF EXISTS "teacher_leave_requests_createdBy_fkey",
 DROP CONSTRAINT IF EXISTS teacher_leave_requests_createdby_fkey;

ALTER TABLE public.teacher_leave_requests
 ADD CONSTRAINT teacher_leave_requests_teacher_fkey
 FOREIGN KEY ("schoolId", "teacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE CASCADE,
 ADD CONSTRAINT "teacher_leave_requests_teacherId_fkey"
 FOREIGN KEY ("teacherId") REFERENCES public.teachers("id")
 ON DELETE CASCADE,
 ADD CONSTRAINT teacher_leave_requests_substitute_fkey
 FOREIGN KEY ("schoolId", "substituteTeacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE SET NULL ("substituteTeacherId"),
 ADD CONSTRAINT "teacher_leave_requests_substituteTeacherId_fkey"
 FOREIGN KEY ("substituteTeacherId") REFERENCES public.teachers("id")
 ON DELETE SET NULL,
 ADD CONSTRAINT "teacher_leave_requests_verifiedBy_fkey"
 FOREIGN KEY ("verifiedBy") REFERENCES public.users("id")
 ON DELETE SET NULL,
 ADD CONSTRAINT "teacher_leave_requests_reviewedBy_fkey"
 FOREIGN KEY ("reviewedBy") REFERENCES public.users("id")
 ON DELETE SET NULL,
 ADD CONSTRAINT "teacher_leave_requests_createdBy_fkey"
 FOREIGN KEY ("createdBy") REFERENCES public.users("id")
 ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS teacher_leave_requests_school_id_key
 ON public.teacher_leave_requests ("schoolId", "id");
CREATE INDEX IF NOT EXISTS idx_teacher_leave_requests_school_status
 ON public.teacher_leave_requests ("schoolId", "status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_leave_requests_teacher_dates
 ON public.teacher_leave_requests ("teacherId", "startDate", "endDate");
CREATE INDEX IF NOT EXISTS idx_teacher_leave_requests_substitute
 ON public.teacher_leave_requests ("substituteTeacherId")
 WHERE "substituteTeacherId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_teacher_leave_requests_created_by
 ON public.teacher_leave_requests ("createdBy")
 WHERE "createdBy" IS NOT NULL;

-- ============================================================================
-- 06. KEGIATAN BELAJAR, PRESENSI, KALENDER LIBUR & INFORMASI
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.attendances (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID,
 "teacherId" UUID,
 "leaveRequestId" UUID,
 "type" TEXT NOT NULL DEFAULT 'SISWA',
 "date" DATE NOT NULL,
 "endDate" DATE,
 "status" TEXT NOT NULL,
 "leaveType" TEXT,
 "notes" TEXT,
 "attachmentUrl" TEXT,
 "approvalStatus" TEXT NOT NULL DEFAULT 'APPROVED',
 "approvedBy" UUID,
 "approvedAt" TIMESTAMPTZ,
 "recordedBy" UUID,
 "checkInTime" TIMESTAMPTZ,
 "time" TEXT GENERATED ALWAYS AS (
 COALESCE(left((("checkInTime" AT TIME ZONE 'Asia/Jakarta')::time)::text, 5), '')
 ) STORED,
 "checkOutTime" TIMESTAMPTZ,
 "checkInLat" DOUBLE PRECISION,
 "checkInLng" DOUBLE PRECISION,
 "checkInDistance" DOUBLE PRECISION,
 "checkInAccuracy" DOUBLE PRECISION,
 "isCheckInMock" BOOLEAN DEFAULT false,
 "checkInSelfieUrl" TEXT,
 "checkOutLat" DOUBLE PRECISION,
 "checkOutLng" DOUBLE PRECISION,
 "checkOutDistance" DOUBLE PRECISION,
 "checkOutAccuracy" DOUBLE PRECISION,
 "isCheckOutMock" BOOLEAN DEFAULT false,
 "checkOutSelfieUrl" TEXT,
 "securityFlags" TEXT[] NOT NULL DEFAULT '{}'::text[],
 "deviceTelemetry" JSONB DEFAULT '{}'::jsonb,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT attendances_pkey PRIMARY KEY ("id"),
 CONSTRAINT attendances_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT attendances_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT attendances_teacher_fkey
 FOREIGN KEY ("schoolId", "teacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE CASCADE
);

ALTER TABLE public.attendances
 ADD COLUMN IF NOT EXISTS "leaveRequestId" UUID,
 ADD COLUMN IF NOT EXISTS "endDate" DATE,
 ADD COLUMN IF NOT EXISTS "leaveType" TEXT,
 ADD COLUMN IF NOT EXISTS "attachmentUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "approvalStatus" TEXT NOT NULL DEFAULT 'APPROVED',
 ADD COLUMN IF NOT EXISTS "approvedBy" UUID,
 ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "recordedBy" UUID,
 ADD COLUMN IF NOT EXISTS "checkInTime" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "checkOutTime" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "checkInLat" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "checkInLng" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "checkInDistance" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "checkInAccuracy" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "isCheckInMock" BOOLEAN DEFAULT false,
 ADD COLUMN IF NOT EXISTS "checkInSelfieUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "checkOutLat" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "checkOutLng" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "checkOutDistance" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "checkOutAccuracy" DOUBLE PRECISION,
 ADD COLUMN IF NOT EXISTS "isCheckOutMock" BOOLEAN DEFAULT false,
 ADD COLUMN IF NOT EXISTS "checkOutSelfieUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "securityFlags" TEXT[] NOT NULL DEFAULT '{}'::text[],
 ADD COLUMN IF NOT EXISTS "deviceTelemetry" JSONB DEFAULT '{}'::jsonb,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
 IF NOT EXISTS (
 SELECT 1 FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'attendances' AND column_name = 'time'
 ) THEN
 EXECUTE $col$
 ALTER TABLE public.attendances
 ADD COLUMN "time" TEXT GENERATED ALWAYS AS (
 COALESCE(left((("checkInTime" AT TIME ZONE 'Asia/Jakarta')::time)::text, 5), '')
 ) STORED
 $col$;
 END IF;
END $$;

UPDATE public.attendances a
SET "leaveRequestId" = NULL
WHERE "leaveRequestId" IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM public.teacher_leave_requests r WHERE r."id" = a."leaveRequestId");

ALTER TABLE public.attendances DROP CONSTRAINT IF EXISTS fk_attendances_leave_request;
ALTER TABLE public.attendances ADD CONSTRAINT fk_attendances_leave_request
 FOREIGN KEY ("schoolId", "leaveRequestId")
 REFERENCES public.teacher_leave_requests("schoolId", "id")
 ON DELETE SET NULL ("leaveRequestId");

DROP INDEX IF EXISTS public.attendances_school_idx;
DROP INDEX IF EXISTS public.attendances_type_idx;

CREATE UNIQUE INDEX IF NOT EXISTS attendances_student_date_type_key
 ON public.attendances ("schoolId", "studentId", "date", "type")
 WHERE "studentId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS attendances_teacher_date_type_key
 ON public.attendances ("schoolId", "teacherId", "date", "type")
 WHERE "teacherId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendances_school_date_type_idx
 ON public.attendances ("schoolId", "date" DESC, "type");
CREATE INDEX IF NOT EXISTS attendances_school_type_date_approval_idx
 ON public.attendances ("schoolId", "type", "date" DESC, "approvalStatus");
CREATE INDEX IF NOT EXISTS attendances_student_date_idx
 ON public.attendances ("studentId", "date" DESC) WHERE "studentId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendances_teacher_date_idx
 ON public.attendances ("teacherId", "date" DESC) WHERE "teacherId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_attendances_leave_request_id
 ON public.attendances ("leaveRequestId") WHERE "leaveRequestId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendances_approval_idx
 ON public.attendances ("schoolId", "approvalStatus") WHERE "approvalStatus" = 'PENDING';

CREATE TABLE IF NOT EXISTS public.subjects (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "code" TEXT,
 "name" TEXT NOT NULL,
 "category" TEXT NOT NULL DEFAULT 'UMUM',
 "sortOrder" INTEGER NOT NULL DEFAULT 100,
 "description" TEXT,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT subjects_pkey PRIMARY KEY ("id"),
 CONSTRAINT subjects_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT
);

ALTER TABLE public.subjects
 ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'UMUM',
 ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 100,
 ADD COLUMN IF NOT EXISTS "description" TEXT,
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS subjects_school_id_key ON public.subjects ("schoolId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS subjects_school_code_key
 ON public.subjects ("schoolId", "code") WHERE "code" IS NOT NULL AND trim("code") <> '';

CREATE TABLE IF NOT EXISTS public.schedule_entries (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "classId" UUID NOT NULL,
 "subjectId" UUID,
 "teacherId" UUID,
 "dayOfWeek" INTEGER NOT NULL,
 "startTime" TIME NOT NULL,
 "endTime" TIME NOT NULL,
 "room" TEXT,
 "notes" TEXT,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT schedule_entries_pkey PRIMARY KEY ("id"),
 CONSTRAINT schedule_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT schedule_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT schedule_class_fkey
 FOREIGN KEY ("schoolId", "classId")
 REFERENCES public.classes("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT schedule_subject_fkey
 FOREIGN KEY ("schoolId", "subjectId")
 REFERENCES public.subjects("schoolId", "id")
 ON DELETE SET NULL ("subjectId"),
 CONSTRAINT schedule_teacher_fkey
 FOREIGN KEY ("schoolId", "teacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE SET NULL ("teacherId")
);

ALTER TABLE public.schedule_entries
 ADD COLUMN IF NOT EXISTS "room" TEXT,
 ADD COLUMN IF NOT EXISTS "notes" TEXT,
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.schedule_school_idx;
CREATE INDEX IF NOT EXISTS schedule_year_idx ON public.schedule_entries ("academicYearId");
CREATE INDEX IF NOT EXISTS schedule_class_idx ON public.schedule_entries ("classId");
CREATE INDEX IF NOT EXISTS schedule_teacher_idx ON public.schedule_entries ("teacherId");
CREATE INDEX IF NOT EXISTS schedule_day_time_idx
 ON public.schedule_entries ("schoolId", "dayOfWeek", "startTime");

CREATE TABLE IF NOT EXISTS public.announcements (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "title" TEXT NOT NULL,
 "content" TEXT NOT NULL,
 "target" TEXT NOT NULL DEFAULT 'SEMUA',
 "isPinned" BOOLEAN NOT NULL DEFAULT false,
 "publishDate" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "expireDate" TIMESTAMPTZ,
 "createdBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT announcements_pkey PRIMARY KEY ("id"),
 CONSTRAINT announcements_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT announcements_created_by_fkey
 FOREIGN KEY ("createdBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.announcements
 ADD COLUMN IF NOT EXISTS "target" TEXT NOT NULL DEFAULT 'SEMUA',
 ADD COLUMN IF NOT EXISTS "isPinned" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "publishDate" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "expireDate" TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS "createdBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.announcements_school_idx;
CREATE INDEX IF NOT EXISTS announcements_publish_idx
 ON public.announcements ("schoolId", "isPinned" DESC, "publishDate" DESC);

CREATE TABLE IF NOT EXISTS public.national_holidays (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID,
 "date" DATE NOT NULL,
 "name" TEXT NOT NULL,
 "type" TEXT NOT NULL DEFAULT 'NASIONAL',
 "createdBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT national_holidays_pkey PRIMARY KEY ("id"),
 CONSTRAINT national_holidays_type_check
 CHECK ("type" IN ('NASIONAL', 'CUTI_BERSAMA', 'SEKOLAH')),
 CONSTRAINT national_holidays_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE,
 CONSTRAINT national_holidays_created_by_fkey
 FOREIGN KEY ("createdBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.national_holidays
 ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'NASIONAL',
 ADD COLUMN IF NOT EXISTS "createdBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.national_holidays
SET "type" = 'NASIONAL'
WHERE "type" IS NULL OR "type" NOT IN ('NASIONAL', 'CUTI_BERSAMA', 'SEKOLAH');

ALTER TABLE public.national_holidays DROP CONSTRAINT IF EXISTS national_holidays_type_check;
ALTER TABLE public.national_holidays ADD CONSTRAINT national_holidays_type_check
 CHECK ("type" IN ('NASIONAL', 'CUTI_BERSAMA', 'SEKOLAH'));

DELETE FROM public.national_holidays a
USING public.national_holidays b
WHERE a.ctid < b.ctid
 AND COALESCE(a."schoolId", '00000000-0000-0000-0000-000000000000'::uuid)
 = COALESCE(b."schoolId", '00000000-0000-0000-0000-000000000000'::uuid)
 AND a."date" = b."date"
 AND lower(trim(a."name")) = lower(trim(b."name"));

DROP INDEX IF EXISTS public.idx_national_holidays_date;
DROP INDEX IF EXISTS public.idx_national_holidays_school_date;

CREATE UNIQUE INDEX IF NOT EXISTS national_holidays_scope_date_name_key
 ON public.national_holidays (
 COALESCE("schoolId", '00000000-0000-0000-0000-000000000000'::uuid),
 "date",
 lower(trim("name"))
 );
CREATE INDEX IF NOT EXISTS national_holidays_date_idx ON public.national_holidays ("date");
CREATE INDEX IF NOT EXISTS national_holidays_school_date_idx ON public.national_holidays ("schoolId", "date");

CREATE TABLE IF NOT EXISTS public.school_special_events (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "eventDate" DATE NOT NULL,
 "reason" TEXT NOT NULL,
 "targetType" TEXT NOT NULL DEFAULT 'ALL',
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT school_special_events_pkey PRIMARY KEY ("id"),
 CONSTRAINT school_special_events_target_type_check
 CHECK ("targetType" IN ('ALL', 'GURU', 'SISWA')),
 CONSTRAINT school_special_events_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE,
 CONSTRAINT school_special_events_created_by_fkey
 FOREIGN KEY ("createdBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.school_special_events
 ADD COLUMN IF NOT EXISTS "targetType" TEXT NOT NULL DEFAULT 'ALL',
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.school_special_events
SET "targetType" = 'ALL'
WHERE "targetType" IS NULL OR "targetType" NOT IN ('ALL', 'GURU', 'SISWA');

ALTER TABLE public.school_special_events DROP CONSTRAINT IF EXISTS school_special_events_target_type_check;
ALTER TABLE public.school_special_events ADD CONSTRAINT school_special_events_target_type_check
 CHECK ("targetType" IN ('ALL', 'GURU', 'SISWA'));

DELETE FROM public.school_special_events a
USING public.school_special_events b
WHERE a.ctid < b.ctid
 AND a."schoolId" = b."schoolId"
 AND a."eventDate" = b."eventDate"
 AND a."targetType" = b."targetType";

CREATE UNIQUE INDEX IF NOT EXISTS school_special_events_school_date_target_key
 ON public.school_special_events ("schoolId", "eventDate", "targetType");

CREATE TABLE IF NOT EXISTS public.daily_quotes (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID,
 "quote" TEXT NOT NULL,
 "author" TEXT,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT daily_quotes_pkey PRIMARY KEY ("id"),
 CONSTRAINT daily_quotes_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE,
 CONSTRAINT daily_quotes_created_by_fkey
 FOREIGN KEY ("createdBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.daily_quotes
 ADD COLUMN IF NOT EXISTS "author" TEXT,
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DELETE FROM public.daily_quotes a
USING public.daily_quotes b
WHERE a.ctid < b.ctid
 AND COALESCE(a."schoolId", '00000000-0000-0000-0000-000000000000'::uuid)
 = COALESCE(b."schoolId", '00000000-0000-0000-0000-000000000000'::uuid)
 AND md5(lower(trim(a."quote"))) = md5(lower(trim(b."quote")));

CREATE UNIQUE INDEX IF NOT EXISTS daily_quotes_scope_quote_key
 ON public.daily_quotes (
 COALESCE("schoolId", '00000000-0000-0000-0000-000000000000'::uuid),
 md5(lower(trim("quote")))
 );
CREATE INDEX IF NOT EXISTS daily_quotes_school_active_idx ON public.daily_quotes ("schoolId", "isActive");

-- ============================================================================
-- 07. WHATSAPP GATEWAY & LOG NOTIFIKASI PRESENSI
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.school_wa_configs (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "isEnabled" BOOLEAN NOT NULL DEFAULT false,
 "provider" TEXT NOT NULL DEFAULT 'FONNTE',
 "apiUrl" TEXT NOT NULL DEFAULT 'https://api.fonnte.com/send',
 "apiToken" TEXT NOT NULL DEFAULT '',
 "senderNumber" TEXT,
 "customHeaders" JSONB NOT NULL DEFAULT '{}'::jsonb,
 "notifyOnCheckIn" BOOLEAN NOT NULL DEFAULT true,
 "notifyOnLate" BOOLEAN NOT NULL DEFAULT true,
 "notifyOnCheckOut" BOOLEAN NOT NULL DEFAULT true,
 "templateCheckIn" TEXT NOT NULL DEFAULT 'Assalamu''alaikum Bapak/Ibu, ananda *{nama_siswa}* ({kelas}) telah tiba di *{nama_sekolah}* pada pukul *{waktu}* WIB (Status: *{status}*). Terima kasih.',
 "templateCheckOut" TEXT NOT NULL DEFAULT 'Assalamu''alaikum Bapak/Ibu, ananda *{nama_siswa}* ({kelas}) telah melakukan presensi pulang dari *{nama_sekolah}* pada pukul *{waktu}* WIB. Terima kasih.',
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT school_wa_configs_pkey PRIMARY KEY ("id"),
 CONSTRAINT school_wa_configs_school_key UNIQUE ("schoolId"),
 CONSTRAINT school_wa_configs_provider_check
 CHECK ("provider" IN ('FONNTE', 'WABLAS', 'WOOWA', 'CUSTOM')),
 CONSTRAINT school_wa_configs_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE
);

ALTER TABLE public.school_wa_configs
 ADD COLUMN IF NOT EXISTS "senderNumber" TEXT,
 ADD COLUMN IF NOT EXISTS "customHeaders" JSONB NOT NULL DEFAULT '{}'::jsonb,
 ADD COLUMN IF NOT EXISTS "notifyOnCheckIn" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "notifyOnLate" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "notifyOnCheckOut" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.wa_notification_logs (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID,
 "recipientPhone" TEXT NOT NULL,
 "eventType" TEXT NOT NULL,
 "messageBody" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'SENT',
 "providerResponse" JSONB,
 "errorMessage" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT wa_notification_logs_pkey PRIMARY KEY ("id"),
 CONSTRAINT wa_notification_logs_event_check
 CHECK ("eventType" IN ('CHECK_IN', 'CHECK_OUT', 'TEST')),
 CONSTRAINT wa_notification_logs_status_check
 CHECK ("status" IN ('SENT', 'FAILED', 'SKIPPED')),
 CONSTRAINT wa_notification_logs_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE CASCADE,
 CONSTRAINT wa_notification_logs_student_fkey
 FOREIGN KEY ("studentId") REFERENCES public.students("id")
 ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS wa_notification_logs_school_created_idx
 ON public.wa_notification_logs ("schoolId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS wa_notification_logs_student_idx
 ON public.wa_notification_logs ("studentId") WHERE "studentId" IS NOT NULL;

-- ============================================================================
-- 08. SARPRAS, TATA USAHA & BEASISWA
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.inventory_items (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "code" TEXT,
 "name" TEXT NOT NULL,
 "category" TEXT,
 "unit" TEXT,
 "quantity" NUMERIC(15,2) NOT NULL DEFAULT 0,
 "minimumStock" NUMERIC(15,2) NOT NULL DEFAULT 0,
 "location" TEXT,
 "condition" TEXT DEFAULT 'BAIK',
 "description" TEXT,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT inventory_items_pkey PRIMARY KEY ("id"),
 CONSTRAINT inventory_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT
);

ALTER TABLE public.inventory_items
 ADD COLUMN IF NOT EXISTS "minimumStock" NUMERIC(15,2) NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "location" TEXT,
 ADD COLUMN IF NOT EXISTS "condition" TEXT DEFAULT 'BAIK',
 ADD COLUMN IF NOT EXISTS "description" TEXT,
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_school_id_key
 ON public.inventory_items ("schoolId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_school_code_key
 ON public.inventory_items ("schoolId", "code")
 WHERE "code" IS NOT NULL AND trim("code") <> '';

CREATE TABLE IF NOT EXISTS public.inventory_transactions (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "itemId" UUID NOT NULL,
 "type" TEXT NOT NULL,
 "quantity" NUMERIC(15,2) NOT NULL,
 "reference" TEXT,
 "notes" TEXT,
 "recordedBy" UUID,
 "transactionDate" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT inventory_transactions_pkey PRIMARY KEY ("id"),
 CONSTRAINT inventory_transaction_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT inventory_transaction_item_fkey
 FOREIGN KEY ("schoolId", "itemId")
 REFERENCES public.inventory_items("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT inventory_transaction_recorded_by_fkey
 FOREIGN KEY ("recordedBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.inventory_transactions DROP CONSTRAINT IF EXISTS inventory_transaction_type_check;
ALTER TABLE public.inventory_transactions ADD CONSTRAINT inventory_transaction_type_check
 CHECK ("type" IN (
 'SALDO_AWAL','MASUK','KELUAR','PENYESUAIAN','PENYESUAIAN_MASUK','PENYESUAIAN_KELUAR'
 ));

DROP INDEX IF EXISTS public.inventory_transactions_school_idx;
CREATE INDEX IF NOT EXISTS inventory_transactions_school_date_idx
 ON public.inventory_transactions ("schoolId", "transactionDate" DESC);
CREATE INDEX IF NOT EXISTS inventory_transactions_item_idx
 ON public.inventory_transactions ("itemId");

CREATE TABLE IF NOT EXISTS public.administration_records (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "category" TEXT NOT NULL,
 "title" TEXT NOT NULL,
 "documentNumber" TEXT,
 "description" TEXT,
 "documentUrl" TEXT,
 "documentDate" DATE,
 "status" TEXT NOT NULL DEFAULT 'AKTIF',
 "createdBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT administration_records_pkey PRIMARY KEY ("id"),
 CONSTRAINT administration_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT administration_created_by_fkey
 FOREIGN KEY ("createdBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.administration_records
 ADD COLUMN IF NOT EXISTS "documentNumber" TEXT,
 ADD COLUMN IF NOT EXISTS "description" TEXT,
 ADD COLUMN IF NOT EXISTS "documentUrl" TEXT,
 ADD COLUMN IF NOT EXISTS "documentDate" DATE,
 ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'AKTIF',
 ADD COLUMN IF NOT EXISTS "createdBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS administration_school_date_idx
 ON public.administration_records ("schoolId", "documentDate" DESC);

CREATE TABLE IF NOT EXISTS public.scholarship_records (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "type" TEXT NOT NULL,
 "name" TEXT NOT NULL,
 "provider" TEXT,
 "amount" NUMERIC(15,2),
 "startDate" DATE,
 "endDate" DATE,
 "status" TEXT NOT NULL DEFAULT 'AKTIF',
 "notes" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT scholarship_records_pkey PRIMARY KEY ("id"),
 CONSTRAINT scholarship_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT scholarship_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE
);

ALTER TABLE public.scholarship_records
 ADD COLUMN IF NOT EXISTS "provider" TEXT,
 ADD COLUMN IF NOT EXISTS "amount" NUMERIC(15,2),
 ADD COLUMN IF NOT EXISTS "startDate" DATE,
 ADD COLUMN IF NOT EXISTS "endDate" DATE,
 ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'AKTIF',
 ADD COLUMN IF NOT EXISTS "notes" TEXT,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS scholarships_school_idx ON public.scholarship_records ("schoolId");
CREATE INDEX IF NOT EXISTS scholarships_student_idx ON public.scholarship_records ("studentId");

-- ============================================================================
-- 09. KEUANGAN SEKOLAH (FEE TEMPLATES, STUDENT BILLS, PAYMENT TRANSACTIONS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.fee_templates (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "name" TEXT NOT NULL,
 "category" TEXT NOT NULL,
 "gradeLevel" INTEGER,
 "amount" NUMERIC(15,2) NOT NULL,
 "periodType" TEXT NOT NULL DEFAULT 'BULANAN',
 "description" TEXT,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT fee_templates_pkey PRIMARY KEY ("id"),
 CONSTRAINT fee_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT fee_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT
);

ALTER TABLE public.fee_templates
 ADD COLUMN IF NOT EXISTS "gradeLevel" INTEGER,
 ADD COLUMN IF NOT EXISTS "periodType" TEXT NOT NULL DEFAULT 'BULANAN',
 ADD COLUMN IF NOT EXISTS "description" TEXT,
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS fee_templates_unique
 ON public.fee_templates ("schoolId", "academicYearId", "name", COALESCE("gradeLevel", -1));
CREATE UNIQUE INDEX IF NOT EXISTS fee_templates_school_id_key
 ON public.fee_templates ("schoolId", "id");

CREATE TABLE IF NOT EXISTS public.student_bills (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "feeTemplateId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "title" TEXT NOT NULL,
 "periodMonth" INTEGER,
 "periodYear" INTEGER,
 "totalAmount" NUMERIC(15,2) NOT NULL DEFAULT 0,
 "paidAmount" NUMERIC(15,2) NOT NULL DEFAULT 0,
 "status" TEXT NOT NULL DEFAULT 'BELUM_BAYAR',
 "dueDate" DATE,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT student_bills_pkey PRIMARY KEY ("id"),
 CONSTRAINT student_bills_school_id_student_key
 UNIQUE ("schoolId", "id", "studentId"),
 CONSTRAINT bills_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT bills_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT bills_fee_fkey
 FOREIGN KEY ("schoolId", "feeTemplateId")
 REFERENCES public.fee_templates("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT bills_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT
);

ALTER TABLE public.student_bills
 ADD COLUMN IF NOT EXISTS "periodMonth" INTEGER,
 ADD COLUMN IF NOT EXISTS "periodYear" INTEGER,
 ADD COLUMN IF NOT EXISTS "paidAmount" NUMERIC(15,2) NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'BELUM_BAYAR',
 ADD COLUMN IF NOT EXISTS "dueDate" DATE,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.bills_school_idx;
DROP INDEX IF EXISTS public.bills_status_idx;

CREATE UNIQUE INDEX IF NOT EXISTS student_bills_unique_period
 ON public.student_bills (
 "studentId", "feeTemplateId", "academicYearId",
 COALESCE("periodMonth", 0), COALESCE("periodYear", 0)
 );
CREATE INDEX IF NOT EXISTS bills_school_status_due_idx
 ON public.student_bills ("schoolId", "status", "dueDate");
CREATE INDEX IF NOT EXISTS bills_student_status_idx
 ON public.student_bills ("studentId", "status");
CREATE INDEX IF NOT EXISTS bills_fee_template_idx ON public.student_bills ("feeTemplateId");
CREATE INDEX IF NOT EXISTS bills_year_idx ON public.student_bills ("academicYearId");

CREATE TABLE IF NOT EXISTS public.payment_transactions (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "billId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "amount" NUMERIC(15,2) NOT NULL,
 "paymentMethod" TEXT NOT NULL DEFAULT 'TRANSFER',
 "paymentDate" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "reference" TEXT,
 "recordedBy" UUID,
 "status" TEXT NOT NULL DEFAULT 'BERHASIL',
 "notes" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT payment_transactions_pkey PRIMARY KEY ("id"),
 CONSTRAINT payment_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT payment_bill_student_fkey
 FOREIGN KEY ("schoolId", "billId", "studentId")
 REFERENCES public.student_bills("schoolId", "id", "studentId")
 ON DELETE RESTRICT,
 CONSTRAINT payment_recorded_by_fkey
 FOREIGN KEY ("recordedBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

DROP INDEX IF EXISTS public.payments_school_idx;
DROP INDEX IF EXISTS public.payments_date_idx;

CREATE INDEX IF NOT EXISTS payments_school_date_idx
 ON public.payment_transactions ("schoolId", "paymentDate" DESC);
CREATE INDEX IF NOT EXISTS payments_bill_idx ON public.payment_transactions ("billId");
CREATE INDEX IF NOT EXISTS payments_student_idx ON public.payment_transactions ("studentId");

-- ============================================================================
-- 10. PERPUSTAKAAN (LIBRARY BOOKS & LIBRARY LOANS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.library_books (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "code" TEXT,
 "isbn" TEXT,
 "title" TEXT NOT NULL,
 "author" TEXT,
 "publisher" TEXT,
 "publishYear" INTEGER,
 "category" TEXT,
 "shelfLocation" TEXT,
 "totalCopies" INTEGER NOT NULL DEFAULT 1,
 "availableCopies" INTEGER NOT NULL DEFAULT 1,
 "description" TEXT,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT library_books_pkey PRIMARY KEY ("id"),
 CONSTRAINT library_books_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT
);

ALTER TABLE public.library_books
 ADD COLUMN IF NOT EXISTS "isbn" TEXT,
 ADD COLUMN IF NOT EXISTS "author" TEXT,
 ADD COLUMN IF NOT EXISTS "publisher" TEXT,
 ADD COLUMN IF NOT EXISTS "publishYear" INTEGER,
 ADD COLUMN IF NOT EXISTS "category" TEXT,
 ADD COLUMN IF NOT EXISTS "shelfLocation" TEXT,
 ADD COLUMN IF NOT EXISTS "totalCopies" INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS "availableCopies" INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS "description" TEXT,
 ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS library_books_school_id_key
 ON public.library_books ("schoolId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS library_books_school_code_key
 ON public.library_books ("schoolId", "code")
 WHERE "code" IS NOT NULL AND trim("code") <> '';
CREATE INDEX IF NOT EXISTS library_books_title_idx ON public.library_books ("title");

CREATE TABLE IF NOT EXISTS public.library_loans (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "bookId" UUID NOT NULL,
 "borrowerType" TEXT NOT NULL DEFAULT 'SISWA',
 "studentId" UUID,
 "teacherId" UUID,
 "quantity" INTEGER NOT NULL DEFAULT 1,
 "loanDate" DATE NOT NULL DEFAULT CURRENT_DATE,
 "dueDate" DATE NOT NULL,
 "returnDate" DATE,
 "status" TEXT NOT NULL DEFAULT 'DIPINJAM',
 "fineAmount" NUMERIC(15,2) NOT NULL DEFAULT 0,
 "notes" TEXT,
 "recordedBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT library_loans_pkey PRIMARY KEY ("id"),
 CONSTRAINT library_loans_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT library_loans_book_fkey
 FOREIGN KEY ("schoolId", "bookId")
 REFERENCES public.library_books("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT library_loans_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT library_loans_teacher_fkey
 FOREIGN KEY ("schoolId", "teacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT library_loans_recorded_by_fkey
 FOREIGN KEY ("recordedBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.library_loans
 ADD COLUMN IF NOT EXISTS "borrowerType" TEXT NOT NULL DEFAULT 'SISWA',
 ADD COLUMN IF NOT EXISTS "studentId" UUID,
 ADD COLUMN IF NOT EXISTS "teacherId" UUID,
 ADD COLUMN IF NOT EXISTS "quantity" INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS "returnDate" DATE,
 ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'DIPINJAM',
 ADD COLUMN IF NOT EXISTS "fineAmount" NUMERIC(15,2) NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "notes" TEXT,
 ADD COLUMN IF NOT EXISTS "recordedBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.library_loans_school_idx;
DROP INDEX IF EXISTS public.library_loans_status_idx;

CREATE INDEX IF NOT EXISTS library_loans_school_status_idx
 ON public.library_loans ("schoolId", "status", "loanDate" DESC);
CREATE INDEX IF NOT EXISTS library_loans_active_due_idx
 ON public.library_loans ("schoolId", "dueDate")
 WHERE "status" IN ('DIPINJAM', 'TERLAMBAT');
CREATE INDEX IF NOT EXISTS library_loans_book_idx ON public.library_loans ("bookId");
CREATE INDEX IF NOT EXISTS library_loans_student_idx ON public.library_loans ("studentId") WHERE "studentId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS library_loans_teacher_idx ON public.library_loans ("teacherId") WHERE "teacherId" IS NOT NULL;

-- ============================================================================
-- 11. MODUL NILAI & RAPORT KURIKULUM MERDEKA (STUDENT GRADES & REPORT NOTES)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.student_grades (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "semesterId" UUID NOT NULL,
 "classId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "subjectId" UUID NOT NULL,
 "teacherId" UUID,
 "formativeScores" JSONB NOT NULL DEFAULT '[]'::jsonb,
 "formativeAvg" NUMERIC(5,2),
 "stsScore" NUMERIC(5,2),
 "sasScore" NUMERIC(5,2),
 "finalScore" NUMERIC(5,2),
 "predicate" TEXT,
 "stsCompetencyDescription" TEXT,
 "competencyDescription" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT student_grades_pkey PRIMARY KEY ("id"),
 CONSTRAINT student_grades_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT student_grades_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_grades_semester_fkey
 FOREIGN KEY ("schoolId", "semesterId")
 REFERENCES public.semesters("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_grades_class_fkey
 FOREIGN KEY ("schoolId", "classId")
 REFERENCES public.classes("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_grades_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT student_grades_subject_fkey
 FOREIGN KEY ("schoolId", "subjectId")
 REFERENCES public.subjects("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_grades_teacher_fkey
 FOREIGN KEY ("schoolId", "teacherId")
 REFERENCES public.teachers("schoolId", "id")
 ON DELETE SET NULL ("teacherId")
);

ALTER TABLE public.student_grades
 ADD COLUMN IF NOT EXISTS "teacherId" UUID,
 ADD COLUMN IF NOT EXISTS "formativeScores" JSONB NOT NULL DEFAULT '[]'::jsonb,
 ADD COLUMN IF NOT EXISTS "formativeAvg" NUMERIC(5,2),
 ADD COLUMN IF NOT EXISTS "stsScore" NUMERIC(5,2),
 ADD COLUMN IF NOT EXISTS "sasScore" NUMERIC(5,2),
 ADD COLUMN IF NOT EXISTS "finalScore" NUMERIC(5,2),
 ADD COLUMN IF NOT EXISTS "predicate" TEXT,
 ADD COLUMN IF NOT EXISTS "stsCompetencyDescription" TEXT,
 ADD COLUMN IF NOT EXISTS "competencyDescription" TEXT,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.student_grades_school_idx;
CREATE UNIQUE INDEX IF NOT EXISTS student_grades_unique_entry
 ON public.student_grades ("schoolId", "semesterId", "studentId", "subjectId");
CREATE INDEX IF NOT EXISTS student_grades_class_semester_idx
 ON public.student_grades ("schoolId", "classId", "semesterId");
CREATE INDEX IF NOT EXISTS student_grades_student_semester_idx
 ON public.student_grades ("schoolId", "studentId", "semesterId");
CREATE INDEX IF NOT EXISTS student_grades_subject_idx
 ON public.student_grades ("subjectId");

CREATE TABLE IF NOT EXISTS public.student_report_notes (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "schoolId" UUID NOT NULL,
 "academicYearId" UUID NOT NULL,
 "semesterId" UUID NOT NULL,
 "classId" UUID NOT NULL,
 "studentId" UUID NOT NULL,
 "extracurriculars" JSONB NOT NULL DEFAULT '[]'::jsonb,
 "cocurricularNote" TEXT,
 "stsHomeroomNote" TEXT,
 "homeroomNote" TEXT,
 "stsSickDays" INTEGER NOT NULL DEFAULT 0,
 "stsPermissionDays" INTEGER NOT NULL DEFAULT 0,
 "stsAlphaDays" INTEGER NOT NULL DEFAULT 0,
 "sickDays" INTEGER NOT NULL DEFAULT 0,
 "permissionDays" INTEGER NOT NULL DEFAULT 0,
 "alphaDays" INTEGER NOT NULL DEFAULT 0,
 "promotionStatus" TEXT NOT NULL DEFAULT 'PROSES',
 "reportDateSts" DATE,
 "reportDateSas" DATE,
 "isStsPublished" BOOLEAN NOT NULL DEFAULT false,
 "isSasPublished" BOOLEAN NOT NULL DEFAULT false,
 "updatedBy" UUID,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT student_report_notes_pkey PRIMARY KEY ("id"),
 CONSTRAINT student_report_notes_school_fkey
 FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
 ON DELETE RESTRICT,
 CONSTRAINT student_report_notes_year_fkey
 FOREIGN KEY ("schoolId", "academicYearId")
 REFERENCES public.academic_years("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_report_notes_semester_fkey
 FOREIGN KEY ("schoolId", "semesterId")
 REFERENCES public.semesters("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_report_notes_class_fkey
 FOREIGN KEY ("schoolId", "classId")
 REFERENCES public.classes("schoolId", "id")
 ON DELETE RESTRICT,
 CONSTRAINT student_report_notes_student_fkey
 FOREIGN KEY ("schoolId", "studentId")
 REFERENCES public.students("schoolId", "id")
 ON DELETE CASCADE,
 CONSTRAINT student_report_notes_updated_by_fkey
 FOREIGN KEY ("updatedBy") REFERENCES public.users("id")
 ON DELETE SET NULL
);

ALTER TABLE public.student_report_notes
 ADD COLUMN IF NOT EXISTS "extracurriculars" JSONB NOT NULL DEFAULT '[]'::jsonb,
 ADD COLUMN IF NOT EXISTS "cocurricularNote" TEXT,
 ADD COLUMN IF NOT EXISTS "stsHomeroomNote" TEXT,
 ADD COLUMN IF NOT EXISTS "homeroomNote" TEXT,
 ADD COLUMN IF NOT EXISTS "stsSickDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "stsPermissionDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "stsAlphaDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "sickDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "permissionDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "alphaDays" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS "promotionStatus" TEXT NOT NULL DEFAULT 'PROSES',
 ADD COLUMN IF NOT EXISTS "reportDateSts" DATE,
 ADD COLUMN IF NOT EXISTS "reportDateSas" DATE,
 ADD COLUMN IF NOT EXISTS "isStsPublished" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "isSasPublished" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS "updatedBy" UUID,
 ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.student_report_notes_school_idx;
CREATE UNIQUE INDEX IF NOT EXISTS student_report_notes_unique_entry
 ON public.student_report_notes ("schoolId", "semesterId", "studentId");
CREATE INDEX IF NOT EXISTS student_report_notes_class_semester_idx
 ON public.student_report_notes ("schoolId", "classId", "semesterId");

-- ============================================================================
-- 12. SECURITY HELPER FUNCTIONS, TIMEZONE, TELEMETRY & MULTI-ROLE EVALUATORS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_school_timezone(p_school_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT COALESCE(
 NULLIF(trim(s."settings"->>'timezone'), ''),
 'Asia/Jakarta'
 )
 FROM public.schools s
 WHERE s."id" = p_school_id
 LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.calculate_haversine_meters(
 lat1 DOUBLE PRECISION,
 lon1 DOUBLE PRECISION,
 lat2 DOUBLE PRECISION,
 lon2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
 r CONSTANT DOUBLE PRECISION := 6371000.0;
 dlat DOUBLE PRECISION;
 dlon DOUBLE PRECISION;
 a DOUBLE PRECISION;
 c DOUBLE PRECISION;
BEGIN
 IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
 RETURN NULL;
 END IF;
 dlat := radians(lat2 - lat1);
 dlon := radians(lon2 - lon1);
 a := sin(dlat / 2.0) ^ 2
 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2.0) ^ 2;
 c := 2.0 * atan2(sqrt(LEAST(1.0, GREATEST(0.0, a))), sqrt(LEAST(1.0, GREATEST(0.0, 1.0 - a))));
 RETURN r * c;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_school_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT u."schoolId"
 FROM public.users u
 WHERE u."id" = (SELECT auth.uid()) AND u."isActive" = true
 LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT u."role"
 FROM public.users u
 WHERE u."id" = (SELECT auth.uid()) AND u."isActive" = true
 LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_user_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT EXISTS (
 SELECT 1 FROM public.users u
 WHERE u."id" = (SELECT auth.uid()) AND u."isActive" = true
 );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT EXISTS (
 SELECT 1 FROM public.users u
 WHERE u."id" = (SELECT auth.uid())
 AND u."role" = 'SUPER_ADMIN'
 AND u."isActive" = true
 AND u."schoolId" IS NULL
 );
$$;

CREATE OR REPLACE FUNCTION public.is_own_school_storage_folder(object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_school_id UUID;
 v_first_segment TEXT;
BEGIN
 IF public.is_super_admin() THEN
 RETURN true;
 END IF;
 v_school_id := public.get_user_school_id();
 IF v_school_id IS NULL OR object_name IS NULL OR trim(object_name) = '' THEN
 RETURN false;
 END IF;
 v_first_segment := split_part(ltrim(object_name, '/'), '/', 1);
 RETURN lower(v_first_segment) = lower(v_school_id::text);
END;
$$;

CREATE OR REPLACE FUNCTION public.map_tugas_tambahan_to_roles(p_tugas TEXT)
RETURNS TEXT[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
 v_norm TEXT;
 v_roles TEXT[] := '{}'::text[];
BEGIN
 IF p_tugas IS NULL OR trim(p_tugas) = '' THEN
 RETURN v_roles;
 END IF;

 v_norm := lower(trim(p_tugas));

 IF v_norm ~ '(^|[,;/|]\s*)(plt\.?\s+|plh\.?\s+)?kepala\s+sekolah(\s*[,;/|]|$)' THEN
 v_roles := array_append(v_roles, 'KEPALA_SEKOLAH');
 END IF;

 IF v_norm ~ '(bendahara|pengelola\s*bos|pengelola\s*bop|pengelola\s*keuangan)' THEN
 v_roles := array_append(v_roles, 'BENDAHARA');
 END IF;

 IF v_norm ~ '(operator|dapodik|emis|admin\s*sekolah)' THEN
 v_roles := array_append(v_roles, 'OPERATOR');
 END IF;

 IF v_norm ~ '(wali\s*kelas)' THEN
 v_roles := array_append(v_roles, 'WALI_KELAS');
 END IF;

 IF v_norm ~ '(kepala\s*perpustakaan|pustakawan|pengelola\s*perpustakaan)' THEN
 v_roles := array_append(v_roles, 'STAFF_PERPUS');
 END IF;

 IF v_norm ~ '(wakil\s*kepala.*sarana|wakasek.*sarpras|pengelola\s*sarpras|kepala\s*laboratorium|kepala\s*bengkel|pengelola\s*barang|inventaris)' THEN
 v_roles := array_append(v_roles, 'STAFF_SARPRAS');
 END IF;

 IF v_norm ~ '(kepala\s*(tenaga\s+)?administrasi|kepala\s*tata\s*usaha|tata\s*usaha|administrasi\s*sekolah|staff\s*tu)' THEN
 v_roles := array_append(v_roles, 'STAFF_TU');
 END IF;

 RETURN ARRAY(SELECT DISTINCT unnest(v_roles));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_all_roles()
RETURNS TEXT[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT COALESCE(
 ARRAY(
 SELECT DISTINCT r
 FROM (
 SELECT u."role" AS r
 FROM public.users u
 WHERE u."id" = (SELECT auth.uid()) AND u."isActive" = true

 UNION ALL

 SELECT unnest(u."additionalRoles") AS r
 FROM public.users u
 WHERE u."id" = (SELECT auth.uid()) AND u."isActive" = true

 UNION ALL

 SELECT unnest(public.map_tugas_tambahan_to_roles(t."tugasTambahan")) AS r
 FROM public.teachers t
 WHERE t."userId" = (SELECT auth.uid()) AND t."isActive" = true
 ) combined
 WHERE r IS NOT NULL AND r <> ''
 ),
 '{}'::text[]
 );
$$;

CREATE OR REPLACE FUNCTION public.is_school_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_users()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_TU']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_academic()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_TU','WALI_KELAS','GURU']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_students()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_TU']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_student_attendance()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_TU','WALI_KELAS','GURU']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_finance()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','BENDAHARA']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_inventory()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_SARPRAS']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_library()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_PERPUS']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_manage_administration()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_all_roles() && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_TU']::text[];
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_parent_or_student()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT COALESCE(public.get_user_role() IN ('ORANG_TUA', 'SISWA'), false);
$$;

CREATE OR REPLACE FUNCTION public.erp_current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_role();
$$;

CREATE OR REPLACE FUNCTION public.erp_current_user_school_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
 SELECT public.get_user_school_id();
$$;

CREATE OR REPLACE FUNCTION public.erp_has_school_access(
 p_school_id UUID,
 p_require_write BOOLEAN DEFAULT false
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_roles TEXT[];
 v_user_school UUID;
BEGIN
 IF p_school_id IS NULL OR NOT public.is_user_active() THEN
 RETURN false;
 END IF;
 v_roles := public.get_user_all_roles();
 IF 'SUPER_ADMIN' = ANY(v_roles) THEN
 RETURN true;
 END IF;
 v_user_school := public.get_user_school_id();
 IF v_user_school IS NULL OR v_user_school <> p_school_id THEN
 RETURN false;
 END IF;
 IF p_require_write THEN
 RETURN v_roles && ARRAY['ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_TU','WALI_KELAS','GURU']::text[];
 END IF;
 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.extract_request_ip()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_headers JSONB;
 v_ip TEXT;
BEGIN
 BEGIN
 v_headers := NULLIF(current_setting('request.headers', true), '')::jsonb;
 EXCEPTION WHEN OTHERS THEN
 v_headers := NULL;
 END;

 IF v_headers IS NULL THEN
 RETURN NULL;
 END IF;

 v_ip := COALESCE(
 NULLIF(trim(v_headers ->> 'cf-connecting-ip'), ''),
 NULLIF(trim(v_headers ->> 'x-real-ip'), ''),
 NULLIF(trim(split_part(COALESCE(v_headers ->> 'x-forwarded-for', ''), ',', 1)), '')
 );

 RETURN v_ip;
END;
$$;

CREATE OR REPLACE FUNCTION public.extract_request_user_agent()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_headers JSONB;
BEGIN
 BEGIN
 v_headers := NULLIF(current_setting('request.headers', true), '')::jsonb;
 EXCEPTION WHEN OTHERS THEN
 v_headers := NULL;
 END;

 IF v_headers IS NULL THEN
 RETURN NULL;
 END IF;

 RETURN NULLIF(trim(v_headers ->> 'user-agent'), '');
END;
$$;

-- ============================================================================
-- 13. TRIGGERS & INTEGRITY GUARDS (HARDENED v23.1.4-OPT)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
 NEW."updatedAt" := now();
 RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.erp_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
 NEW."updatedAt" := now();
 RETURN NEW;
END;
$$;

DO $trg$
DECLARE
 tbl TEXT;
BEGIN
 FOREACH tbl IN ARRAY ARRAY[
 'schools','academic_years','semesters','users','user_security_profiles',
 'teachers','classes','students','student_parents','student_economics',
 'student_achievements','teacher_leave_quotas','teacher_leave_requests',
 'attendances','subjects','schedule_entries','announcements',
 'national_holidays','school_special_events','daily_quotes',
 'school_wa_configs','inventory_items','administration_records',
 'scholarship_records','fee_templates','student_bills',
 'library_books','library_loans','student_grades','student_report_notes'
 ]
 LOOP
 EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', tbl || '_updated_at', tbl);
 EXECUTE format(
 'CREATE TRIGGER %I BEFORE UPDATE ON public.%I
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()',
 tbl || '_updated_at', tbl
 );
 END LOOP;
END $trg$;

CREATE OR REPLACE FUNCTION public.protect_school_sensitive_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass BOOLEAN := (current_setting('erp.bypass_school_guard', true) = 'on');
 v_actor_roles TEXT[];
 v_is_top_admin BOOLEAN;
BEGIN
 IF auth.uid() IS NULL OR v_bypass OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
 RETURN NEW;
 END IF;

 v_actor_roles := public.get_user_all_roles();
 v_is_top_admin := v_actor_roles && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH']::text[];

 IF NOT ('SUPER_ADMIN' = ANY(v_actor_roles)) THEN
 IF (NEW."settings"->>'teacherPhotoRetentionDays') IS DISTINCT FROM (OLD."settings"->>'teacherPhotoRetentionDays') THEN
 RAISE EXCEPTION 'Hanya Super Admin yang berhak mengubah masa retensi riwayat foto PTK.';
 END IF;
 END IF;

 IF NOT v_is_top_admin THEN
 IF NEW."allowDesktopAttendanceGlobal" IS DISTINCT FROM OLD."allowDesktopAttendanceGlobal" THEN
 RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang berhak mengubah kebijakan presensi desktop global.';
 END IF;

 IF NEW."attendanceRadiusMeters" IS DISTINCT FROM OLD."attendanceRadiusMeters"
 AND NEW."attendanceRadiusMeters" > 1000 THEN
 RAISE EXCEPTION 'Operator tidak diizinkan mengatur radius GPS melebihi 1000 meter tanpa persetujuan Kepala Sekolah.';
 END IF;
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_school_sensitive_settings ON public.schools;
CREATE TRIGGER trg_protect_school_sensitive_settings
BEFORE UPDATE ON public.schools
FOR EACH ROW EXECUTE FUNCTION public.protect_school_sensitive_settings();

CREATE OR REPLACE FUNCTION public.protect_user_security_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass_audit BOOLEAN := (current_setting('erp.bypass_audit_guard', true) = 'on');
 v_actor_id UUID;
 v_actor_roles TEXT[];
 v_is_super BOOLEAN;
 v_is_school_admin BOOLEAN;
 v_can_manage BOOLEAN;
 v_protected_roles CONSTANT TEXT[] := ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','BENDAHARA']::text[];
BEGIN
 IF auth.uid() IS NULL OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
 IF TG_OP = 'DELETE' THEN
 RETURN OLD;
 END IF;
 RETURN NEW;
 END IF;

 v_actor_id := auth.uid();
 v_actor_roles := public.get_user_all_roles();
 v_is_super := 'SUPER_ADMIN' = ANY(v_actor_roles);
 v_is_school_admin := v_actor_roles && ARRAY['ADMIN','KEPALA_SEKOLAH']::text[];
 v_can_manage := public.current_user_can_manage_users();

 IF TG_OP = 'DELETE' THEN
 IF OLD."id" = v_actor_id THEN
 RAISE EXCEPTION 'Anda tidak dapat menghapus akun Anda sendiri.';
 END IF;

 IF NOT v_is_super THEN
 IF OLD."role" = 'SUPER_ADMIN'
 OR (OLD."role" = ANY(v_protected_roles) AND NOT v_is_school_admin)
 OR (COALESCE(OLD."additionalRoles", '{}'::text[]) && v_protected_roles AND NOT v_is_school_admin)
 THEN
 RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki otoritas untuk menghapus akun pejabat sekolah (%).', OLD."role";
 END IF;
 END IF;

 RETURN OLD;
 END IF;

 IF TG_OP = 'INSERT' THEN
 IF NOT v_bypass_audit AND NOT v_is_super THEN
 NEW."lastLogin" := NULL;
 NEW."passwordChangedAt" := NULL;
 NEW."passwordChangeCount" := 0;
 END IF;

 IF NOT v_is_super THEN
 IF NEW."role" = 'SUPER_ADMIN' THEN
 RAISE EXCEPTION 'Tidak diizinkan membuat akun SUPER_ADMIN.';
 END IF;

 IF NOT v_is_school_admin THEN
 IF (NEW."role" = ANY(v_protected_roles))
 OR (COALESCE(NEW."additionalRoles", '{}'::text[]) && v_protected_roles)
 THEN
 RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang berwenang menetapkan peran pejabat tinggi sekolah.';
 END IF;
 END IF;
 END IF;

 RETURN NEW;
 END IF;

 IF NOT v_bypass_audit AND NOT v_is_super THEN
 IF NEW."lastLogin" IS DISTINCT FROM OLD."lastLogin"
 OR NEW."passwordChangedAt" IS DISTINCT FROM OLD."passwordChangedAt"
 OR NEW."passwordChangeCount" IS DISTINCT FROM OLD."passwordChangeCount"
 THEN
 RAISE EXCEPTION 'Kolom audit keamanan dan riwayat password hanya dapat diperbarui oleh sistem.';
 END IF;
 END IF;

 IF NOT v_is_super THEN
 IF OLD."role" = 'SUPER_ADMIN' OR NEW."role" = 'SUPER_ADMIN' THEN
 RAISE EXCEPTION 'Tidak memiliki otoritas mengubah akun Super Admin.';
 END IF;

 IF NOT v_is_school_admin THEN
 IF OLD."role" = ANY(v_protected_roles)
 OR NEW."role" = ANY(v_protected_roles)
 OR (COALESCE(OLD."additionalRoles", '{}'::text[]) && v_protected_roles)
 OR (COALESCE(NEW."additionalRoles", '{}'::text[]) && v_protected_roles) THEN
 RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang dapat menetapkan atau mengubah peran pejabat tinggi sekolah.';
 END IF;
 END IF;

 IF NEW."id" = v_actor_id THEN
 IF NEW."schoolId" IS DISTINCT FROM OLD."schoolId"
 AND NOT (v_is_school_admin AND OLD."schoolId" IS NULL AND NEW."schoolId" IS NOT NULL)
 THEN
 RAISE EXCEPTION 'Tidak diizinkan mengubah sekolah pada akun sendiri.';
 END IF;

 IF NEW."role" IS DISTINCT FROM OLD."role"
 OR NEW."additionalRoles" IS DISTINCT FROM OLD."additionalRoles"
 OR NEW."isActive" IS DISTINCT FROM OLD."isActive" THEN
 RAISE EXCEPTION 'Tidak diizinkan mengubah role, tugas tambahan, atau status aktif pada akun sendiri.';
 END IF;
 ELSE
 IF NOT v_can_manage THEN
 RAISE EXCEPTION 'Tidak memiliki otoritas mengubah profil pengguna lain.';
 END IF;
 IF NEW."schoolId" IS DISTINCT FROM OLD."schoolId" THEN
 RAISE EXCEPTION 'Tidak diizinkan memindahkan pengguna lintas sekolah.';
 END IF;
 END IF;
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_security_fields ON public.users;
CREATE TRIGGER users_security_fields
BEFORE INSERT OR UPDATE OR DELETE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.protect_user_security_fields();

CREATE OR REPLACE FUNCTION public.protect_teacher_privilege_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_actor_roles TEXT[];
 v_can_manage BOOLEAN;
 v_is_school_admin BOOLEAN;
 v_target_user RECORD;
 v_privileged_roles CONSTANT TEXT[] := ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH','BENDAHARA']::text[];
BEGIN
 IF auth.uid() IS NULL OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
 RETURN NEW;
 END IF;

 v_actor_roles := public.get_user_all_roles();
 IF 'SUPER_ADMIN' = ANY(v_actor_roles) THEN
 RETURN NEW;
 END IF;

 v_is_school_admin := v_actor_roles && ARRAY['ADMIN','KEPALA_SEKOLAH']::text[];
 v_can_manage := v_actor_roles && ARRAY['ADMIN','KEPALA_SEKOLAH','OPERATOR','STAFF_TU']::text[];

 IF NOT v_can_manage THEN
 IF TG_OP = 'INSERT'
 OR NEW."allowDesktopAttendance" IS DISTINCT FROM OLD."allowDesktopAttendance"
 OR NEW."userId" IS DISTINCT FROM OLD."userId"
 OR NEW."schoolId" IS DISTINCT FROM OLD."schoolId"
 OR NEW."baseSalary" IS DISTINCT FROM OLD."baseSalary"
 OR NEW."tugasTambahan" IS DISTINCT FROM OLD."tugasTambahan"
 OR NEW."nip" IS DISTINCT FROM OLD."nip"
 OR NEW."nuptk" IS DISTINCT FROM OLD."nuptk"
 OR NEW."nik" IS DISTINCT FROM OLD."nik"
 OR NEW."isCertified" IS DISTINCT FROM OLD."isCertified"
 OR NEW."isActive" IS DISTINCT FROM OLD."isActive"
 OR NEW."status" IS DISTINCT FROM OLD."status"
 OR NEW."position" IS DISTINCT FROM OLD."position" THEN
 RAISE EXCEPTION 'Tidak memiliki otoritas mengubah data kepegawaian, jabatan, hak presensi desktop, gaji, atau tautan akun PTK.';
 END IF;
 ELSE
 IF TG_OP = 'UPDATE' AND NEW."schoolId" IS DISTINCT FROM OLD."schoolId" THEN
 RAISE EXCEPTION 'Tidak diizinkan memindahkan data PTK lintas sekolah.';
 END IF;

 IF NOT v_is_school_admin THEN
 IF TG_OP = 'UPDATE' AND OLD."userId" IS NOT NULL AND NEW."userId" IS DISTINCT FROM OLD."userId" THEN
 RAISE EXCEPTION 'Hanya Admin atau Kepala Sekolah yang berwenang mengubah atau melepas tautan akun PTK yang sudah aktif.';
 END IF;

 IF NEW."userId" IS NOT NULL AND (TG_OP = 'INSERT' OR OLD."userId" IS NULL) THEN
 SELECT "schoolId", "role", COALESCE("additionalRoles", '{}'::text[]) AS "additionalRoles"
 INTO v_target_user
 FROM public.users
 WHERE "id" = NEW."userId";

 IF NOT FOUND OR v_target_user."schoolId" IS DISTINCT FROM NEW."schoolId" THEN
 RAISE EXCEPTION 'Akun pengguna yang ditautkan tidak valid atau berasal dari sekolah lain.';
 END IF;

 IF (v_target_user."role" = ANY(v_privileged_roles))
 OR (v_target_user."additionalRoles" && v_privileged_roles)
 THEN
 RAISE EXCEPTION 'Hanya Admin atau Kepala Sekolah yang berwenang menautkan akun pejabat tinggi sekolah.';
 END IF;
 END IF;

 IF NEW."userId" IS NOT NULL THEN
 IF (public.map_tugas_tambahan_to_roles(NEW."tugasTambahan") && ARRAY['KEPALA_SEKOLAH', 'BENDAHARA']::text[])
 OR (TG_OP = 'UPDATE' AND public.map_tugas_tambahan_to_roles(OLD."tugasTambahan") && ARRAY['KEPALA_SEKOLAH', 'BENDAHARA']::text[])
 THEN
 RAISE EXCEPTION 'Penetapan atau perubahan tugas tambahan Kepala Sekolah atau Bendahara pada akun aktif hanya dapat dilakukan oleh Admin atau Kepala Sekolah.';
 END IF;
 END IF;
 END IF;
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_teacher_privilege_fields ON public.teachers;
CREATE TRIGGER trg_protect_teacher_privilege_fields
BEFORE INSERT OR UPDATE ON public.teachers
FOR EACH ROW EXECUTE FUNCTION public.protect_teacher_privilege_fields();

CREATE OR REPLACE FUNCTION public.protect_attendance_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass_att BOOLEAN := (current_setting('erp.bypass_attendance_guard', true) = 'on');
 v_can_approve BOOLEAN;
 v_norm_status TEXT;
BEGIN
 IF auth.uid() IS NULL OR v_bypass_att OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
 RETURN NEW;
 END IF;

 v_can_approve := public.is_school_admin() OR public.current_user_can_manage_administration();
 v_norm_status := upper(trim(COALESCE(NEW."status", '')));

 IF TG_OP = 'INSERT' THEN
 IF NEW."type" = 'GURU' AND NOT v_can_approve THEN
 IF v_norm_status IN ('IZIN', 'SAKIT', 'CUTI', 'DINAS', 'DINAS_LUAR') THEN
 NEW."approvalStatus" := 'PENDING';
 NEW."approvedBy" := NULL;
 NEW."approvedAt" := NULL;
 ELSE
 RAISE EXCEPTION 'Presensi hadir guru wajib direkam melalui sistem verifikasi GPS resmi.';
 END IF;
 END IF;
 ELSIF TG_OP = 'UPDATE' THEN
 IF NOT v_can_approve THEN
 IF NEW."approvalStatus" IS DISTINCT FROM OLD."approvalStatus"
 OR NEW."approvedBy" IS DISTINCT FROM OLD."approvedBy"
 OR NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt" THEN
 RAISE EXCEPTION 'Hanya Admin, Kepala Sekolah, atau Tata Usaha yang dapat mengubah status persetujuan presensi/izin.';
 END IF;

 IF OLD."type" = 'GURU' THEN
 IF OLD."approvalStatus" IN ('APPROVED', 'REJECTED') THEN
 RAISE EXCEPTION 'Pengajuan izin/sakit/dinas yang sudah diproses tidak dapat diubah kembali.';
 END IF;

 IF NEW."status" IS DISTINCT FROM OLD."status"
 OR NEW."date" IS DISTINCT FROM OLD."date"
 OR NEW."checkInTime" IS DISTINCT FROM OLD."checkInTime"
 OR NEW."checkOutTime" IS DISTINCT FROM OLD."checkOutTime"
 OR NEW."checkInLat" IS DISTINCT FROM OLD."checkInLat"
 OR NEW."checkInLng" IS DISTINCT FROM OLD."checkInLng"
 OR NEW."checkOutLat" IS DISTINCT FROM OLD."checkOutLat"
 OR NEW."checkOutLng" IS DISTINCT FROM OLD."checkOutLng"
 OR NEW."leaveRequestId" IS DISTINCT FROM OLD."leaveRequestId" THEN
 RAISE EXCEPTION 'Data presensi guru tidak dapat dimodifikasi secara manual setelah terekam.';
 END IF;
 END IF;
 ELSIF NEW."approvalStatus" IN ('APPROVED', 'REJECTED')
 AND NEW."approvalStatus" IS DISTINCT FROM OLD."approvalStatus"
 THEN
 NEW."approvedBy" := COALESCE(NEW."approvedBy", auth.uid());
 NEW."approvedAt" := COALESCE(NEW."approvedAt", now());
 END IF;
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS attendances_approval_guard ON public.attendances;
CREATE TRIGGER attendances_approval_guard
BEFORE INSERT OR UPDATE ON public.attendances
FOR EACH ROW EXECUTE FUNCTION public.protect_attendance_approval();

CREATE OR REPLACE FUNCTION public.protect_teacher_leave_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass BOOLEAN := (current_setting('erp.bypass_leave_guard', true) = 'on');
 v_can_manage_leave BOOLEAN;
 v_work_days INTEGER;
BEGIN
 IF auth.uid() IS NULL OR v_bypass OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
 RETURN NEW;
 END IF;

 v_can_manage_leave := public.is_school_admin() OR public.current_user_can_manage_administration();

 IF TG_OP = 'INSERT' THEN
 v_work_days := public.calculate_school_work_days(NEW."schoolId", NEW."startDate", NEW."endDate", true);
 IF v_work_days <= 0 THEN
 RAISE EXCEPTION 'Rentang tanggal cuti tidak mengandung hari kerja aktif sekolah.';
 END IF;

 NEW."totalWorkDays" := v_work_days;
 NEW."totalCalendarDays" := (NEW."endDate" - NEW."startDate") + 1;
 NEW."deductsAnnualQuota" := (NEW."leaveType" = 'CUTI_TAHUNAN');
 NEW."createdBy" := COALESCE(auth.uid(), NEW."createdBy");

 IF NOT v_can_manage_leave THEN
 NEW."status" := 'PENDING';
 NEW."verifiedBy" := NULL;
 NEW."verifiedAt" := NULL;
 NEW."reviewedBy" := NULL;
 NEW."reviewedAt" := NULL;
 NEW."decisionLetterNumber" := NULL;
 END IF;

 RETURN NEW;
 END IF;

 IF NEW."schoolId" IS DISTINCT FROM OLD."schoolId"
 OR NEW."teacherId" IS DISTINCT FROM OLD."teacherId"
 OR NEW."requestNumber" IS DISTINCT FROM OLD."requestNumber"
 OR NEW."leaveType" IS DISTINCT FROM OLD."leaveType"
 OR NEW."startDate" IS DISTINCT FROM OLD."startDate"
 OR NEW."endDate" IS DISTINCT FROM OLD."endDate"
 OR NEW."totalWorkDays" IS DISTINCT FROM OLD."totalWorkDays"
 OR NEW."totalCalendarDays" IS DISTINCT FROM OLD."totalCalendarDays"
 OR NEW."deductsAnnualQuota" IS DISTINCT FROM OLD."deductsAnnualQuota"
 THEN
 RAISE EXCEPTION 'Perubahan jenis/tanggal atau durasi cuti tidak diizinkan setelah pengajuan dibuat.';
 END IF;

 IF NOT v_can_manage_leave THEN
 IF NEW."status" IS DISTINCT FROM OLD."status"
 OR NEW."verifiedBy" IS DISTINCT FROM OLD."verifiedBy"
 OR NEW."verifiedAt" IS DISTINCT FROM OLD."verifiedAt"
 OR NEW."reviewedBy" IS DISTINCT FROM OLD."reviewedBy"
 OR NEW."reviewedAt" IS DISTINCT FROM OLD."reviewedAt"
 OR NEW."decisionLetterNumber" IS DISTINCT FROM OLD."decisionLetterNumber" THEN
 RAISE EXCEPTION 'Hanya Kepala Sekolah, Admin, atau Tata Usaha yang berwenang memverifikasi atau menyetujui pengajuan cuti.';
 END IF;

 IF OLD."status" <> 'PENDING' THEN
 RAISE EXCEPTION 'Pengajuan cuti yang sudah diverifikasi atau diproses tidak dapat diubah isinya.';
 END IF;
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_teacher_leave_mutation ON public.teacher_leave_requests;
CREATE TRIGGER trg_protect_teacher_leave_mutation
BEFORE INSERT OR UPDATE ON public.teacher_leave_requests
FOR EACH ROW EXECUTE FUNCTION public.protect_teacher_leave_mutation();

CREATE OR REPLACE FUNCTION public.protect_teacher_leave_quota_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass BOOLEAN := (current_setting('erp.bypass_leave_guard', true) = 'on');
 v_can_manage_leave BOOLEAN;
BEGIN
 IF auth.uid() IS NULL OR v_bypass OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
 IF TG_OP = 'DELETE' THEN
 RETURN OLD;
 END IF;
 RETURN NEW;
 END IF;

 v_can_manage_leave := public.is_school_admin() OR public.current_user_can_manage_administration();
 IF NOT v_can_manage_leave THEN
 RAISE EXCEPTION 'Hanya Kepala Sekolah, Admin, atau Tata Usaha yang dapat mengubah saldo kuota cuti pegawai.';
 END IF;

 IF TG_OP = 'DELETE' THEN
 RAISE EXCEPTION 'Data kuota cuti tahunan PTK tidak dapat dihapus secara langsung.';
 END IF;

 IF TG_OP = 'INSERT' THEN
 NEW."usedDays" := 0;
 NEW."pendingDays" := 0;
 RETURN NEW;
 END IF;

 IF NEW."schoolId" IS DISTINCT FROM OLD."schoolId"
 OR NEW."teacherId" IS DISTINCT FROM OLD."teacherId"
 OR NEW."year" IS DISTINCT FROM OLD."year"
 OR NEW."usedDays" IS DISTINCT FROM OLD."usedDays"
 OR NEW."pendingDays" IS DISTINCT FROM OLD."pendingDays"
 THEN
 RAISE EXCEPTION 'Saldo cuti terpakai (usedDays) dan tertunda (pendingDays) dikelola otomatis oleh sistem pengajuan cuti.';
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_teacher_leave_quota_mutation ON public.teacher_leave_quotas;
CREATE TRIGGER trg_protect_teacher_leave_quota_mutation
BEFORE INSERT OR UPDATE OR DELETE ON public.teacher_leave_quotas
FOR EACH ROW EXECUTE FUNCTION public.protect_teacher_leave_quota_mutation();

CREATE OR REPLACE FUNCTION public.init_teacher_leave_quota_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_default_quota INTEGER := 12;
 v_tz TEXT := public.get_school_timezone(NEW."schoolId");
 v_year INTEGER := EXTRACT(YEAR FROM (now() AT TIME ZONE v_tz))::INTEGER;
BEGIN
 SELECT COALESCE("defaultAnnualLeaveQuota", 12)
 INTO v_default_quota
 FROM public.schools
 WHERE "id" = NEW."schoolId";

 PERFORM set_config('erp.bypass_leave_guard', 'on', true);

 INSERT INTO public.teacher_leave_quotas (
 "schoolId", "teacherId", "year", "annualQuota", "carryOverDays", "usedDays", "pendingDays"
 )
 VALUES (
 NEW."schoolId", NEW."id", v_year, v_default_quota, 0, 0, 0
 )
 ON CONFLICT ("schoolId", "teacherId", "year") DO NOTHING;

 PERFORM set_config('erp.bypass_leave_guard', 'off', true);

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_init_teacher_leave_quota_on_insert ON public.teachers;
CREATE TRIGGER trg_init_teacher_leave_quota_on_insert
AFTER INSERT ON public.teachers
FOR EACH ROW EXECUTE FUNCTION public.init_teacher_leave_quota_on_insert();

CREATE OR REPLACE FUNCTION public.sync_new_teacher_desktop_attendance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_global_desktop BOOLEAN := false;
BEGIN
 SELECT COALESCE("allowDesktopAttendanceGlobal", false)
 INTO v_global_desktop
 FROM public.schools
 WHERE "id" = NEW."schoolId";

 IF v_global_desktop THEN
 NEW."allowDesktopAttendance" := true;
 END IF;
 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_new_teacher_desktop_attendance ON public.teachers;
CREATE TRIGGER trg_sync_new_teacher_desktop_attendance
BEFORE INSERT ON public.teachers
FOR EACH ROW EXECUTE FUNCTION public.sync_new_teacher_desktop_attendance();

CREATE OR REPLACE FUNCTION public.append_special_event_note_to_attendance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_event_reason TEXT;
 v_tag TEXT;
BEGIN
 SELECT trim(e."reason")
 INTO v_event_reason
 FROM public.school_special_events e
 WHERE e."schoolId" = NEW."schoolId"
 AND e."eventDate" = NEW."date"
 AND e."isActive" = true
 AND (e."targetType" = 'ALL' OR e."targetType" = NEW."type")
 ORDER BY
 CASE WHEN e."targetType" = NEW."type" THEN 0 ELSE 1 END,
 e."createdAt" DESC
 LIMIT 1;

 IF v_event_reason IS NOT NULL AND v_event_reason <> '' THEN
 IF lower(v_event_reason) = 'kegiatan khusus sekolah' THEN
 v_tag := '[Kegiatan Khusus Sekolah]';
 ELSE
 v_tag := '[Kegiatan Khusus: ' || v_event_reason || ']';
 END IF;

 IF NEW."notes" IS NULL OR trim(NEW."notes") = '' THEN
 NEW."notes" := v_tag;
 ELSIF position(lower(v_tag) IN lower(NEW."notes")) = 0 THEN
 NEW."notes" := trim(NEW."notes") || ' | ' || v_tag;
 END IF;
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_attendances_special_event_note ON public.attendances;
CREATE TRIGGER trg_attendances_special_event_note
BEFORE INSERT OR UPDATE ON public.attendances
FOR EACH ROW EXECUTE FUNCTION public.append_special_event_note_to_attendance();

CREATE OR REPLACE FUNCTION public.trg_fn_audit_auth_password_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_user RECORD;
 v_now TIMESTAMPTZ := now();
 v_already_logged BOOLEAN;
 v_ip TEXT;
 v_ua TEXT;
BEGIN
 IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password THEN
 SELECT "id", "schoolId", "email", "fullName", "role", "passwordChangedAt"
 INTO v_user
 FROM public.users
 WHERE "id" = NEW.id;

 IF FOUND THEN
 v_already_logged := (
 v_user."passwordChangedAt" IS NOT NULL
 AND v_user."passwordChangedAt" >= (v_now - INTERVAL '5 seconds')
 );

 IF NOT v_already_logged THEN
 v_ip := COALESCE(public.extract_request_ip(), 'Via Auth Reset/System');
 v_ua := COALESCE(public.extract_request_user_agent(), 'Supabase Auth');

 PERFORM set_config('erp.bypass_audit_guard', 'on', true);

 UPDATE public.users
 SET
 "passwordChangedAt" = v_now,
 "passwordChangeCount" = COALESCE("passwordChangeCount", 0) + 1,
 "isFirstLogin" = false,
 "updatedAt" = v_now
 WHERE "id" = NEW.id;

 INSERT INTO public.user_security_profiles (
 "userId", "passwordChangedIp", "updatedAt"
 )
 VALUES (
 NEW.id, v_ip, v_now
 )
 ON CONFLICT ("userId") DO UPDATE SET
 "passwordChangedIp" = EXCLUDED."passwordChangedIp",
 "updatedAt" = v_now;

 PERFORM set_config('erp.bypass_audit_guard', 'off', true);

 INSERT INTO public.audit_logs (
 "userId",
 "schoolId",
 "action",
 "module",
 "entityType",
 "entityId",
 "newValues",
 "ipAddress",
 "userAgent",
 "createdAt"
 ) VALUES (
 NEW.id,
 v_user."schoolId",
 'CHANGE_PASSWORD',
 'AUTH',
 'USER',
 NEW.id::text,
 jsonb_build_object(
 'targetUserId', NEW.id,
 'targetEmail', v_user."email",
 'targetFullName', v_user."fullName",
 'method', 'AUTH_SYSTEM_UPDATE',
 'changedAt', v_now
 ),
 v_ip,
 v_ua,
 v_now
 );
 END IF;
 END IF;
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_auth_password_update ON auth.users;
CREATE TRIGGER trg_audit_auth_password_update
AFTER UPDATE OF encrypted_password ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.trg_fn_audit_auth_password_change();

CREATE OR REPLACE FUNCTION public.auto_delete_auth_on_student_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
 link_record RECORD;
BEGIN
 FOR link_record IN
 SELECT "userId", "relationship"
 FROM public.user_student_links
 WHERE "studentId" = OLD."id"
 LOOP
 IF link_record."relationship" = 'SISWA' THEN
 DELETE FROM auth.users
 WHERE id = link_record."userId"
 AND EXISTS (
 SELECT 1 FROM public.users u
 WHERE u."id" = link_record."userId"
 AND u."role" = 'SISWA'
 AND u."additionalRoles" = '{}'::text[]
 )
 AND NOT EXISTS (
 SELECT 1 FROM public.teachers t
 WHERE t."userId" = link_record."userId"
 );
 ELSE
 IF NOT EXISTS (
 SELECT 1 FROM public.user_student_links
 WHERE "userId" = link_record."userId"
 AND "studentId" <> OLD."id"
 ) THEN
 DELETE FROM auth.users
 WHERE id = link_record."userId"
 AND EXISTS (
 SELECT 1 FROM public.users u
 WHERE u."id" = link_record."userId"
 AND u."role" = 'ORANG_TUA'
 AND u."additionalRoles" = '{}'::text[]
 )
 AND NOT EXISTS (
 SELECT 1 FROM public.teachers t
 WHERE t."userId" = link_record."userId"
 );
 END IF;
 END IF;
 END LOOP;

 RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_delete_student_auth ON public.students;
CREATE TRIGGER trg_delete_student_auth
BEFORE DELETE ON public.students
FOR EACH ROW EXECUTE FUNCTION public.auto_delete_auth_on_student_delete();

CREATE OR REPLACE FUNCTION public.auto_delete_auth_on_teacher_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
 IF OLD."userId" IS NOT NULL THEN
 DELETE FROM auth.users
 WHERE id = OLD."userId"
 AND NOT EXISTS (
 SELECT 1 FROM public.users u
 WHERE u."id" = OLD."userId"
 AND (u."role" IN ('SUPER_ADMIN', 'ADMIN') OR u."additionalRoles" @> ARRAY['ADMIN']::text[])
 )
 AND NOT EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."userId" = OLD."userId"
 );
 END IF;
 RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_delete_teacher_auth ON public.teachers;
CREATE TRIGGER trg_delete_teacher_auth
AFTER DELETE ON public.teachers
FOR EACH ROW EXECUTE FUNCTION public.auto_delete_auth_on_teacher_delete();

-- Sinkronisasi Stok Inventaris Otomatis dari Ledger
CREATE OR REPLACE FUNCTION public.inventory_item_initial_stock_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
 IF NEW."quantity" > 0 THEN
 INSERT INTO public.inventory_transactions (
 "schoolId", "itemId", "type", "quantity", "reference", "notes", "recordedBy"
 ) VALUES (
 NEW."schoolId",
 NEW."id",
 'SALDO_AWAL',
 NEW."quantity",
 'INIT-STOCK',
 'Saldo awal otomatis saat pembuatan data barang inventaris',
 auth.uid()
 );
 END IF;
 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_item_initial_stock ON public.inventory_items;
CREATE TRIGGER trg_inventory_item_initial_stock
AFTER INSERT ON public.inventory_items
FOR EACH ROW EXECUTE FUNCTION public.inventory_item_initial_stock_trigger();

CREATE OR REPLACE FUNCTION public.inventory_item_quantity_sync_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass BOOLEAN := (current_setting('erp.bypass_inventory_guard', true) = 'on');
 v_diff NUMERIC(15,2);
BEGIN
 IF v_bypass OR NEW."quantity" IS NOT DISTINCT FROM OLD."quantity" THEN
 RETURN NEW;
 END IF;

 v_diff := NEW."quantity" - OLD."quantity";

 IF v_diff > 0 THEN
 INSERT INTO public.inventory_transactions (
 "schoolId", "itemId", "type", "quantity", "reference", "notes", "recordedBy"
 ) VALUES (
 NEW."schoolId",
 NEW."id",
 'PENYESUAIAN_MASUK',
 v_diff,
 'ADJ-AUTO',
 'Penyesuaian stok masuk otomatis dari pembaruan master inventaris',
 auth.uid()
 );
 ELSIF v_diff < 0 THEN
 INSERT INTO public.inventory_transactions (
 "schoolId", "itemId", "type", "quantity", "reference", "notes", "recordedBy"
 ) VALUES (
 NEW."schoolId",
 NEW."id",
 'PENYESUAIAN_KELUAR',
 abs(v_diff),
 'ADJ-AUTO',
 'Penyesuaian stok keluar otomatis dari pembaruan master inventaris',
 auth.uid()
 );
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_item_quantity_sync ON public.inventory_items;
CREATE TRIGGER trg_inventory_item_quantity_sync
AFTER UPDATE OF "quantity" ON public.inventory_items
FOR EACH ROW EXECUTE FUNCTION public.inventory_item_quantity_sync_trigger();

CREATE OR REPLACE FUNCTION public.sync_inventory_quantity(p_item_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_current_qty NUMERIC(15,2);
 v_balance NUMERIC(15,2);
BEGIN
 SELECT i."quantity" INTO v_current_qty
 FROM public.inventory_items i
 WHERE i."id" = p_item_id
 FOR UPDATE;

 IF NOT FOUND THEN
 RETURN;
 END IF;

 SELECT COALESCE(
 SUM(
 CASE
 WHEN t."type" IN ('SALDO_AWAL','MASUK','PENYESUAIAN','PENYESUAIAN_MASUK') THEN t."quantity"
 WHEN t."type" IN ('KELUAR','PENYESUAIAN_KELUAR') THEN -t."quantity"
 ELSE 0
 END
 ), 0
 )
 INTO v_balance
 FROM public.inventory_transactions t
 WHERE t."itemId" = p_item_id;

 IF v_balance < 0 THEN
 RAISE EXCEPTION 'Stok tidak boleh menjadi negatif.';
 END IF;

 IF v_current_qty IS DISTINCT FROM v_balance THEN
 PERFORM set_config('erp.bypass_inventory_guard', 'on', true);

 UPDATE public.inventory_items
 SET "quantity" = v_balance,
 "updatedAt" = now()
 WHERE "id" = p_item_id;

 PERFORM set_config('erp.bypass_inventory_guard', 'off', true);
 END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.inventory_transaction_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
 PERFORM public.sync_inventory_quantity(OLD."itemId");
 RETURN OLD;
 END IF;

 PERFORM public.sync_inventory_quantity(NEW."itemId");

 IF TG_OP = 'UPDATE' AND OLD."itemId" IS DISTINCT FROM NEW."itemId" THEN
 PERFORM public.sync_inventory_quantity(OLD."itemId");
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS inventory_quantity_trigger ON public.inventory_transactions;
CREATE TRIGGER inventory_quantity_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.inventory_transactions
FOR EACH ROW EXECUTE FUNCTION public.inventory_transaction_trigger();

-- Kalkulasi Tagihan Siswa, Anti-Overpayment & Otomatis LUNAS jika Rp 0
CREATE OR REPLACE FUNCTION public.recalculate_student_bill(p_bill_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_total NUMERIC(15,2);
 v_current_status TEXT;
 v_paid NUMERIC(15,2);
 v_status TEXT;
BEGIN
 SELECT "totalAmount", "status"
 INTO v_total, v_current_status
 FROM public.student_bills
 WHERE "id" = p_bill_id
 FOR UPDATE;

 IF v_total IS NULL THEN
 RETURN;
 END IF;

 SELECT COALESCE(
 SUM(CASE WHEN "status" = 'BERHASIL' THEN "amount" ELSE 0 END), 0
 )
 INTO v_paid
 FROM public.payment_transactions
 WHERE "billId" = p_bill_id;

 IF v_current_status = 'DIBATALKAN' AND v_paid > 0 THEN
 RAISE EXCEPTION 'Tagihan yang sudah dibatalkan tidak dapat menerima pembayaran aktif.';
 END IF;

 IF v_paid > v_total THEN
 RAISE EXCEPTION 'Total pembayaran (Rp %) melebihi total tagihan (Rp %). Sisa tagihan tidak mencukupi.',
 v_paid, v_total;
 END IF;

 IF v_total = 0 OR v_paid >= v_total THEN
 v_status := 'LUNAS';
 ELSIF v_paid <= 0 THEN
 v_status := 'BELUM_BAYAR';
 ELSE
 v_status := 'CICILAN';
 END IF;

 PERFORM set_config('erp.bypass_bill_guard', 'on', true);

 UPDATE public.student_bills
 SET "paidAmount" = v_paid,
 "status" = CASE WHEN "status" = 'DIBATALKAN' THEN 'DIBATALKAN' ELSE v_status END,
 "updatedAt" = now()
 WHERE "id" = p_bill_id;

 PERFORM set_config('erp.bypass_bill_guard', 'off', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.payment_change_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
 PERFORM public.recalculate_student_bill(OLD."billId");
 RETURN OLD;
 END IF;

 PERFORM public.recalculate_student_bill(NEW."billId");

 IF TG_OP = 'UPDATE' AND OLD."billId" IS DISTINCT FROM NEW."billId" THEN
 PERFORM public.recalculate_student_bill(OLD."billId");
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payment_status_trigger ON public.payment_transactions;
CREATE TRIGGER payment_status_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.payment_transactions
FOR EACH ROW EXECUTE FUNCTION public.payment_change_trigger();

CREATE OR REPLACE FUNCTION public.student_bill_amount_change_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass_bill BOOLEAN := (current_setting('erp.bypass_bill_guard', true) = 'on');
BEGIN
 IF TG_OP = 'INSERT' THEN
 NEW."paidAmount" := 0;
 IF NEW."status" <> 'DIBATALKAN' THEN
 IF NEW."totalAmount" = 0 THEN
 NEW."status" := 'LUNAS';
 ELSE
 NEW."status" := 'BELUM_BAYAR';
 END IF;
 END IF;
 RETURN NEW;
 END IF;

 IF NOT v_bypass_bill AND NEW."paidAmount" IS DISTINCT FROM OLD."paidAmount" THEN
 RAISE EXCEPTION 'Nominal terbayar (paidAmount) dikelola otomatis dari transaksi pembayaran.';
 END IF;

 IF NEW."totalAmount" < NEW."paidAmount" THEN
 RAISE EXCEPTION 'Total tagihan baru (Rp %) tidak boleh lebih kecil dari jumlah yang sudah dibayar (Rp %).',
 NEW."totalAmount", NEW."paidAmount";
 END IF;

 IF NEW."status" <> 'DIBATALKAN' THEN
 IF NEW."totalAmount" = 0 OR NEW."paidAmount" >= NEW."totalAmount" THEN
 NEW."status" := 'LUNAS';
 ELSIF NEW."paidAmount" <= 0 THEN
 NEW."status" := 'BELUM_BAYAR';
 ELSE
 NEW."status" := 'CICILAN';
 END IF;
 ELSIF NEW."paidAmount" > 0 THEN
 RAISE EXCEPTION 'Tagihan yang memiliki pembayaran berhasil tidak dapat langsung dibatalkan.';
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_student_bill_amount_guard ON public.student_bills;
DROP TRIGGER IF EXISTS student_bills_amount_sync ON public.student_bills;
CREATE TRIGGER trg_student_bill_amount_guard
BEFORE INSERT OR UPDATE ON public.student_bills
FOR EACH ROW EXECUTE FUNCTION public.student_bill_amount_change_trigger();

-- Sinkronisasi Stok Buku Perpustakaan
CREATE OR REPLACE FUNCTION public.sync_library_book_copies(p_book_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_total INTEGER;
 v_borrowed INTEGER;
 v_available INTEGER;
BEGIN
 SELECT "totalCopies" INTO v_total
 FROM public.library_books
 WHERE "id" = p_book_id
 FOR UPDATE;

 IF NOT FOUND THEN
 RETURN;
 END IF;

 SELECT COALESCE(
 SUM(CASE WHEN l."status" IN ('DIPINJAM', 'TERLAMBAT', 'HILANG') THEN l."quantity" ELSE 0 END), 0
 )
 INTO v_borrowed
 FROM public.library_loans l
 WHERE l."bookId" = p_book_id;

 v_available := v_total - v_borrowed;

 IF v_available < 0 THEN
 RAISE EXCEPTION 'Stok eksemplar buku tersedia tidak mencukupi untuk peminjaman ini.';
 END IF;

 PERFORM set_config('erp.bypass_library_guard', 'on', true);

 UPDATE public.library_books
 SET "availableCopies" = v_available,
 "updatedAt" = now()
 WHERE "id" = p_book_id;

 PERFORM set_config('erp.bypass_library_guard', 'off', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.library_loan_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
 PERFORM public.sync_library_book_copies(OLD."bookId");
 RETURN OLD;
 END IF;

 PERFORM public.sync_library_book_copies(NEW."bookId");

 IF TG_OP = 'UPDATE' AND OLD."bookId" IS DISTINCT FROM NEW."bookId" THEN
 PERFORM public.sync_library_book_copies(OLD."bookId");
 END IF;

 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS library_loans_copies_trigger ON public.library_loans;
CREATE TRIGGER library_loans_copies_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.library_loans
FOR EACH ROW EXECUTE FUNCTION public.library_loan_trigger();

CREATE OR REPLACE FUNCTION public.library_book_total_copies_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_bypass BOOLEAN := (current_setting('erp.bypass_library_guard', true) = 'on');
 v_borrowed INTEGER;
BEGIN
 IF v_bypass THEN
 RETURN NEW;
 END IF;

 SELECT COALESCE(
 SUM(CASE WHEN l."status" IN ('DIPINJAM', 'TERLAMBAT', 'HILANG') THEN l."quantity" ELSE 0 END), 0
 )
 INTO v_borrowed
 FROM public.library_loans l
 WHERE l."bookId" = NEW."id";

 IF NEW."totalCopies" < v_borrowed THEN
 RAISE EXCEPTION 'Total eksemplar (%) tidak boleh lebih kecil dari jumlah buku yang sedang dipinjam/hilang (%).',
 NEW."totalCopies", v_borrowed;
 END IF;

 NEW."availableCopies" := NEW."totalCopies" - v_borrowed;
 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS library_books_total_copies_sync ON public.library_books;
CREATE TRIGGER library_books_total_copies_sync
BEFORE INSERT OR UPDATE OF "totalCopies", "availableCopies" ON public.library_books
FOR EACH ROW EXECUTE FUNCTION public.library_book_total_copies_trigger();

-- ============================================================================
-- 14. RPC FUNCTIONS LENGKAP (LOGIN RESOLVER, WA, HOLIDAY GUARD, GPS, CUTI PTK
-- LINTAS TAHUN, AKADEMIK, IMPOR DAPODIK, RAPORT, FOTO PTK & AUDIT KEAMANAN)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.clean_dapodik_str(p_val TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp
AS $$
 SELECT CASE
 WHEN p_val IS NULL THEN NULL
 WHEN trim(p_val) IN ('', '-') THEN NULL
 ELSE trim(p_val)
 END;
$$;

CREATE OR REPLACE FUNCTION public.parse_dapodik_bool(p_val TEXT, p_default BOOLEAN DEFAULT false)
RETURNS BOOLEAN
LANGUAGE plpgsql IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
 v_clean TEXT := lower(trim(COALESCE(p_val, '')));
BEGIN
 IF v_clean = '' OR v_clean = '-' THEN
 RETURN p_default;
 ELSIF v_clean IN ('true', 't', '1', 'yes', 'y', 'ya', 'on') THEN
 RETURN true;
 ELSIF v_clean IN ('false', 'f', '0', 'no', 'n', 'tidak', 'off') THEN
 RETURN false;
 END IF;
 RETURN p_default;
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_user_email(identifier TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 clean_id TEXT;
 master_record RECORD;
 v_linked_email TEXT;
BEGIN
 IF identifier IS NULL OR trim(identifier) = '' THEN
 RETURN NULL;
 END IF;

 clean_id := REPLACE(REPLACE(trim(identifier), ' ', ''), '-', '');

 SELECT * INTO master_record FROM public.teachers
 WHERE REPLACE(REPLACE(nuptk, ' ', ''), '-', '') = clean_id
 OR REPLACE(REPLACE(nip, ' ', ''), '-', '') = clean_id
 OR REPLACE(REPLACE(nik, ' ', ''), '-', '') = clean_id
 ORDER BY
 ("userId" IS NOT NULL) DESC,
 "isActive" DESC,
 "updatedAt" DESC
 LIMIT 1;

 IF FOUND THEN
 IF master_record."userId" IS NOT NULL THEN
 SELECT u."email" INTO v_linked_email
 FROM public.users u
 WHERE u."id" = master_record."userId"
 LIMIT 1;

 IF v_linked_email IS NOT NULL AND trim(v_linked_email) <> '' THEN
 RETURN LOWER(TRIM(v_linked_email));
 END IF;
 END IF;

 IF master_record.email IS NOT NULL AND TRIM(master_record.email) <> '' THEN
 RETURN LOWER(TRIM(master_record.email));
 ELSIF master_record.nuptk IS NOT NULL AND TRIM(master_record.nuptk) <> '' THEN
 RETURN LOWER(REPLACE(REPLACE(TRIM(master_record.nuptk), ' ', ''), '-', '') || '@sistem.local');
 ELSIF master_record.nip IS NOT NULL AND TRIM(master_record.nip) <> '' THEN
 RETURN LOWER(REPLACE(REPLACE(TRIM(master_record.nip), ' ', ''), '-', '') || '@sistem.local');
 ELSIF master_record.nik IS NOT NULL AND TRIM(master_record.nik) <> '' THEN
 RETURN LOWER(REPLACE(REPLACE(TRIM(master_record.nik), ' ', ''), '-', '') || '@sistem.local');
 ELSE
 RETURN LOWER(SUBSTRING(master_record.id::text FROM 1 FOR 8) || '@sistem.local');
 END IF;
 END IF;

 SELECT s.* INTO master_record FROM public.students s
 WHERE REPLACE(REPLACE(s.nisn, ' ', ''), '-', '') = clean_id
 OR REPLACE(REPLACE(s.nis, ' ', ''), '-', '') = clean_id
 OR REPLACE(REPLACE(s.nik, ' ', ''), '-', '') = clean_id
 OR REPLACE(REPLACE(s."noPesertaUn", ' ', ''), '-', '') = clean_id
 ORDER BY
 EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = s."id" AND l."relationship" = 'SISWA'
 ) DESC,
 (s."status" = 'AKTIF') DESC,
 s."updatedAt" DESC
 LIMIT 1;

 IF FOUND THEN
 SELECT u."email" INTO v_linked_email
 FROM public.user_student_links l
 JOIN public.users u ON u."id" = l."userId"
 WHERE l."studentId" = master_record."id"
 AND l."relationship" = 'SISWA'
 LIMIT 1;

 IF v_linked_email IS NOT NULL AND trim(v_linked_email) <> '' THEN
 RETURN LOWER(TRIM(v_linked_email));
 END IF;

 IF master_record.email IS NOT NULL AND TRIM(master_record.email) <> '' THEN
 RETURN LOWER(TRIM(master_record.email));
 ELSIF master_record.nisn IS NOT NULL AND TRIM(master_record.nisn) <> '' THEN
 RETURN LOWER(REPLACE(REPLACE(TRIM(master_record.nisn), ' ', ''), '-', '') || '@sistem.local');
 ELSIF master_record.nis IS NOT NULL AND TRIM(master_record.nis) <> '' THEN
 RETURN LOWER(REPLACE(REPLACE(TRIM(master_record.nis), ' ', ''), '-', '') || '@sistem.local');
 ELSIF master_record.nik IS NOT NULL AND TRIM(master_record.nik) <> '' THEN
 RETURN LOWER(REPLACE(REPLACE(TRIM(master_record.nik), ' ', ''), '-', '') || '@sistem.local');
 ELSE
 RETURN LOWER(SUBSTRING(master_record.id::text FROM 1 FOR 8) || '@sistem.local');
 END IF;
 END IF;

 SELECT p.* INTO master_record FROM public.student_parents p
 WHERE REPLACE(REPLACE(p.nik, ' ', ''), '-', '') = clean_id
 ORDER BY
 EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = p."studentId" AND l."relationship" <> 'SISWA'
 ) DESC,
 p."updatedAt" DESC
 LIMIT 1;

 IF FOUND THEN
 SELECT u."email" INTO v_linked_email
 FROM public.user_student_links l
 JOIN public.users u ON u."id" = l."userId"
 WHERE l."studentId" = master_record."studentId"
 AND l."relationship" <> 'SISWA'
 ORDER BY
 CASE
 WHEN lower(trim(u."email")) = lower(trim(COALESCE(master_record.email, ''))) THEN 0
 WHEN l."isPrimary" = true THEN 1
 ELSE 2
 END
 LIMIT 1;

 IF v_linked_email IS NOT NULL AND trim(v_linked_email) <> '' THEN
 RETURN LOWER(TRIM(v_linked_email));
 END IF;

 IF master_record.email IS NOT NULL AND TRIM(master_record.email) <> '' THEN
 RETURN LOWER(TRIM(master_record.email));
 ELSIF master_record.nik IS NOT NULL AND TRIM(master_record.nik) <> '' THEN
 RETURN LOWER(REPLACE(REPLACE(TRIM(master_record.nik), ' ', ''), '-', '') || '@sistem.local');
 ELSE
 RETURN LOWER('w-' || SUBSTRING(master_record."studentId"::text FROM 1 FOR 6) || '@sistem.local');
 END IF;
 END IF;

 RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_school_teachers_directory(
 p_school_id UUID DEFAULT NULL
)
RETURNS TABLE (
 "id" UUID,
 "schoolId" UUID,
 "fullName" TEXT,
 "gender" TEXT,
 "position" TEXT,
 "subjects" TEXT,
 "tugasTambahan" TEXT,
 "photoUrl" TEXT,
 "isActive" BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_target_school UUID;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF public.is_super_admin() THEN
 v_target_school := p_school_id;
 ELSE
 v_target_school := public.get_user_school_id();
 IF v_target_school IS NULL THEN
 RETURN;
 END IF;
 IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
 RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
 END IF;
 END IF;

 RETURN QUERY
 SELECT
 t."id",
 t."schoolId",
 t."fullName",
 t."gender",
 t."position",
 t."subjects",
 t."tugasTambahan",
 t."photoUrl",
 t."isActive"
 FROM public.teachers t
 WHERE (v_target_school IS NULL OR t."schoolId" = v_target_school)
 AND t."isActive" = true
 ORDER BY t."fullName" ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_student_wa_recipient(p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_student RECORD;
 v_wa_enabled BOOLEAN;
 v_parent_phone TEXT;
 v_final_phone TEXT;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_user_active() THEN
 RETURN jsonb_build_object('eligible', false, 'reason', 'UNAUTHORIZED');
 END IF;

 IF NOT public.is_super_admin()
 AND ((public.get_user_all_roles()) <@ ARRAY['ORANG_TUA', 'SISWA']::text[])
 THEN
 RETURN jsonb_build_object('eligible', false, 'reason', 'FORBIDDEN');
 END IF;

 SELECT
 s."id",
 s."schoolId",
 s."fullName" AS "studentName",
 s."phone" AS "studentPhone",
 s."telepon" AS "studentTelepon",
 COALESCE(c."name", '-') AS "className",
 sc."name" AS "schoolName"
 INTO v_student
 FROM public.students s
 JOIN public.schools sc ON sc."id" = s."schoolId"
 LEFT JOIN public.classes c ON c."id" = s."classId"
 WHERE s."id" = p_student_id
 LIMIT 1;

 IF v_student.id IS NULL THEN
 RETURN jsonb_build_object('eligible', false, 'reason', 'STUDENT_NOT_FOUND');
 END IF;

 IF NOT public.is_super_admin() AND v_student."schoolId" IS DISTINCT FROM public.get_user_school_id() THEN
 RETURN jsonb_build_object('eligible', false, 'reason', 'FORBIDDEN');
 END IF;

 SELECT "isEnabled" INTO v_wa_enabled
 FROM public.school_wa_configs
 WHERE "schoolId" = v_student."schoolId"
 LIMIT 1;

 IF COALESCE(v_wa_enabled, false) IS NOT TRUE THEN
 RETURN jsonb_build_object('eligible', false, 'reason', 'WA_DISABLED');
 END IF;

 SELECT trim(p."phone") INTO v_parent_phone
 FROM public.student_parents p
 WHERE p."studentId" = p_student_id
 AND p."phone" IS NOT NULL
 AND trim(p."phone") <> ''
 ORDER BY
 CASE upper(trim(p."relation"))
 WHEN 'AYAH' THEN 1
 WHEN 'IBU' THEN 2
 WHEN 'WALI' THEN 3
 ELSE 4
 END ASC,
 p."updatedAt" DESC
 LIMIT 1;

 v_final_phone := COALESCE(
 NULLIF(v_parent_phone, ''),
 NULLIF(trim(COALESCE(v_student."studentPhone", '')), ''),
 NULLIF(trim(COALESCE(v_student."studentTelepon", '')), '')
 );

 IF v_final_phone IS NULL THEN
 RETURN jsonb_build_object('eligible', false, 'reason', 'NO_PHONE');
 END IF;

 RETURN jsonb_build_object(
 'eligible', true,
 'schoolId', v_student."schoolId",
 'phone', v_final_phone,
 'studentName', v_student."studentName",
 'className', v_student."className",
 'schoolName', v_student."schoolName"
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.check_teacher_attendance_allowed(
 p_school_id UUID,
 p_check_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_tz TEXT := public.get_school_timezone(p_school_id);
 v_target_date DATE := COALESCE(p_check_date, (NOW() AT TIME ZONE v_tz)::DATE);
 v_day_of_week INT := EXTRACT(DOW FROM v_target_date);
 v_work_days_mode TEXT := 'SIX_DAYS';
 v_holiday_name TEXT;
 v_event_reason TEXT;
BEGIN
 SELECT trim("reason") INTO v_event_reason
 FROM public.school_special_events
 WHERE "schoolId" = p_school_id
 AND "eventDate" = v_target_date
 AND "isActive" = true
 AND COALESCE("targetType", 'ALL') IN ('GURU', 'ALL')
 ORDER BY "createdAt" DESC
 LIMIT 1;

 IF v_event_reason IS NOT NULL AND v_event_reason <> '' THEN
 RETURN jsonb_build_object(
 'allowed', true,
 'is_holiday', true,
 'is_special_event', true,
 'reason', v_event_reason
 );
 END IF;

 SELECT COALESCE("workDaysMode", 'SIX_DAYS')
 INTO v_work_days_mode
 FROM public.schools
 WHERE "id" = p_school_id
 LIMIT 1;

 IF v_day_of_week = 0 THEN
 RETURN jsonb_build_object(
 'allowed', false,
 'is_holiday', true,
 'is_special_event', false,
 'reason', 'Hari Minggu (Libur Akhir Pekan)'
 );
 END IF;

 IF v_day_of_week = 6 AND v_work_days_mode = 'FIVE_DAYS' THEN
 RETURN jsonb_build_object(
 'allowed', false,
 'is_holiday', true,
 'is_special_event', false,
 'reason', 'Hari Sabtu (Libur 5 Hari Kerja)'
 );
 END IF;

 SELECT "name" INTO v_holiday_name
 FROM public.national_holidays
 WHERE "date" = v_target_date
 AND ("schoolId" = p_school_id OR "schoolId" IS NULL)
 ORDER BY "schoolId" NULLS LAST
 LIMIT 1;

 IF v_holiday_name IS NOT NULL THEN
 RETURN jsonb_build_object(
 'allowed', false,
 'is_holiday', true,
 'is_special_event', false,
 'reason', v_holiday_name
 );
 END IF;

 RETURN jsonb_build_object(
 'allowed', true,
 'is_holiday', false,
 'is_special_event', false,
 'reason', 'Hari Kerja Normal'
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_teacher_desktop_attendance(
 p_teacher_id UUID,
 p_allow BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 v_target_school UUID;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 SELECT "schoolId" INTO v_target_school
 FROM public.teachers
 WHERE "id" = p_teacher_id;

 IF v_target_school IS NULL THEN
 RAISE EXCEPTION 'Data guru tidak ditemukan.';
 END IF;

 IF NOT v_is_super THEN
 IF v_target_school IS DISTINCT FROM v_user_school
 OR NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR']::text[])
 THEN
 RAISE EXCEPTION 'Anda tidak memiliki hak akses untuk mengubah izin presensi komputer.';
 END IF;
 END IF;

 UPDATE public.teachers
 SET "allowDesktopAttendance" = COALESCE(p_allow, false),
 "updatedAt" = now()
 WHERE "id" = p_teacher_id;

 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_school_desktop_attendance_global(
 p_school_id UUID,
 p_allow BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi pengguna tidak valid atau akun tidak aktif.';
 END IF;

 IF NOT EXISTS (SELECT 1 FROM public.schools WHERE "id" = p_school_id) THEN
 RAISE EXCEPTION 'Data sekolah tidak ditemukan.';
 END IF;

 IF NOT v_is_super THEN
 IF v_user_school IS DISTINCT FROM p_school_id
 OR NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[])
 THEN
 RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang berhak mengubah kebijakan presensi desktop global.';
 END IF;
 END IF;

 PERFORM set_config('erp.bypass_school_guard', 'on', true);

 UPDATE public.schools
 SET "allowDesktopAttendanceGlobal" = COALESCE(p_allow, false),
 "updatedAt" = now()
 WHERE "id" = p_school_id;

 PERFORM set_config('erp.bypass_school_guard', 'off', true);

 UPDATE public.teachers
 SET "allowDesktopAttendance" = COALESCE(p_allow, false),
 "updatedAt" = now()
 WHERE "schoolId" = p_school_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_teacher_gps_attendance(
 p_mode TEXT,
 p_lat DOUBLE PRECISION,
 p_lng DOUBLE PRECISION,
 p_accuracy DOUBLE PRECISION,
 p_selfie_path TEXT DEFAULT NULL,
 p_early_reason TEXT DEFAULT NULL,
 p_is_suspected_mock BOOLEAN DEFAULT false,
 p_security_flags TEXT[] DEFAULT '{}'::text[],
 p_device_telemetry JSONB DEFAULT '{}'::jsonb,
 p_sim_teacher_id UUID DEFAULT NULL,
 p_sim_school_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_school_id UUID;
 v_teacher RECORD;
 v_school RECORD;
 v_timezone TEXT;
 v_now_utc TIMESTAMPTZ := now();
 v_now_local TIMESTAMP;
 v_today DATE;
 v_holiday_check JSONB;
 v_distance DOUBLE PRECISION;
 v_existing RECORD;
 v_start_parts TEXT[];
 v_end_parts TEXT[];
 v_deadline TIMESTAMP;
 v_scheduled_end TIMESTAMP;
 v_latest_ontime TIMESTAMP;
 v_status TEXT;
 v_diff_mins INTEGER;
 v_notes TEXT;
 v_clean_reason TEXT := trim(COALESCE(p_early_reason, ''));
 v_flags TEXT[] := COALESCE(p_security_flags, '{}'::text[]);
 v_is_desktop_request BOOLEAN := false;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid. Silakan masuk kembali.';
 END IF;

 IF p_mode NOT IN ('CHECK_IN', 'CHECK_OUT') THEN
 RAISE EXCEPTION 'Mode presensi tidak valid.';
 END IF;

 IF p_lat IS NULL OR p_lng IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
 RAISE EXCEPTION 'Koordinat GPS tidak valid.';
 END IF;

 IF p_accuracy IS NULL OR p_accuracy <= 1.0 THEN
 RAISE EXCEPTION 'Terdeteksi sinyal GPS tidak alami (akurasi <= 1m). Matikan aplikasi Fake GPS.';
 END IF;

 IF p_accuracy > 85.0 THEN
 RAISE EXCEPTION 'Akurasi GPS terlalu lemah (±% meter). Bergeser ke area terbuka agar sinyal satelit stabil.', round(p_accuracy);
 END IF;

 IF v_is_super AND p_sim_school_id IS NOT NULL AND p_sim_teacher_id IS NOT NULL THEN
 v_school_id := p_sim_school_id;
 SELECT * INTO v_teacher FROM public.teachers
 WHERE "id" = p_sim_teacher_id AND "schoolId" = v_school_id AND "isActive" = true;
 ELSE
 v_school_id := public.get_user_school_id();
 SELECT * INTO v_teacher FROM public.teachers
 WHERE "userId" = v_uid AND "schoolId" = v_school_id AND "isActive" = true
 LIMIT 1;
 END IF;

 IF v_teacher.id IS NULL THEN
 RAISE EXCEPTION 'Profil Guru/PTK Anda tidak ditemukan atau tidak aktif.';
 END IF;

 v_is_desktop_request := (v_flags @> ARRAY['DESKTOP_BROWSER']::text[])
 OR COALESCE(p_device_telemetry->>'deviceType', '') = 'DESKTOP';

 IF v_is_desktop_request AND NOT v_is_super AND NOT COALESCE(v_teacher."allowDesktopAttendance", false) THEN
 RAISE EXCEPTION 'Akun Anda tidak diizinkan melakukan presensi melalui komputer/laptop. Silakan gunakan HP atau APK Android.';
 END IF;

 SELECT * INTO v_school FROM public.schools WHERE "id" = v_school_id;
 IF v_school.latitude IS NULL OR v_school.longitude IS NULL THEN
 RAISE EXCEPTION 'Titik koordinat sekolah belum diatur oleh Admin.';
 END IF;

 v_timezone := public.get_school_timezone(v_school_id);
 v_now_local := v_now_utc AT TIME ZONE v_timezone;
 v_today := v_now_local::date;

 v_holiday_check := public.check_teacher_attendance_allowed(v_school_id, v_today);
 IF NOT COALESCE((v_holiday_check->>'allowed')::BOOLEAN, true) THEN
 RAISE EXCEPTION 'Presensi guru terkunci: %', COALESCE(v_holiday_check->>'reason', 'Hari Libur');
 END IF;

 v_distance := public.calculate_haversine_meters(
 p_lat, p_lng, v_school.latitude, v_school.longitude
 );

 IF v_distance > COALESCE(v_school."attendanceRadiusMeters", 200) THEN
 RAISE EXCEPTION 'Posisi Anda berada di luar radius sekolah (% meter dari batas % meter).',
 round(v_distance), COALESCE(v_school."attendanceRadiusMeters", 200);
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended(v_teacher.id::text || '|' || v_today::text, 0));

 SELECT * INTO v_existing
 FROM public.attendances
 WHERE "schoolId" = v_school_id
 AND "teacherId" = v_teacher.id
 AND "date" = v_today
 AND "type" = 'GURU'
 FOR UPDATE;

 IF p_mode = 'CHECK_IN' THEN
 IF v_existing.id IS NOT NULL THEN
 RAISE EXCEPTION 'Anda sudah memiliki catatan presensi hari ini (%).', v_existing.status;
 END IF;

 IF COALESCE(v_school."requireSelfieCheckIn", true) THEN
 IF p_selfie_path IS NULL OR trim(p_selfie_path) = '' THEN
 RAISE EXCEPTION 'Foto selfie wajib dilampirkan saat presensi datang.';
 END IF;
 IF NOT EXISTS (
 SELECT 1 FROM storage.objects
 WHERE bucket_id = 'attendance-selfies'
 AND name = p_selfie_path
 AND (v_is_super OR public.is_own_school_storage_folder(name))
 ) THEN
 RAISE EXCEPTION 'Bukti foto selfie tidak ditemukan di server penyimpanan sekolah Anda.';
 END IF;
 END IF;

 v_start_parts := string_to_array(COALESCE(v_school."workStartTime", '07:30'), ':');
 v_deadline := date_trunc('day', v_now_local)
 + make_interval(
 hours => COALESCE(v_start_parts[1]::int, 7),
 mins => COALESCE(v_start_parts[2]::int, 30) + COALESCE(v_school."lateToleranceMinutes", 0),
 secs => 59
 );

 v_status := CASE WHEN v_now_local > v_deadline THEN 'TERLAMBAT' ELSE 'HADIR' END;

 PERFORM set_config('erp.bypass_attendance_guard', 'on', true);

 INSERT INTO public.attendances (
 "schoolId", "teacherId", "type", "date", "status",
 "checkInTime", "checkInLat", "checkInLng", "checkInDistance",
 "checkInAccuracy", "isCheckInMock", "checkInSelfieUrl",
 "securityFlags", "deviceTelemetry"
 ) VALUES (
 v_school_id, v_teacher.id, 'GURU', v_today, v_status,
 v_now_utc, p_lat, p_lng, round(v_distance),
 round(p_accuracy::numeric, 1), p_is_suspected_mock, p_selfie_path,
 v_flags, p_device_telemetry
 );

 PERFORM set_config('erp.bypass_attendance_guard', 'off', true);

 RETURN jsonb_build_object(
 'success', true,
 'mode', 'CHECK_IN',
 'status', v_status,
 'distance', round(v_distance),
 'serverTime', to_char(v_now_local, 'HH24:MI:SS')
 );
 END IF;

 IF v_existing.id IS NULL OR v_existing."checkInTime" IS NULL THEN
 RAISE EXCEPTION 'Anda belum melakukan Check-In masuk hari ini.';
 END IF;

 IF v_existing."checkOutTime" IS NOT NULL THEN
 RAISE EXCEPTION 'Anda sudah melakukan Check-Out pulang hari ini.';
 END IF;

 IF COALESCE(v_school."requireSelfieCheckOut", true) THEN
 IF p_selfie_path IS NULL OR trim(p_selfie_path) = '' THEN
 RAISE EXCEPTION 'Foto selfie wajib dilampirkan saat presensi pulang.';
 END IF;
 IF NOT EXISTS (
 SELECT 1 FROM storage.objects
 WHERE bucket_id = 'attendance-selfies'
 AND name = p_selfie_path
 AND (v_is_super OR public.is_own_school_storage_folder(name))
 ) THEN
 RAISE EXCEPTION 'Bukti foto selfie pulang tidak ditemukan di server penyimpanan sekolah Anda.';
 END IF;
 END IF;

 v_end_parts := string_to_array(COALESCE(v_school."workEndTime", '14:30'), ':');
 v_scheduled_end := date_trunc('day', v_now_local)
 + make_interval(
 hours => COALESCE(v_end_parts[1]::int, 14),
 mins => COALESCE(v_end_parts[2]::int, 30)
 );
 v_latest_ontime := v_scheduled_end + interval '30 minutes 59 seconds';

 v_notes := v_existing.notes;

 IF v_now_local < v_scheduled_end THEN
 IF length(v_clean_reason) < 10 THEN
 RAISE EXCEPTION 'Alasan pulang lebih awal wajib diisi minimal 10 karakter.';
 END IF;
 v_diff_mins := GREATEST(1, ceil(extract(epoch FROM (v_scheduled_end - v_now_local)) / 60.0)::int);
 v_notes := concat_ws(' | ', v_notes,
 format('[Pulang Lebih Awal] Pukul %s (jadwal %s, kurang %s menit) — Alasan: %s',
 to_char(v_now_local, 'HH24:MI'),
 COALESCE(v_school."workEndTime", '14:30'),
 v_diff_mins,
 v_clean_reason
 )
 );
 ELSIF v_now_local > v_latest_ontime THEN
 v_diff_mins := GREATEST(1, floor(extract(epoch FROM (v_now_local - v_scheduled_end)) / 60.0)::int);
 v_notes := concat_ws(' | ', v_notes,
 format('Pulang melewati jadwal pukul %s (jadwal %s, lewat %s menit)',
 to_char(v_now_local, 'HH24:MI'),
 COALESCE(v_school."workEndTime", '14:30'),
 v_diff_mins
 )
 );
 END IF;

 PERFORM set_config('erp.bypass_attendance_guard', 'on', true);

 UPDATE public.attendances
 SET "checkOutTime" = v_now_utc,
 "checkOutLat" = p_lat,
 "checkOutLng" = p_lng,
 "checkOutDistance" = round(v_distance),
 "checkOutAccuracy" = round(p_accuracy::numeric, 1),
 "isCheckOutMock" = p_is_suspected_mock,
 "checkOutSelfieUrl"= COALESCE(p_selfie_path, "checkOutSelfieUrl"),
 "notes" = v_notes,
 "securityFlags" = ARRAY(SELECT DISTINCT unnest(COALESCE("securityFlags", '{}'::text[]) || v_flags)),
 "deviceTelemetry" = COALESCE("deviceTelemetry", '{}'::jsonb) || jsonb_build_object('checkOut', p_device_telemetry)
 WHERE "id" = v_existing.id;

 PERFORM set_config('erp.bypass_attendance_guard', 'off', true);

 RETURN jsonb_build_object(
 'success', true,
 'mode', 'CHECK_OUT',
 'distance', round(v_distance),
 'serverTime', to_char(v_now_local, 'HH24:MI:SS')
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.calculate_school_work_days(
 p_school_id UUID,
 p_start_date DATE,
 p_end_date DATE,
 p_exclude_holidays BOOLEAN DEFAULT true
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_mode TEXT := 'SIX_DAYS';
 v_cur DATE;
 v_dow INTEGER;
 v_is_holiday BOOLEAN;
 v_count INTEGER := 0;
BEGIN
 IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
 RETURN 0;
 END IF;

 SELECT COALESCE("workDaysMode", 'SIX_DAYS')
 INTO v_mode
 FROM public.schools
 WHERE "id" = p_school_id;

 v_mode := COALESCE(v_mode, 'SIX_DAYS');
 v_cur := p_start_date;

 WHILE v_cur <= p_end_date LOOP
 v_dow := EXTRACT(DOW FROM v_cur)::INTEGER;

 IF v_dow = 0 OR (v_mode = 'FIVE_DAYS' AND v_dow = 6) THEN
 v_cur := v_cur + 1;
 CONTINUE;
 END IF;

 IF COALESCE(p_exclude_holidays, true) THEN
 SELECT EXISTS (
 SELECT 1
 FROM public.national_holidays nh
 WHERE nh."date" = v_cur
 AND (nh."schoolId" IS NULL OR nh."schoolId" = p_school_id)
 ) INTO v_is_holiday;

 IF v_is_holiday THEN
 v_cur := v_cur + 1;
 CONTINUE;
 END IF;
 END IF;

 v_count := v_count + 1;
 v_cur := v_cur + 1;
 END LOOP;

 RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_teacher_leave_quota(
 p_school_id UUID,
 p_teacher_id UUID,
 p_year INTEGER DEFAULT NULL
)
RETURNS public.teacher_leave_quotas
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_tz TEXT := public.get_school_timezone(p_school_id);
 v_target_year INTEGER := COALESCE(p_year, EXTRACT(YEAR FROM (NOW() AT TIME ZONE v_tz))::INTEGER);
 v_quota public.teacher_leave_quotas;
 v_prev public.teacher_leave_quotas;
 v_default_quota INTEGER := 12;
 v_max_carry INTEGER := 6;
 v_carry_over INTEGER := 0;
BEGIN
 SELECT * INTO v_quota
 FROM public.teacher_leave_quotas
 WHERE "schoolId" = p_school_id
 AND "teacherId" = p_teacher_id
 AND "year" = v_target_year;

 IF FOUND THEN
 RETURN v_quota;
 END IF;

 SELECT
 COALESCE("defaultAnnualLeaveQuota", 12),
 LEAST(6, GREATEST(0, COALESCE("maxLeaveCarryOverDays", 6)))
 INTO v_default_quota, v_max_carry
 FROM public.schools
 WHERE "id" = p_school_id;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Sekolah tidak ditemukan saat menginisialisasi kuota cuti.';
 END IF;

 SELECT * INTO v_prev
 FROM public.teacher_leave_quotas
 WHERE "schoolId" = p_school_id
 AND "teacherId" = p_teacher_id
 AND "year" = (v_target_year - 1);

 IF FOUND THEN
 v_carry_over := LEAST(
 v_max_carry,
 GREATEST(0, v_prev."annualQuota" - v_prev."usedDays")
 );
 END IF;

 PERFORM set_config('erp.bypass_leave_guard', 'on', true);

 INSERT INTO public.teacher_leave_quotas (
 "schoolId", "teacherId", "year", "annualQuota", "carryOverDays", "usedDays", "pendingDays"
 )
 VALUES (
 p_school_id, p_teacher_id, v_target_year, v_default_quota, v_carry_over, 0, 0
 )
 ON CONFLICT ("schoolId", "teacherId", "year") DO UPDATE
 SET "updatedAt" = now()
 RETURNING * INTO v_quota;

 PERFORM set_config('erp.bypass_leave_guard', 'off', true);

 RETURN v_quota;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_teacher_leave_request(
 p_school_id UUID,
 p_teacher_id UUID,
 p_leave_type TEXT,
 p_start_date DATE,
 p_end_date DATE,
 p_reason TEXT,
 p_address_during_leave TEXT DEFAULT NULL,
 p_emergency_phone TEXT DEFAULT NULL,
 p_substitute_teacher_id UUID DEFAULT NULL,
 p_handover_notes TEXT DEFAULT NULL,
 p_attachment_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_teacher public.teachers;
 v_quota public.teacher_leave_quotas;
 v_clean_type TEXT := upper(trim(COALESCE(p_leave_type, '')));
 v_clean_reason TEXT := trim(COALESCE(p_reason, ''));
 v_total_work_days INTEGER;
 v_total_calendar_days INTEGER;
 v_deducts_quota BOOLEAN;
 v_yr INTEGER;
 v_yr_start DATE;
 v_yr_end DATE;
 v_yr_days INTEGER;
 v_remaining INTEGER;
 v_overlap_count INTEGER;
 v_req_number TEXT;
 v_req public.teacher_leave_requests;
 v_tz TEXT;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF v_clean_type = 'CUTI_SAKIT' THEN
 RAISE EXCEPTION 'Pengajuan sakit harian dilakukan melalui menu Presensi Guru pada tab Izin/Dinas/Sakit agar tidak redundan.';
 END IF;

 IF v_clean_type NOT IN (
 'CUTI_TAHUNAN',
 'CUTI_BESAR',
 'CUTI_MELAHIRKAN',
 'CUTI_ALASAN_PENTING',
 'CUTI_BERSAMA',
 'CUTI_DI_LUAR_TANGGUNGAN_NEGARA',
 'CUTI_IBADAH'
 ) THEN
 RAISE EXCEPTION 'Jenis cuti resmi tidak valid: %', p_leave_type;
 END IF;

 IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
 RAISE EXCEPTION 'Tanggal selesai cuti tidak boleh lebih awal dari tanggal mulai.';
 END IF;

 IF length(v_clean_reason) < 5 THEN
 RAISE EXCEPTION 'Alasan pengajuan cuti wajib diisi minimal 5 karakter.';
 END IF;

 IF p_substitute_teacher_id IS NOT NULL AND p_substitute_teacher_id = p_teacher_id THEN
 RAISE EXCEPTION 'Guru/pegawai pengganti tidak boleh sama dengan pemohon cuti.';
 END IF;

 SELECT * INTO v_teacher
 FROM public.teachers
 WHERE "id" = p_teacher_id
 AND "schoolId" = p_school_id;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Data PTK tidak ditemukan pada sekolah ini.';
 END IF;

 IF NOT v_is_super THEN
 IF p_school_id IS DISTINCT FROM public.get_user_school_id() THEN
 RAISE EXCEPTION 'Akses ditolak: Sekolah tidak sesuai.';
 END IF;
 IF v_teacher."userId" IS DISTINCT FROM v_uid
 AND NOT (public.get_user_all_roles() && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[])
 THEN
 RAISE EXCEPTION 'Anda hanya berwenang mengajukan cuti untuk akun Anda sendiri.';
 END IF;
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('leave|' || p_teacher_id::text, 0));

 SELECT COUNT(*) INTO v_overlap_count
 FROM public.teacher_leave_requests
 WHERE "schoolId" = p_school_id
 AND "teacherId" = p_teacher_id
 AND "status" IN ('PENDING', 'VERIFIED_TU', 'APPROVED')
 AND daterange("startDate", "endDate", '[]') && daterange(p_start_date, p_end_date, '[]');

 IF v_overlap_count > 0 THEN
 RAISE EXCEPTION 'Terdapat pengajuan cuti lain yang masih aktif atau sudah disetujui pada rentang tanggal tersebut.';
 END IF;

 v_total_calendar_days := (p_end_date - p_start_date) + 1;
 v_total_work_days := public.calculate_school_work_days(p_school_id, p_start_date, p_end_date, true);

 IF v_total_work_days < 1 THEN
 RAISE EXCEPTION 'Rentang tanggal yang dipilih tidak memiliki hari kerja efektif (seluruhnya hari libur).';
 END IF;

 v_deducts_quota := (v_clean_type = 'CUTI_TAHUNAN');

 IF v_deducts_quota THEN
 FOR v_yr IN EXTRACT(YEAR FROM p_start_date)::INTEGER .. EXTRACT(YEAR FROM p_end_date)::INTEGER LOOP
 v_yr_start := GREATEST(p_start_date, make_date(v_yr, 1, 1));
 v_yr_end := LEAST(p_end_date, make_date(v_yr, 12, 31));
 v_yr_days := public.calculate_school_work_days(p_school_id, v_yr_start, v_yr_end, true);

 IF v_yr_days > 0 THEN
 v_quota := public.ensure_teacher_leave_quota(p_school_id, p_teacher_id, v_yr);
 v_remaining := (v_quota."annualQuota" + v_quota."carryOverDays") - v_quota."usedDays" - v_quota."pendingDays";

 IF v_remaining < v_yr_days THEN
 RAISE EXCEPTION 'Sisa kuota cuti tahunan tahun % tidak mencukupi (tersedia % hari kerja, diajukan % hari kerja).',
 v_yr, v_remaining, v_yr_days;
 END IF;
 END IF;
 END LOOP;
 END IF;

 v_tz := public.get_school_timezone(p_school_id);

 PERFORM set_config('erp.bypass_leave_guard', 'on', true);

 v_req_number := 'CUTI/' || to_char(NOW() AT TIME ZONE v_tz, 'YYYYMM') || '/' || upper(substr(gen_random_uuid()::text, 1, 6));

 INSERT INTO public.teacher_leave_requests (
 "schoolId", "teacherId", "requestNumber", "leaveType",
 "startDate", "endDate", "totalWorkDays", "totalCalendarDays",
 "deductsAnnualQuota", "reason", "addressDuringLeave", "emergencyPhone",
 "substituteTeacherId", "handoverNotes", "attachmentUrl",
 "status", "createdBy"
 )
 VALUES (
 p_school_id, p_teacher_id, v_req_number, v_clean_type,
 p_start_date, p_end_date, v_total_work_days, v_total_calendar_days,
 v_deducts_quota, v_clean_reason,
 NULLIF(trim(COALESCE(p_address_during_leave, '')), ''),
 NULLIF(trim(COALESCE(p_emergency_phone, '')), ''),
 p_substitute_teacher_id,
 NULLIF(trim(COALESCE(p_handover_notes, '')), ''),
 NULLIF(trim(COALESCE(p_attachment_url, '')), ''),
 'PENDING', v_uid
 )
 RETURNING * INTO v_req;

 IF v_deducts_quota THEN
 FOR v_yr IN EXTRACT(YEAR FROM p_start_date)::INTEGER .. EXTRACT(YEAR FROM p_end_date)::INTEGER LOOP
 v_yr_start := GREATEST(p_start_date, make_date(v_yr, 1, 1));
 v_yr_end := LEAST(p_end_date, make_date(v_yr, 12, 31));
 v_yr_days := public.calculate_school_work_days(p_school_id, v_yr_start, v_yr_end, true);

 IF v_yr_days > 0 THEN
 UPDATE public.teacher_leave_quotas
 SET "pendingDays" = "pendingDays" + v_yr_days,
 "updatedAt" = now()
 WHERE "schoolId" = p_school_id
 AND "teacherId" = p_teacher_id
 AND "year" = v_yr;
 END IF;
 END LOOP;
 END IF;

 PERFORM set_config('erp.bypass_leave_guard', 'off', true);

 INSERT INTO public.audit_logs (
 "userId", "schoolId", "action", "module", "entityType", "entityId", "newValues"
 )
 VALUES (
 v_uid, p_school_id, 'SUBMIT_LEAVE_REQUEST', 'KEPEGAWAIAN', 'TEACHER_LEAVE_REQUEST', v_req."id"::text,
 jsonb_build_object(
 'requestNumber', v_req_number,
 'teacherId', p_teacher_id,
 'leaveType', v_clean_type,
 'startDate', p_start_date,
 'endDate', p_end_date,
 'totalWorkDays', v_total_work_days
 )
 );

 RETURN jsonb_build_object(
 'success', true,
 'id', v_req."id",
 'requestNumber', v_req."requestNumber",
 'totalWorkDays', v_total_work_days,
 'totalCalendarDays', v_total_calendar_days,
 'status', v_req."status"
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_teacher_leave_request(
 p_leave_type TEXT,
 p_start_date DATE,
 p_end_date DATE,
 p_reason TEXT,
 p_address_during_leave TEXT DEFAULT NULL,
 p_emergency_phone TEXT DEFAULT NULL,
 p_substitute_teacher_id UUID DEFAULT NULL,
 p_handover_notes TEXT DEFAULT NULL,
 p_attachment_url TEXT DEFAULT NULL,
 p_sim_teacher_id UUID DEFAULT NULL,
 p_sim_school_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_school_id UUID;
 v_teacher_id UUID;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF v_is_super AND p_sim_school_id IS NOT NULL AND p_sim_teacher_id IS NOT NULL THEN
 v_school_id := p_sim_school_id;
 v_teacher_id := p_sim_teacher_id;
 ELSE
 v_school_id := public.get_user_school_id();
 SELECT t."id" INTO v_teacher_id
 FROM public.teachers t
 WHERE t."userId" = v_uid
 AND t."schoolId" = v_school_id
 AND t."isActive" = true
 LIMIT 1;
 END IF;

 IF v_teacher_id IS NULL THEN
 RAISE EXCEPTION 'Profil Guru/PTK untuk akun Anda tidak ditemukan atau tidak aktif.';
 END IF;

 RETURN public.submit_teacher_leave_request(
 v_school_id,
 v_teacher_id,
 p_leave_type,
 p_start_date,
 p_end_date,
 p_reason,
 p_address_during_leave,
 p_emergency_phone,
 p_substitute_teacher_id,
 p_handover_notes,
 p_attachment_url
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.review_teacher_leave_request(
 p_request_id UUID,
 p_action TEXT,
 p_review_notes TEXT DEFAULT NULL,
 p_decision_letter_number TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_roles TEXT[] := public.get_user_all_roles();
 v_req public.teacher_leave_requests;
 v_teacher public.teachers;
 v_quota public.teacher_leave_quotas;
 v_action TEXT := upper(trim(COALESCE(p_action, '')));
 v_clean_notes TEXT := NULLIF(trim(COALESCE(p_review_notes, '')), '');
 v_clean_sk TEXT := NULLIF(trim(COALESCE(p_decision_letter_number, '')), '');
 v_yr INTEGER;
 v_yr_start DATE;
 v_yr_end DATE;
 v_yr_days INTEGER;
 v_cur DATE;
 v_dow INTEGER;
 v_mode TEXT := 'SIX_DAYS';
 v_is_holiday BOOLEAN;
 v_synced_days INTEGER := 0;
 v_att_note TEXT;
 v_new_pending INTEGER;
 v_new_used INTEGER;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF v_action = 'VERIFY_TU' THEN v_action := 'VERIFIED_TU'; END IF;
 IF v_action = 'APPROVE' THEN v_action := 'APPROVED'; END IF;
 IF v_action = 'REJECT' THEN v_action := 'REJECTED'; END IF;
 IF v_action = 'CANCEL' THEN v_action := 'CANCELLED'; END IF;

 SELECT * INTO v_req
 FROM public.teacher_leave_requests
 WHERE "id" = p_request_id
 FOR UPDATE;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Data pengajuan cuti tidak ditemukan.';
 END IF;

 IF NOT v_is_super AND v_req."schoolId" IS DISTINCT FROM public.get_user_school_id() THEN
 RAISE EXCEPTION 'Akses ditolak: Pengajuan cuti berasal dari sekolah lain.';
 END IF;

 SELECT * INTO v_teacher
 FROM public.teachers
 WHERE "id" = v_req."teacherId";

 PERFORM set_config('erp.bypass_leave_guard', 'on', true);

 IF v_action = 'CANCELLED' THEN
 IF v_req."status" NOT IN ('PENDING', 'VERIFIED_TU') THEN
 RAISE EXCEPTION 'Hanya pengajuan berstatus PENDING atau VERIFIED_TU yang dapat dibatalkan.';
 END IF;

 IF NOT v_is_super
 AND v_req."createdBy" IS DISTINCT FROM v_uid
 AND v_teacher."userId" IS DISTINCT FROM v_uid
 AND NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[])
 THEN
 RAISE EXCEPTION 'Anda tidak memiliki hak untuk membatalkan pengajuan cuti ini.';
 END IF;

 UPDATE public.teacher_leave_requests
 SET "status" = 'CANCELLED',
 "reviewNotes" = COALESCE(v_clean_notes, "reviewNotes"),
 "updatedAt" = now()
 WHERE "id" = p_request_id;

 IF v_req."deductsAnnualQuota" THEN
 FOR v_yr IN EXTRACT(YEAR FROM v_req."startDate")::INTEGER .. EXTRACT(YEAR FROM v_req."endDate")::INTEGER LOOP
 v_yr_start := GREATEST(v_req."startDate", make_date(v_yr, 1, 1));
 v_yr_end := LEAST(v_req."endDate", make_date(v_yr, 12, 31));
 v_yr_days := public.calculate_school_work_days(v_req."schoolId", v_yr_start, v_yr_end, true);

 IF v_yr_days > 0 THEN
 UPDATE public.teacher_leave_quotas
 SET "pendingDays" = GREATEST(0, "pendingDays" - v_yr_days),
 "updatedAt" = now()
 WHERE "schoolId" = v_req."schoolId"
 AND "teacherId" = v_req."teacherId"
 AND "year" = v_yr;
 END IF;
 END LOOP;
 END IF;

 ELSIF v_action = 'VERIFIED_TU' THEN
 IF NOT v_is_super
 AND NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[])
 THEN
 RAISE EXCEPTION 'Hanya Tata Usaha, Operator, Kepala Sekolah, atau Admin yang berwenang memverifikasi berkas cuti.';
 END IF;

 IF v_req."status" <> 'PENDING' THEN
 RAISE EXCEPTION 'Pengajuan cuti tidak berada pada status PENDING.';
 END IF;

 UPDATE public.teacher_leave_requests
 SET "status" = 'VERIFIED_TU',
 "verifiedBy" = v_uid,
 "verifiedAt" = now(),
 "reviewNotes" = COALESCE(v_clean_notes, "reviewNotes"),
 "updatedAt" = now()
 WHERE "id" = p_request_id;

 ELSIF v_action = 'REJECTED' THEN
 IF NOT v_is_super
 AND NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[])
 THEN
 RAISE EXCEPTION 'Anda tidak memiliki wewenang menolak pengajuan cuti.';
 END IF;

 IF v_req."status" NOT IN ('PENDING', 'VERIFIED_TU') THEN
 RAISE EXCEPTION 'Pengajuan cuti sudah diproses sebelumnya.';
 END IF;

 UPDATE public.teacher_leave_requests
 SET "status" = 'REJECTED',
 "reviewedBy" = v_uid,
 "reviewedAt" = now(),
 "reviewNotes" = COALESCE(v_clean_notes, "reviewNotes"),
 "updatedAt" = now()
 WHERE "id" = p_request_id;

 IF v_req."deductsAnnualQuota" THEN
 FOR v_yr IN EXTRACT(YEAR FROM v_req."startDate")::INTEGER .. EXTRACT(YEAR FROM v_req."endDate")::INTEGER LOOP
 v_yr_start := GREATEST(v_req."startDate", make_date(v_yr, 1, 1));
 v_yr_end := LEAST(v_req."endDate", make_date(v_yr, 12, 31));
 v_yr_days := public.calculate_school_work_days(v_req."schoolId", v_yr_start, v_yr_end, true);

 IF v_yr_days > 0 THEN
 UPDATE public.teacher_leave_quotas
 SET "pendingDays" = GREATEST(0, "pendingDays" - v_yr_days),
 "updatedAt" = now()
 WHERE "schoolId" = v_req."schoolId"
 AND "teacherId" = v_req."teacherId"
 AND "year" = v_yr;
 END IF;
 END LOOP;
 END IF;

 ELSIF v_action = 'APPROVED' THEN
 IF NOT v_is_super
 AND NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[])
 THEN
 RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang berwenang menyetujui cuti resmi.';
 END IF;

 IF v_req."status" NOT IN ('PENDING', 'VERIFIED_TU') THEN
 RAISE EXCEPTION 'Pengajuan cuti sudah diproses sebelumnya.';
 END IF;

 IF v_req."deductsAnnualQuota" THEN
 FOR v_yr IN EXTRACT(YEAR FROM v_req."startDate")::INTEGER .. EXTRACT(YEAR FROM v_req."endDate")::INTEGER LOOP
 v_yr_start := GREATEST(v_req."startDate", make_date(v_yr, 1, 1));
 v_yr_end := LEAST(v_req."endDate", make_date(v_yr, 12, 31));
 v_yr_days := public.calculate_school_work_days(v_req."schoolId", v_yr_start, v_yr_end, true);

 IF v_yr_days > 0 THEN
 v_quota := public.ensure_teacher_leave_quota(v_req."schoolId", v_req."teacherId", v_yr);

 SELECT * INTO v_quota
 FROM public.teacher_leave_quotas
 WHERE "id" = v_quota."id"
 FOR UPDATE;

 v_new_pending := GREATEST(0, v_quota."pendingDays" - v_yr_days);
 v_new_used := v_quota."usedDays" + v_yr_days;

 IF (v_new_used + v_new_pending) > (v_quota."annualQuota" + v_quota."carryOverDays") THEN
 RAISE EXCEPTION 'Saldo kuota cuti tahunan tahun % tidak mencukupi untuk menyetujui pengajuan ini (% hari kerja).',
 v_yr, v_yr_days;
 END IF;

 PERFORM set_config('erp.bypass_leave_guard', 'on', true);

 UPDATE public.teacher_leave_quotas
 SET "pendingDays" = v_new_pending,
 "usedDays" = v_new_used,
 "updatedAt" = now()
 WHERE "id" = v_quota."id";
 END IF;
 END LOOP;
 END IF;

 UPDATE public.teacher_leave_requests
 SET "status" = 'APPROVED',
 "reviewedBy" = v_uid,
 "reviewedAt" = now(),
 "reviewNotes" = COALESCE(v_clean_notes, "reviewNotes"),
 "decisionLetterNumber" = COALESCE(v_clean_sk, "decisionLetterNumber"),
 "updatedAt" = now()
 WHERE "id" = p_request_id;

 SELECT COALESCE("workDaysMode", 'SIX_DAYS')
 INTO v_mode
 FROM public.schools
 WHERE "id" = v_req."schoolId";

 v_att_note := 'Cuti Resmi (' || replace(v_req."leaveType", '_', ' ') || ')'
 || COALESCE(' | No. Pengajuan: ' || v_req."requestNumber", '')
 || COALESCE(' | No. SK: ' || COALESCE(v_clean_sk, v_req."decisionLetterNumber"), '');

 PERFORM set_config('erp.bypass_attendance_guard', 'on', true);

 v_cur := v_req."startDate";
 WHILE v_cur <= v_req."endDate" LOOP
 v_dow := EXTRACT(DOW FROM v_cur)::INTEGER;

 IF v_dow <> 0 AND NOT (v_mode = 'FIVE_DAYS' AND v_dow = 6) THEN
 SELECT EXISTS (
 SELECT 1
 FROM public.national_holidays nh
 WHERE nh."date" = v_cur
 AND (nh."schoolId" IS NULL OR nh."schoolId" = v_req."schoolId")
 ) INTO v_is_holiday;

 IF NOT v_is_holiday THEN
 INSERT INTO public.attendances (
 "schoolId", "teacherId", "leaveRequestId",
 "type", "date", "endDate", "status", "leaveType",
 "notes", "attachmentUrl",
 "approvalStatus", "approvedBy", "approvedAt", "recordedBy"
 )
 VALUES (
 v_req."schoolId", v_req."teacherId", v_req."id",
 'GURU', v_cur, v_req."endDate", 'CUTI', v_req."leaveType",
 v_att_note, v_req."attachmentUrl",
 'APPROVED', v_uid, now(), v_uid
 )
 ON CONFLICT ("schoolId", "teacherId", "date", "type")
 WHERE "teacherId" IS NOT NULL
 DO UPDATE SET
 "leaveRequestId" = EXCLUDED."leaveRequestId",
 "endDate" = EXCLUDED."endDate",
 "status" = 'CUTI',
 "leaveType" = EXCLUDED."leaveType",
 "notes" = EXCLUDED."notes",
 "attachmentUrl" = COALESCE(EXCLUDED."attachmentUrl", public.attendances."attachmentUrl"),
 "approvalStatus" = 'APPROVED',
 "approvedBy" = v_uid,
 "approvedAt" = now(),
 "updatedAt" = now()
 WHERE upper(trim(public.attendances."status")) NOT IN ('HADIR', 'TERLAMBAT');

 IF FOUND THEN
 v_synced_days := v_synced_days + 1;
 END IF;
 END IF;
 END IF;

 v_cur := v_cur + 1;
 END LOOP;

 PERFORM set_config('erp.bypass_attendance_guard', 'off', true);

 ELSE
 RAISE EXCEPTION 'Aksi persetujuan cuti tidak valid: %', p_action;
 END IF;

 PERFORM set_config('erp.bypass_leave_guard', 'off', true);

 INSERT INTO public.audit_logs (
 "userId", "schoolId", "action", "module", "entityType", "entityId", "newValues"
 )
 VALUES (
 v_uid, v_req."schoolId", 'REVIEW_LEAVE_' || v_action, 'KEPEGAWAIAN', 'TEACHER_LEAVE_REQUEST', p_request_id::text,
 jsonb_build_object(
 'action', v_action,
 'syncedAttendanceDays', v_synced_days,
 'reviewNotes', v_clean_notes,
 'decisionLetterNumber', v_clean_sk
 )
 );

 RETURN jsonb_build_object(
 'success', true,
 'id', p_request_id,
 'status', v_action,
 'syncedAttendanceDays', v_synced_days
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_active_academic_year(
 p_school_id UUID,
 p_academic_year_id UUID
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_user_school_id UUID;
 v_user_is_active BOOLEAN;
 v_all_roles TEXT[];
 v_target_semester_id UUID;
 v_tz TEXT;
 v_local_today DATE;
BEGIN
 IF auth.uid() IS NULL THEN
 RAISE EXCEPTION 'Anda harus login terlebih dahulu.';
 END IF;

 SELECT "schoolId", "isActive"
 INTO v_user_school_id, v_user_is_active
 FROM public.users
 WHERE "id" = auth.uid();

 IF NOT FOUND OR v_user_is_active IS DISTINCT FROM true THEN
 RAISE EXCEPTION 'Akun pengguna tidak ditemukan atau tidak aktif.';
 END IF;

 v_all_roles := public.get_user_all_roles();

 IF NOT (v_all_roles && ARRAY['ADMIN', 'SUPER_ADMIN']::text[]) THEN
 RAISE EXCEPTION 'Anda tidak memiliki izin mengubah tahun ajaran.';
 END IF;

 IF NOT public.is_super_admin() AND v_user_school_id IS DISTINCT FROM p_school_id THEN
 RAISE EXCEPTION 'Anda tidak memiliki akses ke sekolah ini.';
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended(p_school_id::text, 0));

 IF NOT EXISTS (
 SELECT 1 FROM public.academic_years
 WHERE "id" = p_academic_year_id AND "schoolId" = p_school_id
 ) THEN
 RAISE EXCEPTION 'Tahun ajaran tidak ditemukan pada sekolah ini.';
 END IF;

 v_tz := public.get_school_timezone(p_school_id);
 v_local_today := (NOW() AT TIME ZONE v_tz)::DATE;

 UPDATE public.academic_years
 SET "isActive" = false
 WHERE "schoolId" = p_school_id AND "isActive" = true AND "id" <> p_academic_year_id;

 UPDATE public.academic_years
 SET "isActive" = true
 WHERE "id" = p_academic_year_id AND "schoolId" = p_school_id;

 UPDATE public.semesters
 SET "isActive" = false
 WHERE "schoolId" = p_school_id
 AND "academicYearId" <> p_academic_year_id
 AND "isActive" = true;

 IF NOT EXISTS (
 SELECT 1 FROM public.semesters
 WHERE "schoolId" = p_school_id
 AND "academicYearId" = p_academic_year_id
 AND "isActive" = true
 ) THEN
 SELECT s."id" INTO v_target_semester_id
 FROM public.semesters s
 WHERE s."schoolId" = p_school_id
 AND s."academicYearId" = p_academic_year_id
 ORDER BY
 CASE WHEN v_local_today BETWEEN s."startDate" AND s."endDate" THEN 0 ELSE 1 END,
 CASE WHEN s."type" = 'GANJIL' THEN 0 ELSE 1 END,
 s."startDate" ASC
 LIMIT 1;

 IF v_target_semester_id IS NOT NULL THEN
 UPDATE public.semesters
 SET "isActive" = true
 WHERE "id" = v_target_semester_id;
 END IF;
 END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_active_semester(
 p_school_id UUID,
 p_semester_id UUID
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_user_school_id UUID;
 v_user_is_active BOOLEAN;
 v_all_roles TEXT[];
 v_academic_year_id UUID;
BEGIN
 IF auth.uid() IS NULL THEN
 RAISE EXCEPTION 'Anda harus login terlebih dahulu.';
 END IF;

 SELECT "schoolId", "isActive"
 INTO v_user_school_id, v_user_is_active
 FROM public.users
 WHERE "id" = auth.uid();

 IF NOT FOUND OR v_user_is_active IS DISTINCT FROM true THEN
 RAISE EXCEPTION 'Akun pengguna tidak ditemukan atau tidak aktif.';
 END IF;

 v_all_roles := public.get_user_all_roles();

 IF NOT (v_all_roles && ARRAY['ADMIN', 'SUPER_ADMIN']::text[]) THEN
 RAISE EXCEPTION 'Anda tidak memiliki izin mengubah semester aktif.';
 END IF;

 IF NOT public.is_super_admin() AND v_user_school_id IS DISTINCT FROM p_school_id THEN
 RAISE EXCEPTION 'Anda tidak memiliki akses ke sekolah ini.';
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended(p_school_id::text, 0));

 SELECT "academicYearId" INTO v_academic_year_id
 FROM public.semesters
 WHERE "id" = p_semester_id AND "schoolId" = p_school_id;

 IF v_academic_year_id IS NULL THEN
 RAISE EXCEPTION 'Semester tidak ditemukan pada sekolah ini.';
 END IF;

 UPDATE public.academic_years
 SET "isActive" = false
 WHERE "schoolId" = p_school_id AND "isActive" = true AND "id" <> v_academic_year_id;

 UPDATE public.academic_years
 SET "isActive" = true
 WHERE "id" = v_academic_year_id AND "schoolId" = p_school_id;

 UPDATE public.semesters
 SET "isActive" = false
 WHERE "schoolId" = p_school_id AND "isActive" = true AND "id" <> p_semester_id;

 UPDATE public.semesters
 SET "isActive" = true
 WHERE "id" = p_semester_id AND "schoolId" = p_school_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_school_for_current_user(p_school JSONB)
RETURNS SETOF public.schools
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_user public.users%ROWTYPE;
 v_school public.schools%ROWTYPE;
 v_school_id UUID := gen_random_uuid();
BEGIN
 SELECT * INTO v_user FROM public.users WHERE "id" = auth.uid() FOR UPDATE;
 IF NOT FOUND THEN
 RAISE EXCEPTION 'Profil pengguna tidak ditemukan.';
 END IF;
 IF NOT (public.get_user_all_roles() && ARRAY['SUPER_ADMIN', 'ADMIN']::text[]) THEN
 RAISE EXCEPTION 'Hanya Admin atau Super Admin yang dapat mendaftarkan sekolah.';
 END IF;
 IF v_user."role" <> 'SUPER_ADMIN' AND v_user."schoolId" IS NOT NULL THEN
 RAISE EXCEPTION 'Akun ini sudah terhubung dengan sekolah.';
 END IF;

 INSERT INTO public.schools (
 "id", "name", "npsn", "level", "type", "address", "city", "province",
 "phone", "email", "latitude", "longitude", "attendanceRadiusMeters"
 ) VALUES (
 v_school_id,
 p_school->>'name',
 p_school->>'npsn',
 COALESCE(NULLIF(p_school->>'level', ''), 'BELUM_DIATUR'),
 COALESCE(NULLIF(p_school->>'type', ''), 'BELUM_DIATUR'),
 COALESCE(NULLIF(p_school->>'address', ''), '-'),
 COALESCE(NULLIF(p_school->>'city', ''), '-'),
 COALESCE(NULLIF(p_school->>'province', ''), '-'),
 COALESCE(p_school->>'phone', ''),
 COALESCE(p_school->>'email', ''),
 NULLIF(p_school->>'latitude', '')::DOUBLE PRECISION,
 NULLIF(p_school->>'longitude', '')::DOUBLE PRECISION,
 LEAST(10000, GREATEST(10, COALESCE(NULLIF(p_school->>'attendanceRadiusMeters', '')::INTEGER, 200)))
 ) RETURNING * INTO v_school;

 IF v_user."role" <> 'SUPER_ADMIN' THEN
 UPDATE public.users SET "schoolId" = v_school_id WHERE "id" = auth.uid();
 END IF;

 RETURN NEXT v_school;
END;
$$;

CREATE OR REPLACE FUNCTION public.setup_new_tenant(
 p_school_name TEXT,
 p_npsn TEXT,
 p_full_name TEXT,
 p_start_year INTEGER,
 p_end_year INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_school_id UUID;
 v_academic_year_id UUID;
BEGIN
 IF NOT public.is_super_admin() THEN
 RAISE EXCEPTION 'Akses ditolak. Hanya SUPER_ADMIN yang dapat membuat sekolah.';
 END IF;

 IF p_school_name IS NULL OR trim(p_school_name) = '' THEN
 RAISE EXCEPTION 'Nama sekolah wajib diisi.';
 END IF;

 IF p_npsn IS NULL OR length(trim(p_npsn)) < 8 THEN
 RAISE EXCEPTION 'NPSN wajib diisi minimal 8 karakter.';
 END IF;

 IF p_start_year IS NULL OR p_end_year IS NULL OR p_end_year <> p_start_year + 1 THEN
 RAISE EXCEPTION 'Tahun ajaran tidak valid.';
 END IF;

 IF EXISTS (SELECT 1 FROM public.schools WHERE "npsn" = trim(p_npsn)) THEN
 RAISE EXCEPTION 'NPSN tersebut sudah terdaftar.';
 END IF;

 INSERT INTO public.schools ("name", "npsn", "level", "type", "address", "city", "province")
 VALUES (trim(p_school_name), trim(p_npsn), 'BELUM_DIATUR', 'BELUM_DIATUR', '-', '-', '-')
 RETURNING "id" INTO v_school_id;

 INSERT INTO public.academic_years ("schoolId", "name", "startYear", "endYear", "isActive")
 VALUES (v_school_id, p_start_year || '/' || p_end_year, p_start_year, p_end_year, true)
 RETURNING "id" INTO v_academic_year_id;

 RETURN jsonb_build_object(
 'success', true,
 'schoolId', v_school_id,
 'academicYearId', v_academic_year_id,
 'adminFullName', trim(COALESCE(p_full_name, 'Admin Sekolah')),
 'message', 'Sekolah dan tahun ajaran awal berhasil dibuat.'
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.bulk_import_students(batch_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_school_id UUID;
 v_active_year_id UUID;
 student_record JSONB;
 parent_record JSONB;
 economic_record JSONB;
 v_student_id UUID;
 v_class_id UUID;
 v_entry_date DATE;
 v_is_inserted BOOLEAN;
 v_inserted_count INTEGER := 0;
 v_updated_count INTEGER := 0;
 v_index INTEGER := 0;
 v_clean_nis TEXT;
 v_clean_nisn TEXT;
 v_clean_nik TEXT;
 v_clean_gender TEXT;
 v_clean_religion TEXT;
 v_clean_status TEXT;
 v_has_kip BOOLEAN;
 v_raw_nama_kip TEXT;
 v_clean_nama_kip TEXT;
 v_has_kks BOOLEAN;
 v_clean_kks_number TEXT;
 v_orphan_type TEXT;
 v_is_orphan BOOLEAN;
 v_has_orphan_field BOOLEAN;
 v_relation TEXT;
BEGIN
 IF auth.uid() IS NULL THEN
 RAISE EXCEPTION 'Sesi tidak valid. Silakan login kembali.';
 END IF;

 IF NOT (public.get_user_all_roles() && ARRAY['SUPER_ADMIN', 'ADMIN', 'OPERATOR', 'STAFF_TU', 'KEPALA_SEKOLAH']::text[]) THEN
 RAISE EXCEPTION 'Role Anda tidak memiliki hak untuk melakukan impor siswa.';
 END IF;

 IF batch_data IS NULL OR jsonb_typeof(batch_data) <> 'array' THEN
 RAISE EXCEPTION 'Format data impor harus berupa JSON array.';
 END IF;

 IF jsonb_array_length(batch_data) = 0 THEN
 RETURN jsonb_build_object(
 'success', true, 'inserted', 0, 'updated', 0, 'count', 0,
 'message', 'Tidak ada data siswa untuk diimpor.'
 );
 END IF;

 IF public.is_super_admin() THEN
 IF NULLIF(trim(batch_data->0->>'schoolId'), '') IS NULL THEN
 RAISE EXCEPTION 'SUPER_ADMIN wajib menentukan schoolId pada setiap data impor.';
 END IF;
 v_school_id := (batch_data->0->>'schoolId')::UUID;
 ELSE
 v_school_id := public.get_user_school_id();
 END IF;

 IF v_school_id IS NULL OR NOT EXISTS (
 SELECT 1 FROM public.schools WHERE "id" = v_school_id
 ) THEN
 RAISE EXCEPTION 'Identitas sekolah (schoolId) tidak ditemukan atau tidak valid.';
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended(v_school_id::TEXT, 0));

 SELECT "id" INTO v_active_year_id
 FROM public.academic_years
 WHERE "schoolId" = v_school_id AND "isActive" = true
 LIMIT 1;

 FOR student_record IN SELECT value FROM jsonb_array_elements(batch_data)
 LOOP
 v_index := v_index + 1;

 IF public.is_super_admin() THEN
 IF NULLIF(trim(student_record->>'schoolId'), '') IS NULL THEN
 RAISE EXCEPTION 'schoolId wajib diisi pada baris ke-%', v_index;
 END IF;
 IF (student_record->>'schoolId')::UUID <> v_school_id THEN
 RAISE EXCEPTION 'Semua data dalam satu batch impor harus memiliki schoolId yang sama (baris ke-%).', v_index;
 END IF;
 END IF;

 v_clean_nis := public.clean_dapodik_str(student_record->>'nis');
 v_clean_nisn := public.clean_dapodik_str(student_record->>'nisn');
 v_clean_nik := public.clean_dapodik_str(student_record->>'nik');
 v_class_id := NULLIF(trim(student_record->>'classId'), '')::UUID;
 v_entry_date := NULLIF(trim(student_record->>'entryDate'), '')::DATE;

 IF v_clean_nisn IS NULL THEN
 RAISE EXCEPTION 'NISN wajib diisi pada baris ke-%', v_index;
 END IF;
 IF v_clean_nik IS NULL THEN
 RAISE EXCEPTION 'NIK wajib diisi pada baris ke-%', v_index;
 END IF;
 IF public.clean_dapodik_str(student_record->>'fullName') IS NULL THEN
 RAISE EXCEPTION 'Nama lengkap siswa wajib diisi pada baris ke-%', v_index;
 END IF;

 v_clean_gender := CASE
 WHEN upper(trim(COALESCE(student_record->>'gender', '')))
 IN ('P', 'PEREMPUAN', 'WANITA') THEN 'P'
 WHEN upper(trim(COALESCE(student_record->>'gender', '')))
 IN ('L', 'LAKI-LAKI', 'LAKILAKI', 'PRIA') THEN 'L'
 ELSE NULL
 END;

 IF v_clean_gender IS NULL THEN
 RAISE EXCEPTION 'Jenis kelamin tidak valid pada baris ke-%. Gunakan L atau P.', v_index;
 END IF;

 v_clean_religion := upper(public.clean_dapodik_str(student_record->>'religion'));
 IF v_clean_religion = 'KATHOLIK' THEN
 v_clean_religion := 'KATOLIK';
 END IF;

 v_clean_status := COALESCE(upper(public.clean_dapodik_str(student_record->>'status')), 'AKTIF');
 IF v_clean_status NOT IN ('AKTIF', 'MUTASI_KELUAR', 'LULUS', 'DO', 'CUTI') THEN
 v_clean_status := 'AKTIF';
 END IF;

 IF v_clean_nisn NOT LIKE 'TK-%'
 AND NOT EXISTS (
 SELECT 1 FROM public.students
 WHERE "schoolId" = v_school_id AND "nisn" = v_clean_nisn
 )
 THEN
 UPDATE public.students
 SET "nisn" = v_clean_nisn
 WHERE "id" = (
 SELECT "id" FROM public.students
 WHERE "schoolId" = v_school_id
 AND (
 (v_clean_nik NOT LIKE 'NONIK-%' AND "nik" = v_clean_nik)
 OR (
 "nisn" LIKE 'TK-%'
 AND lower(trim("fullName")) = lower(trim(student_record->>'fullName'))
 AND "birthDate" = COALESCE(NULLIF(trim(student_record->>'birthDate'), '')::DATE, CURRENT_DATE)
 )
 )
 ORDER BY "createdAt" ASC
 LIMIT 1
 );
 END IF;

 IF v_clean_nis IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.students
 WHERE "schoolId" = v_school_id
 AND "nis" = v_clean_nis
 AND "nisn" <> v_clean_nisn
 ) THEN
 v_clean_nis := NULL;
 END IF;

 IF v_clean_nik NOT LIKE 'NONIK-%' AND EXISTS (
 SELECT 1 FROM public.students
 WHERE "schoolId" = v_school_id
 AND "nik" = v_clean_nik
 AND "nisn" <> v_clean_nisn
 ) THEN
 v_clean_nik := 'NONIK-' || upper(substr(md5(v_school_id::text || '|' || v_clean_nisn), 1, 8));
 END IF;

 INSERT INTO public.students (
 "schoolId", "nis", "nisn", "nik", "noKk",
 "fullName", "nickname", "gender", "birthDate", "birthPlace",
 "religion", "address", "rt", "rw", "dusun", "kelurahan", "kecamatan",
 "city", "province", "postalCode", "telepon", "phone", "email",
 "photoUrl", "status", "entryDate", "classId",
 "skhun", "noPesertaUn", "noIjazah", "noAktaLahir",
 "anakKe", "jmlSaudara", "lintang", "bujur",
 "beratBadan", "tinggiBadan", "lingkarKepala", "jarakSekolah",
 "jenisTinggal", "alatTransportasi", "kebutuhanKhusus", "sekolahAsal",
 "bank", "noRekening", "namaRekening"
 )
 VALUES (
 v_school_id, v_clean_nis, v_clean_nisn, v_clean_nik,
 public.clean_dapodik_str(student_record->>'noKk'),
 trim(student_record->>'fullName'),
 public.clean_dapodik_str(student_record->>'nickname'),
 v_clean_gender,
 COALESCE(NULLIF(trim(student_record->>'birthDate'), '')::DATE, CURRENT_DATE),
 COALESCE(public.clean_dapodik_str(student_record->>'birthPlace'), '-'),
 v_clean_religion,
 COALESCE(public.clean_dapodik_str(student_record->>'address'), '-'),
 public.clean_dapodik_str(student_record->>'rt'),
 public.clean_dapodik_str(student_record->>'rw'),
 public.clean_dapodik_str(student_record->>'dusun'),
 COALESCE(public.clean_dapodik_str(student_record->>'kelurahan'), public.clean_dapodik_str(student_record->>'village')),
 COALESCE(public.clean_dapodik_str(student_record->>'kecamatan'), public.clean_dapodik_str(student_record->>'district')),
 COALESCE(public.clean_dapodik_str(student_record->>'city'), '-'),
 COALESCE(public.clean_dapodik_str(student_record->>'province'), '-'),
 public.clean_dapodik_str(student_record->>'postalCode'),
 public.clean_dapodik_str(student_record->>'telepon'),
 public.clean_dapodik_str(student_record->>'phone'),
 public.clean_dapodik_str(student_record->>'email'),
 public.clean_dapodik_str(student_record->>'photoUrl'),
 v_clean_status,
 COALESCE(v_entry_date, CURRENT_DATE),
 v_class_id,
 public.clean_dapodik_str(student_record->>'skhun'),
 public.clean_dapodik_str(student_record->>'noPesertaUn'),
 public.clean_dapodik_str(student_record->>'noIjazah'),
 public.clean_dapodik_str(student_record->>'noAktaLahir'),
 NULLIF(trim(student_record->>'anakKe'), '')::INTEGER,
 NULLIF(trim(student_record->>'jmlSaudara'), '')::INTEGER,
 public.clean_dapodik_str(student_record->>'lintang'),
 public.clean_dapodik_str(student_record->>'bujur'),
 NULLIF(trim(student_record->>'beratBadan'), '')::NUMERIC(8,2),
 NULLIF(trim(student_record->>'tinggiBadan'), '')::NUMERIC(8,2),
 NULLIF(trim(student_record->>'lingkarKepala'), '')::NUMERIC(8,2),
 NULLIF(trim(student_record->>'jarakSekolah'), '')::NUMERIC(10,2),
 public.clean_dapodik_str(student_record->>'jenisTinggal'),
 public.clean_dapodik_str(student_record->>'alatTransportasi'),
 public.clean_dapodik_str(student_record->>'kebutuhanKhusus'),
 public.clean_dapodik_str(student_record->>'sekolahAsal'),
 public.clean_dapodik_str(student_record->>'bank'),
 public.clean_dapodik_str(student_record->>'noRekening'),
 public.clean_dapodik_str(student_record->>'namaRekening')
 )
 ON CONFLICT ("schoolId", "nisn") DO UPDATE SET
 "nis" = COALESCE(EXCLUDED."nis", public.students."nis"),
 "nik" = CASE WHEN EXCLUDED."nik" LIKE 'NONIK-%' THEN public.students."nik" ELSE EXCLUDED."nik" END,
 "noKk" = COALESCE(EXCLUDED."noKk", public.students."noKk"),
 "fullName" = EXCLUDED."fullName",
 "nickname" = COALESCE(EXCLUDED."nickname", public.students."nickname"),
 "gender" = EXCLUDED."gender",
 "birthDate" = EXCLUDED."birthDate",
 "birthPlace" = CASE WHEN EXCLUDED."birthPlace" = '-' THEN public.students."birthPlace" ELSE EXCLUDED."birthPlace" END,
 "religion" = COALESCE(EXCLUDED."religion", public.students."religion"),
 "address" = CASE WHEN EXCLUDED."address" = '-' THEN public.students."address" ELSE EXCLUDED."address" END,
 "rt" = COALESCE(EXCLUDED."rt", public.students."rt"),
 "rw" = COALESCE(EXCLUDED."rw", public.students."rw"),
 "dusun" = COALESCE(EXCLUDED."dusun", public.students."dusun"),
 "kelurahan" = COALESCE(EXCLUDED."kelurahan", public.students."kelurahan"),
 "kecamatan" = COALESCE(EXCLUDED."kecamatan", public.students."kecamatan"),
 "city" = CASE WHEN EXCLUDED."city" = '-' THEN public.students."city" ELSE EXCLUDED."city" END,
 "province" = CASE WHEN EXCLUDED."province" = '-' THEN public.students."province" ELSE EXCLUDED."province" END,
 "postalCode" = COALESCE(EXCLUDED."postalCode", public.students."postalCode"),
 "telepon" = COALESCE(EXCLUDED."telepon", public.students."telepon"),
 "phone" = COALESCE(EXCLUDED."phone", public.students."phone"),
 "email" = COALESCE(EXCLUDED."email", public.students."email"),
 "photoUrl" = COALESCE(EXCLUDED."photoUrl", public.students."photoUrl"),
 "status" = EXCLUDED."status",
 "entryDate" = COALESCE(v_entry_date, public.students."entryDate"),
 "classId" = COALESCE(EXCLUDED."classId", public.students."classId"),
 "skhun" = COALESCE(EXCLUDED."skhun", public.students."skhun"),
 "noPesertaUn" = COALESCE(EXCLUDED."noPesertaUn", public.students."noPesertaUn"),
 "noIjazah" = COALESCE(EXCLUDED."noIjazah", public.students."noIjazah"),
 "noAktaLahir" = COALESCE(EXCLUDED."noAktaLahir", public.students."noAktaLahir"),
 "anakKe" = COALESCE(EXCLUDED."anakKe", public.students."anakKe"),
 "jmlSaudara" = COALESCE(EXCLUDED."jmlSaudara", public.students."jmlSaudara"),
 "lintang" = COALESCE(EXCLUDED."lintang", public.students."lintang"),
 "bujur" = COALESCE(EXCLUDED."bujur", public.students."bujur"),
 "beratBadan" = COALESCE(EXCLUDED."beratBadan", public.students."beratBadan"),
 "tinggiBadan" = COALESCE(EXCLUDED."tinggiBadan", public.students."tinggiBadan"),
 "lingkarKepala" = COALESCE(EXCLUDED."lingkarKepala", public.students."lingkarKepala"),
 "jarakSekolah" = COALESCE(EXCLUDED."jarakSekolah", public.students."jarakSekolah"),
 "jenisTinggal" = COALESCE(EXCLUDED."jenisTinggal", public.students."jenisTinggal"),
 "alatTransportasi" = COALESCE(EXCLUDED."alatTransportasi", public.students."alatTransportasi"),
 "kebutuhanKhusus" = COALESCE(EXCLUDED."kebutuhanKhusus", public.students."kebutuhanKhusus"),
 "sekolahAsal" = COALESCE(EXCLUDED."sekolahAsal", public.students."sekolahAsal"),
 "bank" = COALESCE(EXCLUDED."bank", public.students."bank"),
 "noRekening" = COALESCE(EXCLUDED."noRekening", public.students."noRekening"),
 "namaRekening" = COALESCE(EXCLUDED."namaRekening", public.students."namaRekening"),
 "updatedAt" = now()
 RETURNING "id", (xmax = 0) INTO v_student_id, v_is_inserted;

 IF v_is_inserted THEN
 v_inserted_count := v_inserted_count + 1;
 ELSE
 v_updated_count := v_updated_count + 1;
 END IF;

 IF v_class_id IS NOT NULL AND v_active_year_id IS NOT NULL THEN
 INSERT INTO public.student_class_history (
 "schoolId", "studentId", "academicYearId", "classId"
 )
 VALUES (v_school_id, v_student_id, v_active_year_id, v_class_id)
 ON CONFLICT ("studentId", "academicYearId") DO UPDATE SET
 "classId" = EXCLUDED."classId";
 END IF;

 IF student_record->'parents' IS NOT NULL
 AND jsonb_typeof(student_record->'parents') = 'array' THEN
 FOR parent_record IN SELECT value FROM jsonb_array_elements(student_record->'parents')
 LOOP
 v_relation := upper(COALESCE(public.clean_dapodik_str(parent_record->>'relation'), 'WALI'));
 IF v_relation NOT IN ('AYAH', 'IBU', 'WALI') THEN
 v_relation := 'WALI';
 END IF;

 IF public.clean_dapodik_str(parent_record->>'fullName') IS NOT NULL THEN
 INSERT INTO public.student_parents (
 "schoolId", "studentId", "relation", "fullName", "nik",
 "birthYear", "phone", "email", "education",
 "occupation", "monthlyIncome", "isAlive", "address"
 )
 VALUES (
 v_school_id,
 v_student_id,
 v_relation,
 trim(parent_record->>'fullName'),
 public.clean_dapodik_str(parent_record->>'nik'),
 public.clean_dapodik_str(parent_record->>'birthYear'),
 public.clean_dapodik_str(parent_record->>'phone'),
 public.clean_dapodik_str(parent_record->>'email'),
 public.clean_dapodik_str(parent_record->>'education'),
 public.clean_dapodik_str(parent_record->>'occupation'),
 public.clean_dapodik_str(parent_record->>'monthlyIncome'),
 public.parse_dapodik_bool(parent_record->>'isAlive', true),
 public.clean_dapodik_str(parent_record->>'address')
 )
 ON CONFLICT ("studentId", "relation") DO UPDATE SET
 "fullName" = EXCLUDED."fullName",
 "nik" = COALESCE(EXCLUDED."nik", public.student_parents."nik"),
 "birthYear" = COALESCE(EXCLUDED."birthYear", public.student_parents."birthYear"),
 "phone" = COALESCE(EXCLUDED."phone", public.student_parents."phone"),
 "email" = COALESCE(EXCLUDED."email", public.student_parents."email"),
 "education" = COALESCE(EXCLUDED."education", public.student_parents."education"),
 "occupation" = COALESCE(EXCLUDED."occupation", public.student_parents."occupation"),
 "monthlyIncome" = COALESCE(EXCLUDED."monthlyIncome", public.student_parents."monthlyIncome"),
 "isAlive" = EXCLUDED."isAlive",
 "address" = COALESCE(EXCLUDED."address", public.student_parents."address"),
 "updatedAt" = now();
 END IF;
 END LOOP;
 END IF;

 economic_record := student_record->'economics';
 IF economic_record IS NOT NULL AND jsonb_typeof(economic_record) = 'object' THEN
 v_has_kip := public.parse_dapodik_bool(economic_record->>'hasKip', false);
 v_raw_nama_kip := public.clean_dapodik_str(economic_record->>'namaKip');
 v_clean_nama_kip := CASE
 WHEN v_raw_nama_kip IS NULL THEN NULL
 WHEN lower(v_raw_nama_kip) IN ('ya', 'tidak', 'yes', 'no', 'true', 'false', '1', '0', 'y', 't', 'n') THEN NULL
 ELSE v_raw_nama_kip
 END;

 v_has_kks := public.parse_dapodik_bool(economic_record->>'hasKks', false);
 v_clean_kks_number := public.clean_dapodik_str(economic_record->>'kksNumber');
 IF v_clean_kks_number IS NOT NULL THEN
 v_has_kks := true;
 END IF;

 v_has_orphan_field := (economic_record ? 'orphanType') OR (economic_record ? 'isOrphan');
 v_orphan_type := upper(public.clean_dapodik_str(economic_record->>'orphanType'));
 IF v_orphan_type IS NOT NULL AND v_orphan_type NOT IN ('YATIM', 'PIATU', 'YATIM_PIATU') THEN
 v_orphan_type := NULL;
 END IF;

 v_is_orphan := public.parse_dapodik_bool(economic_record->>'isOrphan', false) OR (v_orphan_type IS NOT NULL);
 IF NOT v_is_orphan THEN
 v_orphan_type := NULL;
 END IF;

 INSERT INTO public.student_economics (
 "schoolId", "studentId",
 "hasKip", "kipNumber", "namaKip", "layakPip", "alasanLayakPip",
 "hasKks", "kksNumber", "hasPkh", "isDtks",
 "houseOwnership", "houseCondition", "dependentsCount",
 "isOrphan", "orphanType"
 )
 VALUES (
 v_school_id, v_student_id,
 v_has_kip,
 public.clean_dapodik_str(economic_record->>'kipNumber'),
 v_clean_nama_kip,
 public.parse_dapodik_bool(economic_record->>'layakPip', false),
 public.clean_dapodik_str(economic_record->>'alasanLayakPip'),
 v_has_kks,
 v_clean_kks_number,
 public.parse_dapodik_bool(economic_record->>'hasPkh', false),
 public.parse_dapodik_bool(economic_record->>'isDtks', false),
 public.clean_dapodik_str(economic_record->>'houseOwnership'),
 public.clean_dapodik_str(economic_record->>'houseCondition'),
 NULLIF(trim(economic_record->>'dependentsCount'), '')::INTEGER,
 v_is_orphan,
 v_orphan_type
 )
 ON CONFLICT ("studentId") DO UPDATE SET
 "hasKip" = EXCLUDED."hasKip" OR public.student_economics."hasKip",
 "kipNumber" = COALESCE(EXCLUDED."kipNumber", public.student_economics."kipNumber"),
 "namaKip" = COALESCE(EXCLUDED."namaKip", public.student_economics."namaKip"),
 "layakPip" = EXCLUDED."layakPip" OR public.student_economics."layakPip",
 "alasanLayakPip" = COALESCE(EXCLUDED."alasanLayakPip", public.student_economics."alasanLayakPip"),
 "hasKks" = EXCLUDED."hasKks" OR public.student_economics."hasKks",
 "kksNumber" = COALESCE(EXCLUDED."kksNumber", public.student_economics."kksNumber"),
 "hasPkh" = EXCLUDED."hasPkh" OR public.student_economics."hasPkh",
 "isDtks" = EXCLUDED."isDtks" OR public.student_economics."isDtks",
 "houseOwnership" = COALESCE(EXCLUDED."houseOwnership", public.student_economics."houseOwnership"),
 "houseCondition" = COALESCE(EXCLUDED."houseCondition", public.student_economics."houseCondition"),
 "dependentsCount" = COALESCE(EXCLUDED."dependentsCount", public.student_economics."dependentsCount"),
 "isOrphan" = CASE WHEN v_has_orphan_field THEN EXCLUDED."isOrphan" ELSE public.student_economics."isOrphan" END,
 "orphanType" = CASE WHEN v_has_orphan_field THEN EXCLUDED."orphanType" ELSE public.student_economics."orphanType" END,
 "updatedAt" = now();
 END IF;
 END LOOP;

 RETURN jsonb_build_object(
 'success', true,
 'inserted', v_inserted_count,
 'updated', v_updated_count,
 'count', v_inserted_count + v_updated_count,
 'message', format('Berhasil memproses %s data siswa (%s baru, %s diperbarui).',
 v_inserted_count + v_updated_count, v_inserted_count, v_updated_count)
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.bulk_import_teachers(batch_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_school_id UUID;
 teacher_record JSONB;
 v_existing_id UUID;
 v_clean_nuptk TEXT;
 v_clean_nip TEXT;
 v_clean_nik TEXT;
 v_clean_gender TEXT;
 v_clean_religion TEXT;
 v_clean_fullname TEXT;
 v_clean_tugas TEXT;
 v_inserted_count INTEGER := 0;
 v_updated_count INTEGER := 0;
 v_index INTEGER := 0;
 v_global_desktop BOOLEAN := false;
BEGIN
 IF auth.uid() IS NULL THEN
 RAISE EXCEPTION 'Sesi tidak valid. Silakan login kembali.';
 END IF;

 IF NOT (public.get_user_all_roles() && ARRAY['SUPER_ADMIN', 'ADMIN', 'OPERATOR', 'STAFF_TU', 'KEPALA_SEKOLAH']::text[]) THEN
 RAISE EXCEPTION 'Role Anda tidak memiliki hak untuk melakukan impor data PTK/Guru.';
 END IF;

 IF batch_data IS NULL OR jsonb_typeof(batch_data) <> 'array' THEN
 RAISE EXCEPTION 'Format data impor harus berupa JSON array.';
 END IF;

 IF jsonb_array_length(batch_data) = 0 THEN
 RETURN jsonb_build_object(
 'success', true, 'inserted', 0, 'updated', 0, 'count', 0,
 'message', 'Tidak ada data guru/PTK untuk diimpor.'
 );
 END IF;

 IF public.is_super_admin() THEN
 IF NULLIF(trim(batch_data->0->>'schoolId'), '') IS NULL THEN
 RAISE EXCEPTION 'SUPER_ADMIN wajib menentukan schoolId pada setiap data impor.';
 END IF;
 v_school_id := (batch_data->0->>'schoolId')::UUID;
 ELSE
 v_school_id := public.get_user_school_id();
 END IF;

 IF v_school_id IS NULL OR NOT EXISTS (
 SELECT 1 FROM public.schools WHERE "id" = v_school_id
 ) THEN
 RAISE EXCEPTION 'Identitas sekolah (schoolId) tidak ditemukan atau tidak valid.';
 END IF;

 SELECT COALESCE("allowDesktopAttendanceGlobal", false)
 INTO v_global_desktop
 FROM public.schools
 WHERE "id" = v_school_id;

 PERFORM pg_advisory_xact_lock(hashtextextended(v_school_id::TEXT, 0));

 FOR teacher_record IN SELECT value FROM jsonb_array_elements(batch_data)
 LOOP
 v_index := v_index + 1;

 IF public.is_super_admin() THEN
 IF NULLIF(trim(teacher_record->>'schoolId'), '') IS NULL THEN
 RAISE EXCEPTION 'schoolId wajib diisi pada baris ke-%', v_index;
 END IF;
 IF (teacher_record->>'schoolId')::UUID <> v_school_id THEN
 RAISE EXCEPTION 'Semua data dalam satu batch impor harus memiliki schoolId yang sama (baris ke-%).', v_index;
 END IF;
 END IF;

 v_clean_fullname := public.clean_dapodik_str(teacher_record->>'fullName');
 IF v_clean_fullname IS NULL THEN
 RAISE EXCEPTION 'Nama lengkap guru/PTK wajib diisi pada baris ke-%', v_index;
 END IF;

 v_clean_nuptk := public.clean_dapodik_str(teacher_record->>'nuptk');
 v_clean_nip := public.clean_dapodik_str(teacher_record->>'nip');
 v_clean_nik := public.clean_dapodik_str(teacher_record->>'nik');
 v_clean_tugas := public.clean_dapodik_str(teacher_record->>'tugasTambahan');

 v_clean_gender := CASE
 WHEN upper(trim(COALESCE(teacher_record->>'gender', '')))
 IN ('P', 'PEREMPUAN', 'WANITA') THEN 'P'
 WHEN upper(trim(COALESCE(teacher_record->>'gender', '')))
 IN ('L', 'LAKI-LAKI', 'LAKILAKI', 'PRIA') THEN 'L'
 ELSE NULL
 END;

 IF v_clean_gender IS NULL THEN
 RAISE EXCEPTION 'Jenis kelamin tidak valid pada baris ke-%. Gunakan L atau P.', v_index;
 END IF;

 v_clean_religion := upper(public.clean_dapodik_str(teacher_record->>'religion'));
 IF v_clean_religion = 'KATHOLIK' THEN
 v_clean_religion := 'KATOLIK';
 END IF;

 v_existing_id := NULL;

 IF v_clean_nuptk IS NOT NULL THEN
 SELECT "id" INTO v_existing_id
 FROM public.teachers
 WHERE "schoolId" = v_school_id AND "nuptk" = v_clean_nuptk
 LIMIT 1;
 END IF;

 IF v_existing_id IS NULL AND v_clean_nip IS NOT NULL THEN
 SELECT "id" INTO v_existing_id
 FROM public.teachers
 WHERE "schoolId" = v_school_id AND "nip" = v_clean_nip
 LIMIT 1;
 END IF;

 IF v_existing_id IS NULL AND v_clean_nik IS NOT NULL THEN
 SELECT "id" INTO v_existing_id
 FROM public.teachers
 WHERE "schoolId" = v_school_id AND "nik" = v_clean_nik
 LIMIT 1;
 END IF;

 IF v_existing_id IS NULL THEN
 SELECT "id" INTO v_existing_id
 FROM public.teachers
 WHERE "schoolId" = v_school_id
 AND lower(trim("fullName")) = lower(v_clean_fullname)
 AND (
 NULLIF(trim(teacher_record->>'birthDate'), '')::DATE IS NULL
 OR "birthDate" = NULLIF(trim(teacher_record->>'birthDate'), '')::DATE
 )
 LIMIT 1;
 END IF;

 IF v_clean_nuptk IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.teachers
 WHERE "schoolId" = v_school_id AND "nuptk" = v_clean_nuptk
 AND (v_existing_id IS NULL OR "id" <> v_existing_id)
 ) THEN
 v_clean_nuptk := NULL;
 END IF;

 IF v_clean_nip IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.teachers
 WHERE "schoolId" = v_school_id AND "nip" = v_clean_nip
 AND (v_existing_id IS NULL OR "id" <> v_existing_id)
 ) THEN
 v_clean_nip := NULL;
 END IF;

 IF v_clean_nik IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.teachers
 WHERE "schoolId" = v_school_id AND "nik" = v_clean_nik
 AND (v_existing_id IS NULL OR "id" <> v_existing_id)
 ) THEN
 v_clean_nik := NULL;
 END IF;

 IF v_existing_id IS NOT NULL THEN
 UPDATE public.teachers SET
 "nuptk" = COALESCE(v_clean_nuptk, "nuptk"),
 "nip" = COALESCE(v_clean_nip, "nip"),
 "nik" = COALESCE(v_clean_nik, "nik"),
 "fullName" = v_clean_fullname,
 "gender" = v_clean_gender,
 "birthDate" = COALESCE(NULLIF(trim(teacher_record->>'birthDate'), '')::DATE, "birthDate"),
 "birthPlace" = COALESCE(public.clean_dapodik_str(teacher_record->>'birthPlace'), "birthPlace"),
 "religion" = COALESCE(v_clean_religion, "religion"),
 "address" = COALESCE(public.clean_dapodik_str(teacher_record->>'address'), "address"),
 "dusun" = COALESCE(public.clean_dapodik_str(teacher_record->>'dusun'), "dusun"),
 "rt" = COALESCE(public.clean_dapodik_str(teacher_record->>'rt'), "rt"),
 "rw" = COALESCE(public.clean_dapodik_str(teacher_record->>'rw'), "rw"),
 "kelurahan" = COALESCE(public.clean_dapodik_str(teacher_record->>'kelurahan'), "kelurahan"),
 "kecamatan" = COALESCE(public.clean_dapodik_str(teacher_record->>'kecamatan'), "kecamatan"),
 "city" = COALESCE(public.clean_dapodik_str(teacher_record->>'city'), "city"),
 "province" = COALESCE(public.clean_dapodik_str(teacher_record->>'province'), "province"),
 "postalCode" = COALESCE(public.clean_dapodik_str(teacher_record->>'postalCode'), "postalCode"),
 "telepon" = COALESCE(public.clean_dapodik_str(teacher_record->>'telepon'), "telepon"),
 "phone" = COALESCE(public.clean_dapodik_str(teacher_record->>'phone'), "phone"),
 "email" = COALESCE(public.clean_dapodik_str(teacher_record->>'email'), "email"),
 "education" = COALESCE(public.clean_dapodik_str(teacher_record->>'education'), "education"),
 "major" = COALESCE(public.clean_dapodik_str(teacher_record->>'major'), "major"),
 "university" = COALESCE(public.clean_dapodik_str(teacher_record->>'university'), "university"),
 "status" = COALESCE(public.clean_dapodik_str(teacher_record->>'status'), "status"),
 "position" = COALESCE(public.clean_dapodik_str(teacher_record->>'position'), "position"),
 "isCertified" = public.parse_dapodik_bool(teacher_record->>'isCertified', "isCertified"),
 "certificationNumber" = COALESCE(public.clean_dapodik_str(teacher_record->>'certificationNumber'), "certificationNumber"),
 "joinDate" = COALESCE(NULLIF(trim(teacher_record->>'joinDate'), '')::DATE, "joinDate"),
 "isActive" = public.parse_dapodik_bool(teacher_record->>'isActive', "isActive"),
 "subjects" = COALESCE(public.clean_dapodik_str(teacher_record->>'subjects'), "subjects"),
 "maxHoursPerWeek" = COALESCE(NULLIF(trim(teacher_record->>'maxHoursPerWeek'), '')::INTEGER, "maxHoursPerWeek"),
 "tugasTambahan" = COALESCE(v_clean_tugas, "tugasTambahan"),
 "skCpns" = COALESCE(public.clean_dapodik_str(teacher_record->>'skCpns'), "skCpns"),
 "tanggalCpns" = COALESCE(NULLIF(trim(teacher_record->>'tanggalCpns'), '')::DATE, "tanggalCpns"),
 "skPengangkatan" = COALESCE(public.clean_dapodik_str(teacher_record->>'skPengangkatan'), "skPengangkatan"),
 "tmtPengangkatan" = COALESCE(NULLIF(trim(teacher_record->>'tmtPengangkatan'), '')::DATE, "tmtPengangkatan"),
 "lembagaPengangkatan" = COALESCE(public.clean_dapodik_str(teacher_record->>'lembagaPengangkatan'), "lembagaPengangkatan"),
 "pangkatGolongan" = COALESCE(public.clean_dapodik_str(teacher_record->>'pangkatGolongan'), "pangkatGolongan"),
 "sumberGaji" = COALESCE(public.clean_dapodik_str(teacher_record->>'sumberGaji'), "sumberGaji"),
 "namaIbuKandung" = COALESCE(public.clean_dapodik_str(teacher_record->>'namaIbuKandung'), "namaIbuKandung"),
 "statusPerkawinan" = COALESCE(public.clean_dapodik_str(teacher_record->>'statusPerkawinan'), "statusPerkawinan"),
 "namaSuamiIstri" = COALESCE(public.clean_dapodik_str(teacher_record->>'namaSuamiIstri'), "namaSuamiIstri"),
 "nipSuamiIstri" = COALESCE(public.clean_dapodik_str(teacher_record->>'nipSuamiIstri'), "nipSuamiIstri"),
 "pekerjaanSuamiIstri" = COALESCE(public.clean_dapodik_str(teacher_record->>'pekerjaanSuamiIstri'), "pekerjaanSuamiIstri"),
 "tmtPns" = COALESCE(NULLIF(trim(teacher_record->>'tmtPns'), '')::DATE, "tmtPns"),
 "sudahLisensiKepalaSekolah" = public.parse_dapodik_bool(teacher_record->>'sudahLisensiKepalaSekolah', "sudahLisensiKepalaSekolah"),
 "pernahDiklatKepengawasan" = public.parse_dapodik_bool(teacher_record->>'pernahDiklatKepengawasan', "pernahDiklatKepengawasan"),
 "keahlianBraille" = public.parse_dapodik_bool(teacher_record->>'keahlianBraille', "keahlianBraille"),
 "keahlianBahasaIsyarat" = public.parse_dapodik_bool(teacher_record->>'keahlianBahasaIsyarat', "keahlianBahasaIsyarat"),
 "npwp" = COALESCE(public.clean_dapodik_str(teacher_record->>'npwp'), "npwp"),
 "namaWajibPajak" = COALESCE(public.clean_dapodik_str(teacher_record->>'namaWajibPajak'), "namaWajibPajak"),
 "kewarganegaraan" = COALESCE(public.clean_dapodik_str(teacher_record->>'kewarganegaraan'), "kewarganegaraan"),
 "bank" = COALESCE(public.clean_dapodik_str(teacher_record->>'bank'), "bank"),
 "nomorRekeningBank" = COALESCE(public.clean_dapodik_str(teacher_record->>'nomorRekeningBank'), "nomorRekeningBank"),
 "rekeningAtasNama" = COALESCE(public.clean_dapodik_str(teacher_record->>'rekeningAtasNama'), "rekeningAtasNama"),
 "noKk" = COALESCE(public.clean_dapodik_str(teacher_record->>'noKk'), "noKk"),
 "karpeg" = COALESCE(public.clean_dapodik_str(teacher_record->>'karpeg'), "karpeg"),
 "karisKarsu" = COALESCE(public.clean_dapodik_str(teacher_record->>'karisKarsu'), "karisKarsu"),
 "lintang" = COALESCE(public.clean_dapodik_str(teacher_record->>'lintang'), "lintang"),
 "bujur" = COALESCE(public.clean_dapodik_str(teacher_record->>'bujur'), "bujur"),
 "nuks" = COALESCE(public.clean_dapodik_str(teacher_record->>'nuks'), "nuks"),
 "updatedAt" = now()
 WHERE "id" = v_existing_id;

 v_updated_count := v_updated_count + 1;
 ELSE
 INSERT INTO public.teachers (
 "schoolId", "nuptk", "nip", "nik", "fullName", "gender",
 "birthDate", "birthPlace", "religion", "address",
 "dusun", "rt", "rw", "kelurahan", "kecamatan", "city", "province", "postalCode",
 "telepon", "phone", "email", "education", "major", "university",
 "status", "position", "isCertified", "certificationNumber",
 "joinDate", "isActive", "allowDesktopAttendance", "subjects", "maxHoursPerWeek",
 "tugasTambahan", "skCpns", "tanggalCpns", "skPengangkatan", "tmtPengangkatan",
 "lembagaPengangkatan", "pangkatGolongan", "sumberGaji", "namaIbuKandung",
 "statusPerkawinan", "namaSuamiIstri", "nipSuamiIstri", "pekerjaanSuamiIstri",
 "tmtPns", "sudahLisensiKepalaSekolah", "pernahDiklatKepengawasan",
 "keahlianBraille", "keahlianBahasaIsyarat", "npwp", "namaWajibPajak",
 "kewarganegaraan", "bank", "nomorRekeningBank", "rekeningAtasNama",
 "noKk", "karpeg", "karisKarsu", "lintang", "bujur", "nuks"
 )
 VALUES (
 v_school_id, v_clean_nuptk, v_clean_nip, v_clean_nik, v_clean_fullname, v_clean_gender,
 NULLIF(trim(teacher_record->>'birthDate'), '')::DATE,
 public.clean_dapodik_str(teacher_record->>'birthPlace'),
 v_clean_religion,
 public.clean_dapodik_str(teacher_record->>'address'),
 public.clean_dapodik_str(teacher_record->>'dusun'),
 public.clean_dapodik_str(teacher_record->>'rt'),
 public.clean_dapodik_str(teacher_record->>'rw'),
 public.clean_dapodik_str(teacher_record->>'kelurahan'),
 public.clean_dapodik_str(teacher_record->>'kecamatan'),
 public.clean_dapodik_str(teacher_record->>'city'),
 public.clean_dapodik_str(teacher_record->>'province'),
 public.clean_dapodik_str(teacher_record->>'postalCode'),
 public.clean_dapodik_str(teacher_record->>'telepon'),
 public.clean_dapodik_str(teacher_record->>'phone'),
 public.clean_dapodik_str(teacher_record->>'email'),
 public.clean_dapodik_str(teacher_record->>'education'),
 public.clean_dapodik_str(teacher_record->>'major'),
 public.clean_dapodik_str(teacher_record->>'university'),
 COALESCE(public.clean_dapodik_str(teacher_record->>'status'), 'GTY'),
 COALESCE(public.clean_dapodik_str(teacher_record->>'position'), 'Guru Mata Pelajaran'),
 public.parse_dapodik_bool(teacher_record->>'isCertified', false),
 public.clean_dapodik_str(teacher_record->>'certificationNumber'),
 NULLIF(trim(teacher_record->>'joinDate'), '')::DATE,
 public.parse_dapodik_bool(teacher_record->>'isActive', true),
 v_global_desktop,
 public.clean_dapodik_str(teacher_record->>'subjects'),
 COALESCE(NULLIF(trim(teacher_record->>'maxHoursPerWeek'), '')::INTEGER, 24),
 v_clean_tugas,
 public.clean_dapodik_str(teacher_record->>'skCpns'),
 NULLIF(trim(teacher_record->>'tanggalCpns'), '')::DATE,
 public.clean_dapodik_str(teacher_record->>'skPengangkatan'),
 NULLIF(trim(teacher_record->>'tmtPengangkatan'), '')::DATE,
 public.clean_dapodik_str(teacher_record->>'lembagaPengangkatan'),
 public.clean_dapodik_str(teacher_record->>'pangkatGolongan'),
 public.clean_dapodik_str(teacher_record->>'sumberGaji'),
 public.clean_dapodik_str(teacher_record->>'namaIbuKandung'),
 public.clean_dapodik_str(teacher_record->>'statusPerkawinan'),
 public.clean_dapodik_str(teacher_record->>'namaSuamiIstri'),
 public.clean_dapodik_str(teacher_record->>'nipSuamiIstri'),
 public.clean_dapodik_str(teacher_record->>'pekerjaanSuamiIstri'),
 NULLIF(trim(teacher_record->>'tmtPns'), '')::DATE,
 public.parse_dapodik_bool(teacher_record->>'sudahLisensiKepalaSekolah', false),
 public.parse_dapodik_bool(teacher_record->>'pernahDiklatKepengawasan', false),
 public.parse_dapodik_bool(teacher_record->>'keahlianBraille', false),
 public.parse_dapodik_bool(teacher_record->>'keahlianBahasaIsyarat', false),
 public.clean_dapodik_str(teacher_record->>'npwp'),
 public.clean_dapodik_str(teacher_record->>'namaWajibPajak'),
 COALESCE(public.clean_dapodik_str(teacher_record->>'kewarganegaraan'), 'Indonesia'),
 public.clean_dapodik_str(teacher_record->>'bank'),
 public.clean_dapodik_str(teacher_record->>'nomorRekeningBank'),
 public.clean_dapodik_str(teacher_record->>'rekeningAtasNama'),
 public.clean_dapodik_str(teacher_record->>'noKk'),
 public.clean_dapodik_str(teacher_record->>'karpeg'),
 public.clean_dapodik_str(teacher_record->>'karisKarsu'),
 public.clean_dapodik_str(teacher_record->>'lintang'),
 public.clean_dapodik_str(teacher_record->>'bujur'),
 public.clean_dapodik_str(teacher_record->>'nuks')
 );

 v_inserted_count := v_inserted_count + 1;
 END IF;
 END LOOP;

 RETURN jsonb_build_object(
 'success', true,
 'inserted', v_inserted_count,
 'updated', v_updated_count,
 'count', v_inserted_count + v_updated_count,
 'message', format('Berhasil memproses %s data guru/PTK (%s baru, %s diperbarui).',
 v_inserted_count + v_updated_count, v_inserted_count, v_updated_count)
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_class_grade_rankings(
 p_school_id UUID,
 p_class_id UUID,
 p_semester_id UUID,
 p_report_type TEXT DEFAULT 'SAS'
)
RETURNS TABLE (
 "studentId" UUID,
 "fullName" TEXT,
 "nisn" TEXT,
 "subjectCount" BIGINT,
 "totalScore" NUMERIC,
 "averageScore" NUMERIC,
 "rank" BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 v_is_staff BOOLEAN;
 v_mode TEXT := upper(trim(COALESCE(p_report_type, 'SAS')));
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF NOT v_is_super AND v_user_school IS DISTINCT FROM p_school_id THEN
 RAISE EXCEPTION 'Akses ditolak: Sekolah tidak valid.';
 END IF;

 v_is_staff := v_is_super OR (v_roles && ARRAY[
 'ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU', 'WALI_KELAS', 'GURU'
 ]::text[]);

 IF NOT v_is_staff THEN
 IF NOT EXISTS (
 SELECT 1
 FROM public.user_student_links usl
 JOIN public.students st ON st."id" = usl."studentId"
 WHERE usl."userId" = v_uid
 AND st."schoolId" = p_school_id
 AND st."classId" = p_class_id
 ) THEN
 RAISE EXCEPTION 'Anda tidak memiliki akses melihat peringkat kelas ini.';
 END IF;
 END IF;

 RETURN QUERY
 WITH student_scores AS (
 SELECT
 s."id" AS student_id,
 s."fullName" AS full_name,
 s."nisn" AS student_nisn,
 COUNT(
 CASE
 WHEN v_mode = 'STS' THEN
 COALESCE(g."stsScore", g."formativeAvg", g."finalScore")
 ELSE
 COALESCE(g."finalScore", g."sasScore", g."stsScore", g."formativeAvg")
 END
 ) AS subj_count,
 COALESCE(
 SUM(
 CASE
 WHEN v_mode = 'STS' THEN
 COALESCE(g."stsScore", g."formativeAvg", g."finalScore")
 ELSE
 COALESCE(g."finalScore", g."sasScore", g."stsScore", g."formativeAvg")
 END
 ),
 0
 ) AS tot_score,
 ROUND(
 COALESCE(
 AVG(
 CASE
 WHEN v_mode = 'STS' THEN
 COALESCE(g."stsScore", g."formativeAvg", g."finalScore")
 ELSE
 COALESCE(g."finalScore", g."sasScore", g."stsScore", g."formativeAvg")
 END
 ),
 0
 ),
 2
 ) AS avg_score
 FROM public.students s
 LEFT JOIN public.student_grades g
 ON g."studentId" = s."id"
 AND g."schoolId" = p_school_id
 AND g."classId" = p_class_id
 AND g."semesterId" = p_semester_id
 WHERE s."schoolId" = p_school_id
 AND s."classId" = p_class_id
 AND s."status" = 'AKTIF'
 GROUP BY s."id", s."fullName", s."nisn"
 )
 SELECT
 ss.student_id AS "studentId",
 ss.full_name AS "fullName",
 ss.student_nisn AS "nisn",
 ss.subj_count AS "subjectCount",
 ss.tot_score AS "totalScore",
 ss.avg_score AS "averageScore",
 DENSE_RANK() OVER (
 ORDER BY
 CASE WHEN ss.subj_count > 0 THEN 0 ELSE 1 END ASC,
 ss.avg_score DESC,
 ss.tot_score DESC,
 ss.full_name ASC
 ) AS "rank"
 FROM student_scores ss
 ORDER BY "rank" ASC, ss.full_name ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_report_attendance_from_daily(
 p_school_id UUID,
 p_class_id UUID,
 p_semester_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 v_sem RECORD;
 v_updated_count INTEGER := 0;
 v_student RECORD;
 v_sakit INTEGER;
 v_izin INTEGER;
 v_alpha INTEGER;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF NOT v_is_super THEN
 IF v_user_school IS DISTINCT FROM p_school_id
 OR NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU', 'WALI_KELAS']::text[])
 THEN
 RAISE EXCEPTION 'Anda tidak memiliki izin menyinkronkan rekap kehadiran raport.';
 END IF;
 END IF;

 SELECT "id", "academicYearId", "startDate", "endDate"
 INTO v_sem
 FROM public.semesters
 WHERE "id" = p_semester_id AND "schoolId" = p_school_id;

 IF v_sem.id IS NULL THEN
 RAISE EXCEPTION 'Data semester tidak ditemukan.';
 END IF;

 FOR v_student IN
 SELECT "id" FROM public.students
 WHERE "schoolId" = p_school_id
 AND "classId" = p_class_id
 AND "status" = 'AKTIF'
 LOOP
 SELECT
 COUNT(*) FILTER (WHERE upper(trim("status")) = 'SAKIT'),
 COUNT(*) FILTER (WHERE upper(trim("status")) IN ('IZIN', 'CUTI', 'DINAS')),
 COUNT(*) FILTER (WHERE upper(trim("status")) IN ('ALPHA', 'ALPA', 'TANPA_KETERANGAN'))
 INTO v_sakit, v_izin, v_alpha
 FROM public.attendances
 WHERE "schoolId" = p_school_id
 AND "studentId" = v_student.id
 AND "type" = 'SISWA'
 AND "date" BETWEEN v_sem."startDate" AND v_sem."endDate";

 INSERT INTO public.student_report_notes (
 "schoolId", "academicYearId", "semesterId", "classId", "studentId",
 "sickDays", "permissionDays", "alphaDays", "updatedBy"
 ) VALUES (
 p_school_id, v_sem."academicYearId", p_semester_id, p_class_id, v_student.id,
 COALESCE(v_sakit, 0), COALESCE(v_izin, 0), COALESCE(v_alpha, 0), v_uid
 )
 ON CONFLICT ("schoolId", "semesterId", "studentId") DO UPDATE SET
 "classId" = EXCLUDED."classId",
 "sickDays" = EXCLUDED."sickDays",
 "permissionDays" = EXCLUDED."permissionDays",
 "alphaDays" = EXCLUDED."alphaDays",
 "updatedBy" = v_uid,
 "updatedAt" = now();

 v_updated_count := v_updated_count + 1;
 END LOOP;

 RETURN v_updated_count;
END;
$$;

-- ============================================================================
-- 14A. RPC PENANDATANGAN & KONTEKS CETAK RAPORT
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_report_signers(
 p_school_id UUID,
 p_class_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_school RECORD;
 v_ks_teacher RECORD;
 v_wk_teacher RECORD;
 v_principal_name TEXT;
 v_principal_nip TEXT;
 v_principal_nuptk TEXT;
 v_principal_id_label TEXT := NULL;
 v_principal_id_value TEXT := NULL;
 v_principal_sig_url TEXT;
 v_school_stamp_url TEXT;
 v_homeroom_name TEXT := NULL;
 v_homeroom_nip TEXT := NULL;
 v_homeroom_nuptk TEXT := NULL;
 v_homeroom_id_label TEXT := NULL;
 v_homeroom_id_value TEXT := NULL;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF NOT v_is_super AND v_user_school IS DISTINCT FROM p_school_id THEN
 RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki akses ke sekolah ini.';
 END IF;

 SELECT
 "principalName",
 "principalNip",
 "principalSignatureUrl",
 "schoolStampUrl"
 INTO v_school
 FROM public.schools
 WHERE "id" = p_school_id;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Data sekolah tidak ditemukan.';
 END IF;

 SELECT
 t."fullName",
 t."nip",
 t."nuptk"
 INTO v_ks_teacher
 FROM public.teachers t
 LEFT JOIN public.users u ON u."id" = t."userId"
 WHERE t."schoolId" = p_school_id
 AND t."isActive" = true
 AND (
 upper(trim(COALESCE(u."role", ''))) = 'KEPALA_SEKOLAH'
 OR 'KEPALA_SEKOLAH' = ANY(COALESCE(u."additionalRoles", '{}'::text[]))
 OR 'KEPALA_SEKOLAH' = ANY(public.map_tugas_tambahan_to_roles(t."tugasTambahan"))
 OR lower(trim(COALESCE(t."position", ''))) ~ '(^|[,;/|]\s*)(plt\.?\s+|plh\.?\s+)?kepala\s+sekolah(\s*[,;/|]|$)'
 )
 ORDER BY
 CASE
 WHEN upper(trim(COALESCE(u."role", ''))) = 'KEPALA_SEKOLAH' THEN 1
 WHEN 'KEPALA_SEKOLAH' = ANY(COALESCE(u."additionalRoles", '{}'::text[])) THEN 2
 WHEN 'KEPALA_SEKOLAH' = ANY(public.map_tugas_tambahan_to_roles(t."tugasTambahan")) THEN 3
 ELSE 4
 END ASC,
 (t."userId" IS NOT NULL) DESC,
 t."updatedAt" DESC
 LIMIT 1;

 v_principal_name := COALESCE(
 NULLIF(trim(COALESCE(v_ks_teacher."fullName", '')), ''),
 NULLIF(trim(COALESCE(v_school."principalName", '')), '')
 );
 v_principal_nip := COALESCE(
 NULLIF(trim(COALESCE(v_ks_teacher."nip", '')), ''),
 NULLIF(trim(COALESCE(v_school."principalNip", '')), '')
 );
 v_principal_nuptk := NULLIF(trim(COALESCE(v_ks_teacher."nuptk", '')), '');

 IF v_principal_nip IS NOT NULL THEN
 v_principal_id_label := 'NIP';
 v_principal_id_value := v_principal_nip;
 ELSIF v_principal_nuptk IS NOT NULL THEN
 v_principal_id_label := 'NUPTK';
 v_principal_id_value := v_principal_nuptk;
 END IF;

 v_principal_sig_url := NULLIF(trim(COALESCE(v_school."principalSignatureUrl", '')), '');
 v_school_stamp_url := NULLIF(trim(COALESCE(v_school."schoolStampUrl", '')), '');

 IF p_class_id IS NOT NULL THEN
 SELECT
 t."fullName",
 t."nip",
 t."nuptk"
 INTO v_wk_teacher
 FROM public.classes c
 JOIN public.teachers t
 ON t."id" = c."homeroomTeacherId"
 AND t."schoolId" = c."schoolId"
 WHERE c."id" = p_class_id
 AND c."schoolId" = p_school_id
 LIMIT 1;

 IF FOUND THEN
 v_homeroom_name := NULLIF(trim(COALESCE(v_wk_teacher."fullName", '')), '');
 v_homeroom_nip := NULLIF(trim(COALESCE(v_wk_teacher."nip", '')), '');
 v_homeroom_nuptk := NULLIF(trim(COALESCE(v_wk_teacher."nuptk", '')), '');

 IF v_homeroom_nip IS NOT NULL THEN
 v_homeroom_id_label := 'NIP';
 v_homeroom_id_value := v_homeroom_nip;
 ELSIF v_homeroom_nuptk IS NOT NULL THEN
 v_homeroom_id_label := 'NUPTK';
 v_homeroom_id_value := v_homeroom_nuptk;
 END IF;
 END IF;
 END IF;

 RETURN jsonb_build_object(
 'principal', jsonb_build_object(
 'fullName', v_principal_name,
 'nip', v_principal_nip,
 'nuptk', v_principal_nuptk,
 'identityLabel', v_principal_id_label,
 'identityNumber', v_principal_id_value,
 'signatureUrl', v_principal_sig_url,
 'stampUrl', v_school_stamp_url
 ),
 'homeroomTeacher', jsonb_build_object(
 'fullName', v_homeroom_name,
 'nip', v_homeroom_nip,
 'nuptk', v_homeroom_nuptk,
 'identityLabel', v_homeroom_id_label,
 'identityNumber', v_homeroom_id_value
 )
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_semester_report_dates(
 p_school_id UUID,
 p_semester_id UUID,
 p_sts_report_date DATE DEFAULT NULL,
 p_sas_report_date DATE DEFAULT NULL,
 p_report_city TEXT DEFAULT NULL,
 p_apply_to_all_classes BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 v_sem RECORD;
 v_clean_city TEXT := NULLIF(trim(COALESCE(p_report_city, '')), '');
 v_updated_classes INTEGER := 0;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF NOT v_is_super THEN
 IF v_user_school IS DISTINCT FROM p_school_id
 OR NOT (v_roles && ARRAY['SUPER_ADMIN', 'ADMIN']::text[])
 THEN
 RAISE EXCEPTION 'Akses ditolak: Hanya Admin Sekolah atau Super Admin yang berwenang mengatur kota dan tanggal cetak raport.';
 END IF;
 END IF;

 SELECT "id", "academicYearId"
 INTO v_sem
 FROM public.semesters
 WHERE "id" = p_semester_id
 AND "schoolId" = p_school_id
 FOR UPDATE;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Data semester tidak ditemukan pada sekolah ini.';
 END IF;

 UPDATE public.semesters
 SET "stsReportDate" = p_sts_report_date,
 "sasReportDate" = p_sas_report_date,
 "updatedAt" = now()
 WHERE "id" = p_semester_id
 AND "schoolId" = p_school_id;

 IF p_report_city IS NOT NULL THEN
 PERFORM set_config('erp.bypass_school_guard', 'on', true);

 UPDATE public.schools
 SET "reportCity" = v_clean_city,
 "updatedAt" = now()
 WHERE "id" = p_school_id;

 PERFORM set_config('erp.bypass_school_guard', 'off', true);
 END IF;

 IF COALESCE(p_apply_to_all_classes, true) THEN
 UPDATE public.classes
 SET "stsReportDate" = p_sts_report_date,
 "sasReportDate" = p_sas_report_date,
 "updatedAt" = now()
 WHERE "schoolId" = p_school_id
 AND "academicYearId" = v_sem."academicYearId";

 GET DIAGNOSTICS v_updated_classes = ROW_COUNT;
 END IF;

 INSERT INTO public.audit_logs (
 "userId", "schoolId", "action", "module", "entityType", "entityId", "newValues"
 )
 VALUES (
 v_uid, p_school_id, 'UPDATE_REPORT_PRINT_DATES', 'AKADEMIK', 'SEMESTER', p_semester_id::text,
 jsonb_build_object(
 'stsReportDate', p_sts_report_date,
 'sasReportDate', p_sas_report_date,
 'reportCity', v_clean_city,
 'updatedClassesCount', v_updated_classes
 )
 );

 RETURN jsonb_build_object(
 'success', true,
 'semesterId', p_semester_id,
 'stsReportDate', p_sts_report_date,
 'sasReportDate', p_sas_report_date,
 'reportCity', v_clean_city,
 'updatedClassesCount', v_updated_classes
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_report_print_context(
 p_school_id UUID,
 p_semester_id UUID DEFAULT NULL,
 p_class_id UUID DEFAULT NULL,
 p_student_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_school RECORD;
 v_sem RECORD;
 v_cls RECORD;
 v_note RECORD;
 v_signers JSONB;
 v_effective_city TEXT;
 v_effective_sts_date DATE;
 v_effective_sas_date DATE;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF NOT v_is_super AND v_user_school IS DISTINCT FROM p_school_id THEN
 RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki akses ke sekolah ini.';
 END IF;

 SELECT
 "id",
 "name",
 "city",
 "reportCity",
 "address"
 INTO v_school
 FROM public.schools
 WHERE "id" = p_school_id;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Data sekolah tidak ditemukan.';
 END IF;

 v_effective_city := COALESCE(
 NULLIF(trim(COALESCE(v_school."reportCity", '')), ''),
 NULLIF(regexp_replace(trim(COALESCE(v_school."city", '')), '^(Kab\.|Kabupaten|Kota)\s+', '', 'i'), ''),
 'Tempat'
 );

 IF p_semester_id IS NOT NULL THEN
 SELECT "id", "academicYearId", "type", "startDate", "endDate", "stsReportDate", "sasReportDate"
 INTO v_sem
 FROM public.semesters
 WHERE "id" = p_semester_id
 AND "schoolId" = p_school_id;
 ELSE
 SELECT "id", "academicYearId", "type", "startDate", "endDate", "stsReportDate", "sasReportDate"
 INTO v_sem
 FROM public.semesters
 WHERE "schoolId" = p_school_id
 AND "isActive" = true
 LIMIT 1;
 END IF;

 IF p_class_id IS NOT NULL THEN
 SELECT "id", "name", "stsReportDate", "sasReportDate"
 INTO v_cls
 FROM public.classes
 WHERE "id" = p_class_id
 AND "schoolId" = p_school_id;
 END IF;

 IF p_student_id IS NOT NULL AND v_sem."id" IS NOT NULL THEN
 SELECT "reportDateSts", "reportDateSas"
 INTO v_note
 FROM public.student_report_notes
 WHERE "schoolId" = p_school_id
 AND "semesterId" = v_sem."id"
 AND "studentId" = p_student_id
 LIMIT 1;
 END IF;

 v_effective_sts_date := COALESCE(
 v_note."reportDateSts",
 v_cls."stsReportDate",
 v_sem."stsReportDate",
 CURRENT_DATE
 );

 v_effective_sas_date := COALESCE(
 v_note."reportDateSas",
 v_cls."sasReportDate",
 v_sem."sasReportDate",
 v_sem."endDate",
 CURRENT_DATE
 );

 v_signers := public.get_report_signers(p_school_id, p_class_id);

 RETURN jsonb_build_object(
 'reportCity', v_effective_city,
 'rawReportCity', v_school."reportCity",
 'schoolCity', v_school."city",
 'semesterId', v_sem."id",
 'semesterType', v_sem."type",
 'semesterStsDate', v_sem."stsReportDate",
 'semesterSasDate', v_sem."sasReportDate",
 'classStsDate', v_cls."stsReportDate",
 'classSasDate', v_cls."sasReportDate",
 'effectiveStsDate', v_effective_sts_date,
 'effectiveSasDate', v_effective_sas_date,
 'signers', v_signers
 );
END;
$$;

-- Manajemen Foto PTK & Audit Keamanan
CREATE OR REPLACE FUNCTION public.update_own_teacher_photo(
 p_teacher_id UUID,
 p_new_photo_url TEXT
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_roles TEXT[] := public.get_user_all_roles();
 v_teacher RECORD;
 v_old_url TEXT;
 v_old_path TEXT;
 v_new_url TEXT := NULLIF(trim(COALESCE(p_new_photo_url, '')), '');
 v_retention_days INTEGER := 365;
 v_history_id UUID;
 v_marker CONSTANT TEXT := '/storage/v1/object/public/teacher-photos/';
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi tidak valid. Silakan login kembali.';
 END IF;

 SELECT * INTO v_teacher FROM public.teachers WHERE "id" = p_teacher_id FOR UPDATE;
 IF NOT FOUND THEN
 RAISE EXCEPTION 'Data profil PTK tidak ditemukan.';
 END IF;

 IF NOT v_is_super THEN
 IF v_teacher."schoolId" IS DISTINCT FROM public.get_user_school_id() THEN
 RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki akses ke data sekolah ini.';
 END IF;

 IF v_teacher."userId" IS DISTINCT FROM v_uid
 AND NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[])
 THEN
 RAISE EXCEPTION 'Anda hanya diizinkan memperbarui foto profil Anda sendiri.';
 END IF;
 END IF;

 v_old_url := NULLIF(trim(COALESCE(v_teacher."photoUrl", '')), '');

 IF v_old_url IS NOT NULL AND v_old_url IS DISTINCT FROM v_new_url THEN
 IF position(v_marker IN v_old_url) > 0 THEN
 v_old_path := split_part(split_part(v_old_url, v_marker, 2), '?', 1);

 SELECT LEAST(3650, GREATEST(1, COALESCE(NULLIF(s."settings"->>'teacherPhotoRetentionDays', '')::INTEGER, 365)))
 INTO v_retention_days
 FROM public.schools s
 WHERE s."id" = v_teacher."schoolId";

 IF v_old_path IS NOT NULL AND trim(v_old_path) <> '' THEN
 INSERT INTO public.teacher_photo_history (
 "schoolId", "teacherId", "photoUrl", "storagePath", "replacedBy", "replacedAt", "expiresAt"
 ) VALUES (
 v_teacher."schoolId",
 v_teacher."id",
 v_old_url,
 v_old_path,
 v_uid,
 now(),
 now() + make_interval(days => COALESCE(v_retention_days, 365))
 )
 RETURNING "id" INTO v_history_id;
 END IF;
 END IF;
 END IF;

 UPDATE public.teachers
 SET "photoUrl" = v_new_url,
 "updatedAt" = now()
 WHERE "id" = p_teacher_id;

 RETURN jsonb_build_object(
 'success', true,
 'teacherId', p_teacher_id,
 'photoUrl', v_new_url,
 'archivedHistoryId', v_history_id,
 'retentionDays', v_retention_days
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_teacher_photo_retention_days(
 p_school_id UUID,
 p_days INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_days INTEGER := COALESCE(p_days, 365);
BEGIN
 IF NOT public.is_super_admin() THEN
 RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin yang dapat mengatur masa retensi riwayat foto PTK.';
 END IF;

 IF v_days < 1 OR v_days > 3650 THEN
 RAISE EXCEPTION 'Masa retensi harus berada di antara 1 hingga 3650 hari (10 tahun).';
 END IF;

 IF NOT EXISTS (SELECT 1 FROM public.schools WHERE "id" = p_school_id) THEN
 RAISE EXCEPTION 'Data sekolah tidak ditemukan.';
 END IF;

 PERFORM set_config('erp.bypass_school_guard', 'on', true);

 UPDATE public.schools
 SET "settings" = COALESCE("settings", '{}'::jsonb) || jsonb_build_object('teacherPhotoRetentionDays', v_days),
 "updatedAt" = now()
 WHERE "id" = p_school_id;

 PERFORM set_config('erp.bypass_school_guard', 'off', true);

 RETURN jsonb_build_object(
 'success', true,
 'schoolId', p_school_id,
 'teacherPhotoRetentionDays', v_days
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_user_login_activity(
 p_ip_address TEXT DEFAULT NULL,
 p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_user RECORD;
 v_ip TEXT;
 v_ua TEXT;
 v_now TIMESTAMPTZ := now();
BEGIN
 IF v_uid IS NULL THEN
 RETURN jsonb_build_object('success', false, 'reason', 'UNAUTHENTICATED');
 END IF;

 SELECT "id", "schoolId", "email", "fullName", "role", "lastLogin", "isFirstLogin"
 INTO v_user
 FROM public.users
 WHERE "id" = v_uid
 FOR UPDATE;

 IF NOT FOUND THEN
 RETURN jsonb_build_object('success', false, 'reason', 'USER_NOT_FOUND');
 END IF;

 v_ip := COALESCE(
 NULLIF(trim(COALESCE(p_ip_address, '')), ''),
 public.extract_request_ip(),
 'Tidak terdeteksi'
 );
 v_ua := COALESCE(
 NULLIF(trim(COALESCE(p_user_agent, '')), ''),
 public.extract_request_user_agent(),
 'Browser / Perangkat Tidak Dikenal'
 );

 PERFORM set_config('erp.bypass_audit_guard', 'on', true);

 UPDATE public.users
 SET
 "lastLogin" = v_now,
 "isFirstLogin" = false,
 "updatedAt" = v_now
 WHERE "id" = v_uid;

 INSERT INTO public.user_security_profiles (
 "userId", "lastLoginIp", "lastLoginUserAgent", "updatedAt"
 )
 VALUES (
 v_uid, v_ip, v_ua, v_now
 )
 ON CONFLICT ("userId") DO UPDATE SET
 "lastLoginIp" = EXCLUDED."lastLoginIp",
 "lastLoginUserAgent" = EXCLUDED."lastLoginUserAgent",
 "updatedAt" = v_now;

 PERFORM set_config('erp.bypass_audit_guard', 'off', true);

 INSERT INTO public.audit_logs (
 "userId",
 "schoolId",
 "action",
 "module",
 "entityType",
 "entityId",
 "newValues",
 "ipAddress",
 "userAgent",
 "createdAt"
 ) VALUES (
 v_uid,
 v_user."schoolId",
 'LOGIN',
 'AUTH',
 'USER',
 v_uid::text,
 jsonb_build_object(
 'email', v_user."email",
 'role', v_user."role",
 'loginAt', v_now,
 'isFirstLogin', v_user."isFirstLogin"
 ),
 v_ip,
 v_ua,
 v_now
 );

 RETURN jsonb_build_object(
 'success', true,
 'lastLogin', v_now,
 'lastLoginIp', v_ip
 );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_password_change_activity(
 p_target_user_id UUID DEFAULT NULL,
 p_method TEXT DEFAULT 'SELF_SERVICE',
 p_ip_address TEXT DEFAULT NULL,
 p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_actor_id UUID := auth.uid();
 v_target_id UUID := COALESCE(p_target_user_id, auth.uid());
 v_actor_roles TEXT[];
 v_target RECORD;
 v_ip TEXT;
 v_ua TEXT;
 v_now TIMESTAMPTZ := now();
 v_clean_method TEXT := upper(trim(COALESCE(p_method, 'SELF_SERVICE')));
BEGIN
 IF v_actor_id IS NULL THEN
 RAISE EXCEPTION 'Sesi login tidak valid.';
 END IF;

 v_actor_roles := public.get_user_all_roles();

 IF v_target_id <> v_actor_id THEN
 IF NOT (v_actor_roles && ARRAY['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[]) THEN
 RAISE EXCEPTION 'Anda tidak memiliki hak untuk mencatat perubahan password akun lain.';
 END IF;
 END IF;

 SELECT "id", "schoolId", "email", "fullName", "role", "passwordChangeCount"
 INTO v_target
 FROM public.users
 WHERE "id" = v_target_id
 FOR UPDATE;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Data akun target tidak ditemukan.';
 END IF;

 IF v_target_id <> v_actor_id AND NOT ('SUPER_ADMIN' = ANY(v_actor_roles)) THEN
 IF v_target."schoolId" IS DISTINCT FROM public.get_user_school_id() THEN
 RAISE EXCEPTION 'Akses ditolak: Akun target berasal dari sekolah lain.';
 END IF;
 END IF;

 v_ip := COALESCE(
 NULLIF(trim(COALESCE(p_ip_address, '')), ''),
 public.extract_request_ip(),
 'Tidak terdeteksi'
 );
 v_ua := COALESCE(
 NULLIF(trim(COALESCE(p_user_agent, '')), ''),
 public.extract_request_user_agent(),
 'Browser / Perangkat Tidak Dikenal'
 );

 PERFORM set_config('erp.bypass_audit_guard', 'on', true);

 UPDATE public.users
 SET
 "passwordChangedAt" = v_now,
 "passwordChangeCount" = COALESCE("passwordChangeCount", 0) + 1,
 "isFirstLogin" = false,
 "updatedAt" = v_now
 WHERE "id" = v_target_id;

 INSERT INTO public.user_security_profiles (
 "userId", "passwordChangedIp", "updatedAt"
 )
 VALUES (
 v_target_id, v_ip, v_now
 )
 ON CONFLICT ("userId") DO UPDATE SET
 "passwordChangedIp" = EXCLUDED."passwordChangedIp",
 "updatedAt" = v_now;

 PERFORM set_config('erp.bypass_audit_guard', 'off', true);

 INSERT INTO public.audit_logs (
 "userId",
 "schoolId",
 "action",
 "module",
 "entityType",
 "entityId",
 "newValues",
 "ipAddress",
 "userAgent",
 "createdAt"
 ) VALUES (
 v_actor_id,
 v_target."schoolId",
 CASE WHEN v_target_id = v_actor_id THEN 'CHANGE_PASSWORD' ELSE 'ADMIN_RESET_PASSWORD' END,
 'AUTH',
 'USER',
 v_target_id::text,
 jsonb_build_object(
 'targetUserId', v_target_id,
 'targetEmail', v_target."email",
 'targetFullName', v_target."fullName",
 'method', v_clean_method,
 'changedAt', v_now
 ),
 v_ip,
 v_ua,
 v_now
 );

 RETURN jsonb_build_object(
 'success', true,
 'targetUserId', v_target_id,
 'passwordChangedAt', v_now
 );
END;
$$;

-- Audit Keamanan Terpisah: PTK/Staf vs Siswa/Wali
CREATE OR REPLACE FUNCTION public.get_teacher_security_audit_list(
 p_school_id UUID DEFAULT NULL,
 p_search TEXT DEFAULT NULL,
 p_account_group TEXT DEFAULT 'ALL'
)
RETURNS TABLE (
 "userId" UUID,
 "teacherId" UUID,
 "schoolId" UUID,
 "schoolName" TEXT,
 "fullName" TEXT,
 "email" TEXT,
 "role" TEXT,
 "additionalRoles" TEXT[],
 "position" TEXT,
 "nip" TEXT,
 "nuptk" TEXT,
 "isActive" BOOLEAN,
 "isFirstLogin" BOOLEAN,
 "lastLogin" TIMESTAMPTZ,
 "lastLoginIp" TEXT,
 "lastLoginUserAgent" TEXT,
 "passwordChangedAt" TIMESTAMPTZ,
 "passwordChangeCount" INTEGER,
 "passwordChangedIp" TEXT,
 "createdAt" TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 v_target_school UUID;
 v_clean_search TEXT := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
 v_group TEXT := upper(trim(COALESCE(p_account_group, 'ALL')));
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF v_is_super THEN
 v_target_school := p_school_id;
 ELSE
 IF NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
 RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat melihat audit keamanan PTK.';
 END IF;
 v_target_school := v_user_school;
 IF v_target_school IS NULL THEN
 RETURN;
 END IF;
 IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
 RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
 END IF;
 END IF;

 RETURN QUERY
 SELECT
 u."id" AS "userId",
 t."id" AS "teacherId",
 u."schoolId",
 s."name" AS "schoolName",
 COALESCE(t."fullName", u."fullName") AS "fullName",
 u."email",
 u."role",
 u."additionalRoles",
 t."position",
 t."nip",
 t."nuptk",
 u."isActive",
 u."isFirstLogin",
 u."lastLogin",
 sp."lastLoginIp",
 sp."lastLoginUserAgent",
 u."passwordChangedAt",
 u."passwordChangeCount",
 sp."passwordChangedIp",
 u."createdAt"
 FROM public.users u
 LEFT JOIN public.teachers t ON t."userId" = u."id"
 LEFT JOIN public.schools s ON s."id" = u."schoolId"
 LEFT JOIN public.user_security_profiles sp ON sp."userId" = u."id"
 WHERE u."role" NOT IN ('SISWA', 'ORANG_TUA')
 AND (v_target_school IS NULL OR u."schoolId" = v_target_school)
 AND (
 v_group = 'ALL'
 OR (v_group = 'PTK' AND t."id" IS NOT NULL)
 OR (v_group = 'STAFF_ADMIN' AND t."id" IS NULL)
 )
 AND (
 v_clean_search IS NULL
 OR lower(COALESCE(t."fullName", u."fullName", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(u."email", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(t."nip", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(t."nuptk", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(s."name", '')) LIKE '%' || v_clean_search || '%'
 )
 ORDER BY
 u."lastLogin" DESC NULLS LAST,
 COALESCE(t."fullName", u."fullName") ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_student_parent_security_audit_list(
 p_school_id UUID DEFAULT NULL,
 p_search TEXT DEFAULT NULL,
 p_role_filter TEXT DEFAULT 'ALL'
)
RETURNS TABLE (
 "userId" UUID,
 "schoolId" UUID,
 "schoolName" TEXT,
 "fullName" TEXT,
 "email" TEXT,
 "role" TEXT,
 "identityNumber" TEXT,
 "className" TEXT,
 "linkedStudents" TEXT,
 "isActive" BOOLEAN,
 "isFirstLogin" BOOLEAN,
 "lastLogin" TIMESTAMPTZ,
 "lastLoginIp" TEXT,
 "lastLoginUserAgent" TEXT,
 "passwordChangedAt" TIMESTAMPTZ,
 "passwordChangeCount" INTEGER,
 "passwordChangedIp" TEXT,
 "createdAt" TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 v_target_school UUID;
 v_clean_search TEXT := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
 v_role_filter TEXT := upper(trim(COALESCE(p_role_filter, 'ALL')));
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF v_is_super THEN
 v_target_school := p_school_id;
 ELSE
 IF NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
 RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat melihat audit keamanan Siswa/Wali.';
 END IF;
 v_target_school := v_user_school;
 IF v_target_school IS NULL THEN
 RETURN;
 END IF;
 IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
 RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
 END IF;
 END IF;

 RETURN QUERY
 SELECT
 u."id" AS "userId",
 u."schoolId",
 s."name" AS "schoolName",
 u."fullName",
 u."email",
 u."role",
 COALESCE(
 (
 SELECT st."nisn"
 FROM public.user_student_links l
 JOIN public.students st ON st."id" = l."studentId"
 WHERE l."userId" = u."id" AND u."role" = 'SISWA'
 LIMIT 1
 ),
 (
 SELECT p."nik"
 FROM public.user_student_links l
 JOIN public.student_parents p ON p."studentId" = l."studentId"
 WHERE l."userId" = u."id" AND u."role" = 'ORANG_TUA'
 AND p."nik" IS NOT NULL AND trim(p."nik") <> ''
 ORDER BY
 CASE WHEN lower(trim(COALESCE(p."email", ''))) = lower(trim(u."email")) THEN 0 ELSE 1 END,
 l."isPrimary" DESC
 LIMIT 1
 )
 ) AS "identityNumber",
 (
 SELECT c."name"
 FROM public.user_student_links l
 JOIN public.students st ON st."id" = l."studentId"
 LEFT JOIN public.classes c ON c."id" = st."classId"
 WHERE l."userId" = u."id" AND u."role" = 'SISWA'
 LIMIT 1
 ) AS "className",
 (
 SELECT string_agg(
 st."fullName" || COALESCE(' (' || c."name" || ')', ''),
 ', ' ORDER BY l."isPrimary" DESC, st."fullName" ASC
 )
 FROM public.user_student_links l
 JOIN public.students st ON st."id" = l."studentId"
 LEFT JOIN public.classes c ON c."id" = st."classId"
 WHERE l."userId" = u."id"
 ) AS "linkedStudents",
 u."isActive",
 u."isFirstLogin",
 u."lastLogin",
 sp."lastLoginIp",
 sp."lastLoginUserAgent",
 u."passwordChangedAt",
 u."passwordChangeCount",
 sp."passwordChangedIp",
 u."createdAt"
 FROM public.users u
 LEFT JOIN public.schools s ON s."id" = u."schoolId"
 LEFT JOIN public.user_security_profiles sp ON sp."userId" = u."id"
 WHERE u."role" IN ('SISWA', 'ORANG_TUA')
 AND (v_target_school IS NULL OR u."schoolId" = v_target_school)
 AND (
 v_role_filter = 'ALL'
 OR u."role" = v_role_filter
 )
 AND (
 v_clean_search IS NULL
 OR lower(COALESCE(u."fullName", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(u."email", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(s."name", '')) LIKE '%' || v_clean_search || '%'
 OR EXISTS (
 SELECT 1
 FROM public.user_student_links l2
 JOIN public.students st2 ON st2."id" = l2."studentId"
 LEFT JOIN public.classes c2 ON c2."id" = st2."classId"
 WHERE l2."userId" = u."id"
 AND (
 lower(COALESCE(st2."fullName", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(st2."nisn", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(st2."nis", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(c2."name", '')) LIKE '%' || v_clean_search || '%'
 )
 )
 )
 ORDER BY
 u."lastLogin" DESC NULLS LAST,
 u."fullName" ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_security_audit_logs(
 p_school_id UUID DEFAULT NULL,
 p_user_id UUID DEFAULT NULL,
 p_limit INTEGER DEFAULT 100,
 p_action TEXT DEFAULT NULL,
 p_search TEXT DEFAULT NULL,
 p_audience TEXT DEFAULT 'ALL'
)
RETURNS TABLE (
 "id" UUID,
 "userId" UUID,
 "actorName" TEXT,
 "actorEmail" TEXT,
 "actorRole" TEXT,
 "schoolId" UUID,
 "schoolName" TEXT,
 "action" TEXT,
 "entityId" TEXT,
 "newValues" JSONB,
 "ipAddress" TEXT,
 "userAgent" TEXT,
 "createdAt" TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 v_target_school UUID;
 v_safe_limit INTEGER := LEAST(500, GREATEST(10, COALESCE(p_limit, 100)));
 v_clean_action TEXT := NULLIF(upper(trim(COALESCE(p_action, ''))), '');
 v_clean_search TEXT := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
 v_clean_audience TEXT := upper(trim(COALESCE(p_audience, 'ALL')));
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF v_is_super THEN
 v_target_school := p_school_id;
 ELSE
 IF NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
 RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat melihat log audit.';
 END IF;
 v_target_school := v_user_school;
 IF v_target_school IS NULL THEN
 RETURN;
 END IF;
 IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
 RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
 END IF;
 END IF;

 RETURN QUERY
 SELECT
 l."id",
 l."userId",
 COALESCE(u."fullName", l."newValues"->>'targetFullName', 'Sistem') AS "actorName",
 COALESCE(u."email", l."newValues"->>'targetEmail', '-') AS "actorEmail",
 COALESCE(u."role", '-') AS "actorRole",
 l."schoolId",
 s."name" AS "schoolName",
 l."action",
 l."entityId",
 l."newValues",
 l."ipAddress",
 l."userAgent",
 l."createdAt"
 FROM public.audit_logs l
 LEFT JOIN public.users u ON u."id" = l."userId"
 LEFT JOIN public.schools s ON s."id" = l."schoolId"
 WHERE l."action" IN ('LOGIN', 'CHANGE_PASSWORD', 'ADMIN_RESET_PASSWORD')
 AND (v_target_school IS NULL OR l."schoolId" = v_target_school)
 AND (
 p_user_id IS NULL
 OR l."userId" = p_user_id
 OR l."entityId" = p_user_id::text
 )
 AND (
 v_clean_action IS NULL
 OR l."action" = v_clean_action
 )
 AND (
 v_clean_audience = 'ALL'
 OR (v_clean_audience = 'STAFF' AND COALESCE(u."role", '') NOT IN ('SISWA', 'ORANG_TUA'))
 OR (v_clean_audience = 'STUDENT_PARENT' AND COALESCE(u."role", '') IN ('SISWA', 'ORANG_TUA'))
 )
 AND (
 v_clean_search IS NULL
 OR lower(COALESCE(u."fullName", l."newValues"->>'targetFullName', '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(u."email", l."newValues"->>'targetEmail', '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(l."ipAddress", '')) LIKE '%' || v_clean_search || '%'
 OR lower(COALESCE(s."name", '')) LIKE '%' || v_clean_search || '%'
 )
 ORDER BY l."createdAt" DESC
 LIMIT v_safe_limit;
END;
$$;

CREATE OR REPLACE FUNCTION public.deduplicate_parent_accounts()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
 v_uid UUID := auth.uid();
 v_is_super BOOLEAN := public.is_super_admin();
 v_user_school UUID := public.get_user_school_id();
 v_roles TEXT[] := public.get_user_all_roles();
 rec RECORD;
 dup_user RECORD;
 v_merged_users INTEGER := 0;
 v_moved_links INTEGER := 0;
 v_temp_count INTEGER := 0;
BEGIN
 IF v_uid IS NULL OR NOT public.is_user_active() THEN
 RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
 END IF;

 IF NOT v_is_super AND NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
 RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat menggabungkan duplikat akun wali.';
 END IF;

 FOR rec IN
 SELECT
 "schoolId",
 lower(trim("email")) AS norm_email,
 (ARRAY_AGG("id" ORDER BY "isActive" DESC, "lastLogin" DESC NULLS LAST, "createdAt" ASC))[1] AS master_user_id,
 ARRAY_AGG("id" ORDER BY "isActive" DESC, "lastLogin" DESC NULLS LAST, "createdAt" ASC) AS all_user_ids
 FROM public.users
 WHERE "role" = 'ORANG_TUA'
 AND "email" IS NOT NULL
 AND trim("email") <> ''
 AND (v_is_super OR "schoolId" = v_user_school)
 GROUP BY "schoolId", lower(trim("email"))
 HAVING COUNT(*) > 1
 LOOP
 FOR dup_user IN
 SELECT unnest(rec.all_user_ids[2:]) AS dup_id
 LOOP
 UPDATE public.user_student_links
 SET "isPrimary" = false
 WHERE "userId" = dup_user.dup_id
 AND "isPrimary" = true
 AND EXISTS (
 SELECT 1 FROM public.user_student_links existing_primary
 WHERE existing_primary."studentId" = public.user_student_links."studentId"
 AND existing_primary."userId" <> dup_user.dup_id
 AND existing_primary."isPrimary" = true
 );

 INSERT INTO public.user_student_links ("schoolId", "userId", "studentId", "relationship", "isPrimary")
 SELECT "schoolId", rec.master_user_id, "studentId", "relationship", "isPrimary"
 FROM public.user_student_links
 WHERE "userId" = dup_user.dup_id
 ON CONFLICT ("userId", "studentId") DO NOTHING;

 GET DIAGNOSTICS v_temp_count = ROW_COUNT;
 v_moved_links := v_moved_links + v_temp_count;

 DELETE FROM public.user_student_links WHERE "userId" = dup_user.dup_id;

 UPDATE public.audit_logs
 SET "userId" = rec.master_user_id
 WHERE "userId" = dup_user.dup_id;

 DELETE FROM public.users WHERE "id" = dup_user.dup_id;
 BEGIN
 DELETE FROM auth.users WHERE id = dup_user.dup_id;
 EXCEPTION WHEN OTHERS THEN
 NULL;
 END;

 v_merged_users := v_merged_users + 1;
 END LOOP;
 END LOOP;

 RETURN jsonb_build_object(
 'success', true,
 'mergedDuplicateUsers', v_merged_users,
 'relinkedStudents', v_moved_links
 );
END;
$$;

-- ============================================================================
-- 15. ROW LEVEL SECURITY (RLS) & POLICIES LENGKAP (INITPLAN OPTIMIZED)
-- ============================================================================
DO $rls$
DECLARE
 tbl TEXT;
BEGIN
 FOREACH tbl IN ARRAY ARRAY[
 'schools','academic_years','semesters','users','user_security_profiles',
 'refresh_tokens','audit_logs','teachers','teacher_photo_history','classes',
 'students','student_class_history','user_student_links','student_parents',
 'student_economics','student_achievements','teacher_leave_quotas','teacher_leave_requests',
 'attendances','subjects','schedule_entries','announcements','national_holidays',
 'school_special_events','daily_quotes','school_wa_configs','wa_notification_logs',
 'inventory_items','inventory_transactions','administration_records',
 'scholarship_records','fee_templates','student_bills','payment_transactions',
 'library_books','library_loans','student_grades','student_report_notes'
 ]
 LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
 END LOOP;
END $rls$;

DO $pol$
DECLARE
 r RECORD;
BEGIN
 FOR r IN
 SELECT schemaname, tablename, policyname
 FROM pg_policies
 WHERE schemaname = 'public'
 AND tablename = ANY (ARRAY['academic_years','administration_records','announcements','attendances','audit_logs','classes','daily_quotes','fee_templates','inventory_items','inventory_transactions','library_books','library_loans','national_holidays','payment_transactions','refresh_tokens','schedule_entries','scholarship_records','school_special_events','school_wa_configs','schools','semesters','student_achievements','student_bills','student_class_history','student_economics','student_grades','student_parents','student_report_notes','students','subjects','teacher_leave_quotas','teacher_leave_requests','teacher_photo_history','teachers','user_security_profiles','user_student_links','users','wa_notification_logs']::text[])
 LOOP
 EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
 END LOOP;
END $pol$;

-- SCHOOLS
CREATE POLICY "schools_select" ON public.schools FOR SELECT TO authenticated
USING (public.is_super_admin() OR "id" = public.get_user_school_id());

CREATE POLICY "schools_insert" ON public.schools FOR INSERT TO authenticated
WITH CHECK (public.is_super_admin());

CREATE POLICY "schools_update" ON public.schools FOR UPDATE TO authenticated
USING (public.is_super_admin() OR ("id" = public.get_user_school_id() AND public.current_user_can_manage_users()))
WITH CHECK (public.is_super_admin() OR ("id" = public.get_user_school_id() AND public.current_user_can_manage_users()));

CREATE POLICY "schools_delete" ON public.schools FOR DELETE TO authenticated
USING (public.is_super_admin());

-- ACADEMIC YEARS & SEMESTERS
CREATE POLICY "academic_years_select" ON public.academic_years FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "academic_years_manage" ON public.academic_years FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users()));

CREATE POLICY "semesters_select" ON public.semesters FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "semesters_manage" ON public.semesters FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users()));

-- USERS & SECURITY PROFILES
CREATE POLICY "users_select" ON public.users FOR SELECT TO authenticated
USING (
 "id" = (SELECT auth.uid())
 OR public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users())
);

CREATE POLICY "users_insert" ON public.users FOR INSERT TO authenticated
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users() AND "role" <> 'SUPER_ADMIN')
);

CREATE POLICY "users_update" ON public.users FOR UPDATE TO authenticated
USING (
 "id" = (SELECT auth.uid())
 OR public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users())
)
WITH CHECK (
 "id" = (SELECT auth.uid())
 OR public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users() AND "role" <> 'SUPER_ADMIN')
);

CREATE POLICY "users_delete" ON public.users FOR DELETE TO authenticated
USING (
 "id" <> (SELECT auth.uid())
 AND (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users() AND "role" <> 'SUPER_ADMIN')
 )
);

CREATE POLICY "user_security_profiles_select" ON public.user_security_profiles FOR SELECT TO authenticated
USING (public.is_super_admin());

-- REFRESH TOKENS & AUDIT LOGS
CREATE POLICY "refresh_tokens_own" ON public.refresh_tokens FOR ALL TO authenticated
USING ("userId" = (SELECT auth.uid()) OR public.is_super_admin())
WITH CHECK ("userId" = (SELECT auth.uid()) OR public.is_super_admin());

CREATE POLICY "audit_logs_select" ON public.audit_logs FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.is_school_admin())
);

CREATE POLICY "audit_logs_insert" ON public.audit_logs FOR INSERT TO authenticated
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND "userId" = (SELECT auth.uid()))
);

-- TEACHERS & PHOTO HISTORY
CREATE POLICY "teachers_select" ON public.teachers FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR "userId" = (SELECT auth.uid())
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
);

CREATE POLICY "teachers_manage" ON public.teachers FOR INSERT TO authenticated
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users()));

CREATE POLICY "teachers_update" ON public.teachers FOR UPDATE TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.current_user_can_manage_users() OR "userId" = (SELECT auth.uid())))
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.current_user_can_manage_users() OR "userId" = (SELECT auth.uid())))
);

CREATE POLICY "teachers_delete" ON public.teachers FOR DELETE TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users()));

CREATE POLICY "teacher_photo_history_select" ON public.teacher_photo_history FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.is_school_admin())
);

CREATE POLICY "teacher_photo_history_delete" ON public.teacher_photo_history FOR DELETE TO authenticated
USING (public.is_super_admin());

-- CLASSES, STUDENTS, HISTORY & LINKS
CREATE POLICY "classes_select" ON public.classes FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "classes_manage" ON public.classes FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()));

CREATE POLICY "students_select" ON public.students FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = students."id" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "students_manage" ON public.students FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()));

CREATE POLICY "student_class_history_select" ON public.student_class_history FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = student_class_history."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "student_class_history_manage" ON public.student_class_history FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()));

CREATE POLICY "user_student_links_select" ON public.user_student_links FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR "userId" = (SELECT auth.uid())
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
);

CREATE POLICY "user_student_links_manage" ON public.user_student_links FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()));

CREATE POLICY "student_parents_select" ON public.student_parents FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = student_parents."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "student_parents_manage" ON public.student_parents FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()));

CREATE POLICY "student_economics_select" ON public.student_economics FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = student_economics."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "student_economics_manage" ON public.student_economics FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()));

CREATE POLICY "student_achievements_select" ON public.student_achievements FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = student_achievements."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "student_achievements_manage" ON public.student_achievements FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()));

-- CUTI RESMI PEGAWAI / GURU
CREATE POLICY "teacher_leave_quotas_select" ON public.teacher_leave_quotas FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 public.is_school_admin()
 OR public.current_user_can_manage_administration()
 OR EXISTS (
 SELECT 1 FROM public.teachers t
 WHERE t."id" = "teacherId" AND t."userId" = (SELECT auth.uid())
 )
 )
 )
);

CREATE POLICY "teacher_leave_quotas_manage" ON public.teacher_leave_quotas FOR ALL TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
);

CREATE POLICY "teacher_leave_requests_select" ON public.teacher_leave_requests FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 public.is_school_admin()
 OR public.current_user_can_manage_administration()
 OR "createdBy" = (SELECT auth.uid())
 OR EXISTS (
 SELECT 1 FROM public.teachers t
 WHERE t."id" IN ("teacherId", "substituteTeacherId")
 AND t."userId" = (SELECT auth.uid())
 )
 )
 )
);

CREATE POLICY "teacher_leave_requests_insert" ON public.teacher_leave_requests FOR INSERT TO authenticated
WITH CHECK (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 public.is_school_admin()
 OR public.current_user_can_manage_administration()
 OR EXISTS (
 SELECT 1 FROM public.teachers t
 WHERE t."id" = "teacherId" AND t."userId" = (SELECT auth.uid())
 )
 )
 )
);

CREATE POLICY "teacher_leave_requests_update" ON public.teacher_leave_requests FOR UPDATE TO authenticated
USING (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 public.is_school_admin()
 OR public.current_user_can_manage_administration()
 OR (
 "status" = 'PENDING'
 AND (
 "createdBy" = (SELECT auth.uid())
 OR EXISTS (
 SELECT 1 FROM public.teachers t
 WHERE t."id" = "teacherId" AND t."userId" = (SELECT auth.uid())
 )
 )
 )
 )
 )
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id())
);

CREATE POLICY "teacher_leave_requests_delete" ON public.teacher_leave_requests FOR DELETE TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.is_school_admin())
);

-- ATTENDANCES
CREATE POLICY "attendances_select" ON public.attendances FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 public.is_school_admin()
 OR public.current_user_can_manage_administration()
 OR ("type" = 'SISWA' AND public.current_user_can_manage_student_attendance())
 OR ("type" = 'GURU' AND EXISTS (
 SELECT 1 FROM public.teachers t WHERE t."id" = attendances."teacherId" AND t."userId" = (SELECT auth.uid())
 ))
 OR ("type" = 'SISWA' AND EXISTS (
 SELECT 1 FROM public.user_student_links l WHERE l."studentId" = attendances."studentId" AND l."userId" = (SELECT auth.uid())
 ))
 )
 )
);

CREATE POLICY "attendances_insert" ON public.attendances FOR INSERT TO authenticated
WITH CHECK (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 ("type" = 'SISWA' AND public.current_user_can_manage_student_attendance())
 OR ("type" = 'GURU' AND (
 public.is_school_admin()
 OR public.current_user_can_manage_administration()
 OR EXISTS (
 SELECT 1 FROM public.teachers t WHERE t."id" = "teacherId" AND t."userId" = (SELECT auth.uid())
 )
 ))
 )
 )
);

CREATE POLICY "attendances_update" ON public.attendances FOR UPDATE TO authenticated
USING (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 ("type" = 'SISWA' AND public.current_user_can_manage_student_attendance())
 OR ("type" = 'GURU' AND (
 public.is_school_admin()
 OR public.current_user_can_manage_administration()
 OR (
 "approvalStatus" = 'PENDING'
 AND EXISTS (
 SELECT 1 FROM public.teachers t WHERE t."id" = "teacherId" AND t."userId" = (SELECT auth.uid())
 )
 )
 ))
 )
 )
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id())
);

CREATE POLICY "attendances_delete" ON public.attendances FOR DELETE TO authenticated
USING (
 public.is_super_admin()
 OR (
 "schoolId" = public.get_user_school_id()
 AND (
 ("type" = 'SISWA' AND public.current_user_can_manage_student_attendance())
 OR ("type" = 'GURU' AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
 )
 )
);

-- SUBJECTS, SCHEDULE, ANNOUNCEMENTS, HOLIDAYS, EVENTS, QUOTES
CREATE POLICY "subjects_select" ON public.subjects FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "subjects_manage" ON public.subjects FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()));

CREATE POLICY "schedule_select" ON public.schedule_entries FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "schedule_manage" ON public.schedule_entries FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()));

CREATE POLICY "announcements_select" ON public.announcements FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "announcements_manage" ON public.announcements FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_administration()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_administration()));

CREATE POLICY "national_holidays_select" ON public.national_holidays FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" IS NULL OR "schoolId" = public.get_user_school_id());

CREATE POLICY "national_holidays_manage" ON public.national_holidays FOR ALL TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
);

CREATE POLICY "school_special_events_select" ON public.school_special_events FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "school_special_events_manage" ON public.school_special_events FOR ALL TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
);

CREATE POLICY "daily_quotes_select" ON public.daily_quotes FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" IS NULL OR "schoolId" = public.get_user_school_id());

CREATE POLICY "daily_quotes_manage" ON public.daily_quotes FOR ALL TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
);

-- WHATSAPP GATEWAY & LOGS
CREATE POLICY "school_wa_configs_select" ON public.school_wa_configs FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
);

CREATE POLICY "school_wa_configs_manage" ON public.school_wa_configs FOR ALL TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
)
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND (public.is_school_admin() OR public.current_user_can_manage_administration()))
);

CREATE POLICY "wa_notification_logs_select" ON public.wa_notification_logs FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
);

CREATE POLICY "wa_notification_logs_insert" ON public.wa_notification_logs FOR INSERT TO authenticated
WITH CHECK (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
);

-- INVENTORY, ADMINISTRATION & SCHOLARSHIPS
CREATE POLICY "inventory_items_select" ON public.inventory_items FOR SELECT TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student()));

CREATE POLICY "inventory_items_manage" ON public.inventory_items FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_inventory()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_inventory()));

CREATE POLICY "inventory_transactions_select" ON public.inventory_transactions FOR SELECT TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student()));

CREATE POLICY "inventory_transactions_manage" ON public.inventory_transactions FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_inventory()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_inventory()));

CREATE POLICY "administration_records_select" ON public.administration_records FOR SELECT TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student()));

CREATE POLICY "administration_records_manage" ON public.administration_records FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_administration()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_administration()));

CREATE POLICY "scholarship_records_select" ON public.scholarship_records FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = scholarship_records."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "scholarship_records_manage" ON public.scholarship_records FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_students()));

-- FINANCE
CREATE POLICY "fee_templates_select" ON public.fee_templates FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "fee_templates_manage" ON public.fee_templates FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance()));

CREATE POLICY "student_bills_select" ON public.student_bills FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = student_bills."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "student_bills_manage" ON public.student_bills FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance()));

CREATE POLICY "payment_transactions_select" ON public.payment_transactions FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = payment_transactions."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "payment_transactions_manage" ON public.payment_transactions FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_finance()));

-- LIBRARY
CREATE POLICY "library_books_select" ON public.library_books FOR SELECT TO authenticated
USING (public.is_super_admin() OR "schoolId" = public.get_user_school_id());

CREATE POLICY "library_books_manage" ON public.library_books FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_library()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_library()));

CREATE POLICY "library_loans_select" ON public.library_loans FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = library_loans."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "library_loans_manage" ON public.library_loans FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_library()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_library()));

-- GRADES & REPORT NOTES
CREATE POLICY "student_grades_select" ON public.student_grades FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = student_grades."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "student_grades_manage" ON public.student_grades FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()));

CREATE POLICY "student_report_notes_select" ON public.student_report_notes FOR SELECT TO authenticated
USING (
 public.is_super_admin()
 OR ("schoolId" = public.get_user_school_id() AND NOT public.current_user_is_parent_or_student())
 OR EXISTS (
 SELECT 1 FROM public.user_student_links l
 WHERE l."studentId" = student_report_notes."studentId" AND l."userId" = (SELECT auth.uid())
 )
);

CREATE POLICY "student_report_notes_manage" ON public.student_report_notes FOR ALL TO authenticated
USING (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()))
WITH CHECK (public.is_super_admin() OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_academic()));

-- ============================================================================
-- 16. STORAGE BUCKETS & ISOLATED STORAGE POLICIES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
 ('school-assets', 'school-assets', true),
 ('student-photos', 'student-photos', true),
 ('teacher-photos', 'teacher-photos', true),
 ('attendance-selfies', 'attendance-selfies', false),
 ('attendance-attachments', 'attendance-attachments', false),
 ('admin-documents', 'admin-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Read School Assets" ON storage.objects;
DROP POLICY IF EXISTS "School Staff Upload Assets" ON storage.objects;
DROP POLICY IF EXISTS "School Staff Update Assets" ON storage.objects;
DROP POLICY IF EXISTS "School Staff Delete Assets" ON storage.objects;

DROP POLICY IF EXISTS "Public Read Student Photos" ON storage.objects;
DROP POLICY IF EXISTS "School Staff Manage Student Photos" ON storage.objects;

DROP POLICY IF EXISTS "Public Read Teacher Photos" ON storage.objects;
DROP POLICY IF EXISTS "School Staff Manage Teacher Photos" ON storage.objects;
DROP POLICY IF EXISTS "School Staff Upload Teacher Photos" ON storage.objects;
DROP POLICY IF EXISTS "School Staff Update Teacher Photos" ON storage.objects;
DROP POLICY IF EXISTS "School Admin Delete Teacher Photos" ON storage.objects;

DROP POLICY IF EXISTS "Selfie Read Own School" ON storage.objects;
DROP POLICY IF EXISTS "Selfie Upload Own School" ON storage.objects;
DROP POLICY IF EXISTS "Selfie Delete Admin" ON storage.objects;

DROP POLICY IF EXISTS "Attachment Read Own School" ON storage.objects;
DROP POLICY IF EXISTS "Attachment Upload Own School" ON storage.objects;
DROP POLICY IF EXISTS "Attachment Delete Admin" ON storage.objects;

DROP POLICY IF EXISTS "Admin Docs Read Own School" ON storage.objects;
DROP POLICY IF EXISTS "Admin Docs Manage Own School" ON storage.objects;

CREATE POLICY "Public Read School Assets" ON storage.objects FOR SELECT
USING (bucket_id = 'school-assets');

CREATE POLICY "School Staff Upload Assets" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
 bucket_id = 'school-assets'
 AND public.is_own_school_storage_folder(name)
 AND (public.is_school_admin() OR public.current_user_can_manage_users())
);

CREATE POLICY "School Staff Update Assets" ON storage.objects FOR UPDATE TO authenticated
USING (
 bucket_id = 'school-assets'
 AND public.is_own_school_storage_folder(name)
 AND (public.is_school_admin() OR public.current_user_can_manage_users())
);

CREATE POLICY "School Staff Delete Assets" ON storage.objects FOR DELETE TO authenticated
USING (
 bucket_id = 'school-assets'
 AND public.is_own_school_storage_folder(name)
 AND (public.is_school_admin() OR public.current_user_can_manage_users())
);

CREATE POLICY "Public Read Student Photos" ON storage.objects FOR SELECT
USING (bucket_id = 'student-photos');

CREATE POLICY "School Staff Manage Student Photos" ON storage.objects FOR ALL TO authenticated
USING (
 bucket_id = 'student-photos'
 AND public.is_own_school_storage_folder(name)
 AND public.current_user_can_manage_students()
)
WITH CHECK (
 bucket_id = 'student-photos'
 AND public.is_own_school_storage_folder(name)
 AND public.current_user_can_manage_students()
);

CREATE POLICY "Public Read Teacher Photos" ON storage.objects FOR SELECT
USING (bucket_id = 'teacher-photos');

CREATE POLICY "School Staff Upload Teacher Photos" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
 bucket_id = 'teacher-photos'
 AND public.is_own_school_storage_folder(name)
 AND NOT public.current_user_is_parent_or_student()
);

CREATE POLICY "School Staff Update Teacher Photos" ON storage.objects FOR UPDATE TO authenticated
USING (
 bucket_id = 'teacher-photos'
 AND public.is_own_school_storage_folder(name)
 AND NOT public.current_user_is_parent_or_student()
);

CREATE POLICY "School Admin Delete Teacher Photos" ON storage.objects FOR DELETE TO authenticated
USING (
 bucket_id = 'teacher-photos'
 AND public.is_own_school_storage_folder(name)
 AND public.is_school_admin()
);

CREATE POLICY "Selfie Read Own School" ON storage.objects FOR SELECT TO authenticated
USING (
 bucket_id = 'attendance-selfies'
 AND public.is_own_school_storage_folder(name)
 AND NOT public.current_user_is_parent_or_student()
);

CREATE POLICY "Selfie Upload Own School" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
 bucket_id = 'attendance-selfies'
 AND public.is_own_school_storage_folder(name)
 AND NOT public.current_user_is_parent_or_student()
);

CREATE POLICY "Selfie Delete Admin" ON storage.objects FOR DELETE TO authenticated
USING (
 bucket_id = 'attendance-selfies'
 AND public.is_own_school_storage_folder(name)
 AND public.is_school_admin()
);

CREATE POLICY "Attachment Read Own School" ON storage.objects FOR SELECT TO authenticated
USING (
 bucket_id = 'attendance-attachments'
 AND public.is_own_school_storage_folder(name)
 AND NOT public.current_user_is_parent_or_student()
);

CREATE POLICY "Attachment Upload Own School" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
 bucket_id = 'attendance-attachments'
 AND public.is_own_school_storage_folder(name)
);

CREATE POLICY "Attachment Delete Admin" ON storage.objects FOR DELETE TO authenticated
USING (
 bucket_id = 'attendance-attachments'
 AND public.is_own_school_storage_folder(name)
 AND (public.is_school_admin() OR public.current_user_can_manage_administration())
);

CREATE POLICY "Admin Docs Read Own School" ON storage.objects FOR SELECT TO authenticated
USING (
 bucket_id = 'admin-documents'
 AND public.is_own_school_storage_folder(name)
 AND NOT public.current_user_is_parent_or_student()
);

CREATE POLICY "Admin Docs Manage Own School" ON storage.objects FOR ALL TO authenticated
USING (
 bucket_id = 'admin-documents'
 AND public.is_own_school_storage_folder(name)
 AND public.current_user_can_manage_administration()
)
WITH CHECK (
 bucket_id = 'admin-documents'
 AND public.is_own_school_storage_folder(name)
 AND public.current_user_can_manage_administration()
);

-- ============================================================================
-- 17. GRANTS & PERMISSIONS (LEAST PRIVILEGE — TERKONSOLIDASI v23.1.4-OPT)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_security_profiles FROM anon, authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.resolve_user_email(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_school_teachers_directory(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_wa_recipient(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_teacher_attendance_allowed(UUID, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_school_work_days(UUID, DATE, DATE, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_teacher_leave_quota(UUID, UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_teacher_leave_request(UUID, UUID, TEXT, DATE, DATE, TEXT, TEXT, TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_teacher_leave_request(TEXT, DATE, DATE, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_teacher_leave_request(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_active_academic_year(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_active_semester(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_school_for_current_user(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.setup_new_tenant(TEXT, TEXT, TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_teacher_desktop_attendance(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_school_desktop_attendance_global(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_teacher_gps_attendance(TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, BOOLEAN, TEXT[], JSONB, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bulk_import_students(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bulk_import_teachers(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_class_grade_rankings(UUID, UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_report_attendance_from_daily(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_report_signers(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_semester_report_dates(UUID, UUID, DATE, DATE, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_report_print_context(UUID, UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_own_teacher_photo(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_teacher_photo_retention_days(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_user_login_activity(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_password_change_activity(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_teacher_security_audit_list(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_parent_security_audit_list(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_security_audit_logs(UUID, UUID, INTEGER, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.deduplicate_parent_accounts() TO authenticated;

-- ============================================================================
-- 18. SEED HARI LIBUR NASIONAL & CUTI BERSAMA (2025 - 2027)
-- ============================================================================
INSERT INTO public.national_holidays ("schoolId", "date", "name", "type")
SELECT NULL, v.d::date, v.n, v.t
FROM (VALUES
 -- Tahun 2025
 ('2025-01-01', 'Tahun Baru 2025 Masehi', 'NASIONAL'),
 ('2025-01-27', 'Isra Mikraj Nabi Muhammad SAW', 'NASIONAL'),
 ('2025-01-28', 'Cuti Bersama Tahun Baru Imlek', 'CUTI_BERSAMA'),
 ('2025-01-29', 'Tahun Baru Imlek 2576 Kongzili', 'NASIONAL'),
 ('2025-03-28', 'Cuti Bersama Hari Suci Nyepi', 'CUTI_BERSAMA'),
 ('2025-03-29', 'Hari Suci Nyepi Tahun Baru Saka 1947', 'NASIONAL'),
 ('2025-03-31', 'Hari Raya Idul Fitri 1446 Hijriah', 'NASIONAL'),
 ('2025-04-01', 'Hari Raya Idul Fitri 1446 Hijriah', 'NASIONAL'),
 ('2025-04-02', 'Cuti Bersama Idul Fitri 1446 H', 'CUTI_BERSAMA'),
 ('2025-04-03', 'Cuti Bersama Idul Fitri 1446 H', 'CUTI_BERSAMA'),
 ('2025-04-04', 'Cuti Bersama Idul Fitri 1446 H', 'CUTI_BERSAMA'),
 ('2025-04-07', 'Cuti Bersama Idul Fitri 1446 H', 'CUTI_BERSAMA'),
 ('2025-04-18', 'Wafat Yesus Kristus', 'NASIONAL'),
 ('2025-04-20', 'Kebangkitan Yesus Kristus (Paskah)', 'NASIONAL'),
 ('2025-05-01', 'Hari Buruh Internasional', 'NASIONAL'),
 ('2025-05-12', 'Hari Raya Waisak 2569 BE', 'NASIONAL'),
 ('2025-05-13', 'Cuti Bersama Hari Raya Waisak', 'CUTI_BERSAMA'),
 ('2025-05-29', 'Kenaikan Yesus Kristus', 'NASIONAL'),
 ('2025-05-30', 'Cuti Bersama Kenaikan Yesus Kristus', 'CUTI_BERSAMA'),
 ('2025-06-01', 'Hari Lahir Pancasila', 'NASIONAL'),
 ('2025-06-06', 'Hari Raya Idul Adha 1446 Hijriah', 'NASIONAL'),
 ('2025-06-09', 'Cuti Bersama Idul Adha 1446 H', 'CUTI_BERSAMA'),
 ('2025-06-27', 'Tahun Baru Islam 1447 Hijriah', 'NASIONAL'),
 ('2025-08-17', 'Hari Kemerdekaan Republik Indonesia', 'NASIONAL'),
 ('2025-09-05', 'Maulid Nabi Muhammad SAW', 'NASIONAL'),
 ('2025-12-25', 'Hari Raya Natal', 'NASIONAL'),
 ('2025-12-26', 'Cuti Bersama Hari Raya Natal', 'CUTI_BERSAMA'),

 -- Tahun 2026
 ('2026-01-01', 'Tahun Baru 2026 Masehi', 'NASIONAL'),
 ('2026-01-16', 'Isra Mikraj Nabi Muhammad SAW', 'NASIONAL'),
 ('2026-02-16', 'Cuti Bersama Tahun Baru Imlek', 'CUTI_BERSAMA'),
 ('2026-02-17', 'Tahun Baru Imlek 2577 Kongzili', 'NASIONAL'),
 ('2026-03-18', 'Cuti Bersama Hari Suci Nyepi', 'CUTI_BERSAMA'),
 ('2026-03-19', 'Hari Suci Nyepi Tahun Baru Saka 1948', 'NASIONAL'),
 ('2026-03-20', 'Cuti Bersama Idul Fitri 1447 H', 'CUTI_BERSAMA'),
 ('2026-03-21', 'Hari Raya Idul Fitri 1447 Hijriah', 'NASIONAL'),
 ('2026-03-22', 'Hari Raya Idul Fitri 1447 Hijriah', 'NASIONAL'),
 ('2026-03-23', 'Cuti Bersama Idul Fitri 1447 H', 'CUTI_BERSAMA'),
 ('2026-03-24', 'Cuti Bersama Idul Fitri 1447 H', 'CUTI_BERSAMA'),
 ('2026-04-03', 'Wafat Yesus Kristus', 'NASIONAL'),
 ('2026-04-05', 'Kebangkitan Yesus Kristus (Paskah)', 'NASIONAL'),
 ('2026-05-01', 'Hari Buruh Internasional', 'NASIONAL'),
 ('2026-05-14', 'Kenaikan Yesus Kristus', 'NASIONAL'),
 ('2026-05-15', 'Cuti Bersama Kenaikan Yesus Kristus', 'CUTI_BERSAMA'),
 ('2026-05-27', 'Hari Raya Idul Adha 1447 Hijriah', 'NASIONAL'),
 ('2026-05-28', 'Cuti Bersama Idul Adha 1447 H', 'CUTI_BERSAMA'),
 ('2026-05-31', 'Hari Raya Waisak 2570 BE', 'NASIONAL'),
 ('2026-06-01', 'Hari Lahir Pancasila', 'NASIONAL'),
 ('2026-06-16', 'Tahun Baru Islam 1448 Hijriah', 'NASIONAL'),
 ('2026-08-17', 'Hari Kemerdekaan Republik Indonesia', 'NASIONAL'),
 ('2026-08-25', 'Maulid Nabi Muhammad SAW', 'NASIONAL'),
 ('2026-12-24', 'Cuti Bersama Hari Raya Natal', 'CUTI_BERSAMA'),
 ('2026-12-25', 'Hari Raya Natal', 'NASIONAL'),

 -- Tahun 2027
 ('2027-01-01', 'Tahun Baru 2027 Masehi', 'NASIONAL'),
 ('2027-01-05', 'Isra Mikraj Nabi Muhammad SAW', 'NASIONAL'),
 ('2027-02-06', 'Tahun Baru Imlek 2578 Kongzili', 'NASIONAL'),
 ('2027-03-08', 'Hari Suci Nyepi Tahun Baru Saka 1949', 'NASIONAL'),
 ('2027-03-10', 'Hari Raya Idul Fitri 1448 Hijriah', 'NASIONAL'),
 ('2027-03-11', 'Hari Raya Idul Fitri 1448 Hijriah', 'NASIONAL'),
 ('2027-03-26', 'Wafat Yesus Kristus', 'NASIONAL'),
 ('2027-03-28', 'Kebangkitan Yesus Kristus (Paskah)', 'NASIONAL'),
 ('2027-05-01', 'Hari Buruh Internasional', 'NASIONAL'),
 ('2027-05-06', 'Kenaikan Yesus Kristus', 'NASIONAL'),
 ('2027-05-17', 'Hari Raya Idul Adha 1448 Hijriah', 'NASIONAL'),
 ('2027-05-20', 'Hari Raya Waisak 2571 BE', 'NASIONAL'),
 ('2027-06-01', 'Hari Lahir Pancasila', 'NASIONAL'),
 ('2027-06-06', 'Tahun Baru Islam 1449 Hijriah', 'NASIONAL'),
 ('2027-08-15', 'Maulid Nabi Muhammad SAW', 'NASIONAL'),
 ('2027-08-17', 'Hari Kemerdekaan Republik Indonesia', 'NASIONAL'),
 ('2027-12-25', 'Hari Raya Natal', 'NASIONAL')
) AS v(d, n, t)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 19. SEED KATA-KATA BIJAK PENDIDIKAN (DAILY QUOTES GLOBAL)
-- ============================================================================
INSERT INTO public.daily_quotes ("schoolId", "quote", "author", "isActive")
SELECT NULL, v.q, v.a, true
FROM (VALUES
 ('Ing ngarsa sung tuladha, ing madya mangun karsa, tut wuri handayani.', 'Ki Hadjar Dewantara'),
 ('Setiap orang menjadi guru, setiap rumah menjadi sekolah.', 'Ki Hadjar Dewantara'),
 ('Pendidikan adalah senjata paling mematikan di dunia, karena dengan pendidikan Anda dapat mengubah dunia.', 'Nelson Mandela'),
 ('Akar pendidikan itu pahit, tetapi buahnya manis.', 'Aristoteles'),
 ('Investasi dalam pengetahuan selalu membayar bunga terbaik.', 'Benjamin Franklin'),
 ('Bukan hanya ilmu yang membentuk masa depan siswa, tetapi keteladanan dan kasih sayang gurunya.', 'Pepatah Pendidikan'),
 ('Mendidik pikiran tanpa mendidik hati adalah bukan pendidikan sama sekali.', 'Aristoteles'),
 ('Tujuan pendidikan itu untuk mempertajam kecerdasan, memperkukuh kemauan, serta memperhalus perasaan.', 'Tan Malaka'),
 ('Anak-anak hidup dan tumbuh sesuai kodratnya sendiri. Pendidik hanya dapat merawat dan menuntun tumbuhnya kodrat itu.', 'Ki Hadjar Dewantara'),
 ('Belajar dari kemarin, hidup untuk hari ini, berharap untuk besok. Yang terpenting adalah jangan berhenti bertanya.', 'Albert Einstein'),
 ('Guru yang biasa-biasa saja memberitahu. Guru yang baik menjelaskan. Guru yang unggul mendemonstrasikan. Guru yang hebat menginspirasi.', 'William Arthur Ward'),
 ('Disiplin adalah jembatan antara cita-cita dan pencapaian.', 'Jim Rohn'),
 ('Masa depan adalah milik mereka yang menyiapkan hari ini.', 'Malcolm X'),
 ('Ilmu tanpa amal adalah gila, dan amal tanpa ilmu adalah sia-sia.', 'Imam Al-Ghazali'),
 ('Keberhasilan bukanlah milik orang yang pintar, melainkan milik mereka yang senantiasa berusaha.', 'B.J. Habibie')
) AS v(q, a)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 20. TEACHER DEVICE BINDING & AUDIT KEAMANAN TERPISAH (dari v23.2.0, satu salinan)
-- Hanya MENAMBAH objek baru. Fungsi bawaan base hanya mendapat parameter opsional
-- (p_device_fingerprint, p_device_name) sehingga panggilan lama tetap berjalan.
-- ============================================================================
-- 01. BERSIHKAN SIGNATURE FUNGSI LAMA YANG AKAN DIPERBARUI
DROP FUNCTION IF EXISTS public.record_user_login_activity(TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.record_password_change_activity(UUID, TEXT, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.submit_teacher_gps_attendance(
  TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
  TEXT, TEXT, BOOLEAN, TEXT[], JSONB, UUID, UUID
) CASCADE;

-- 02. PEMBARUAN TABEL PROFIL KEAMANAN & PENGATURAN PERANGKAT SEKOLAH
ALTER TABLE public.user_security_profiles
  ADD COLUMN IF NOT EXISTS "passwordChangedUserAgent" TEXT;

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS "teacherDeviceLockMode" TEXT NOT NULL DEFAULT 'WARN_ONLY',
  ADD COLUMN IF NOT EXISTS "maxTeacherDevices" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "allowOneDeviceMultiTeacher" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "requireAdminApprovalNewDevice" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.schools DROP CONSTRAINT IF EXISTS schools_teacher_device_lock_mode_check;
ALTER TABLE public.schools ADD CONSTRAINT schools_teacher_device_lock_mode_check
  CHECK ("teacherDeviceLockMode" IN ('OFF', 'WARN_ONLY', 'STRICT'));

ALTER TABLE public.schools DROP CONSTRAINT IF EXISTS schools_max_teacher_devices_check;
ALTER TABLE public.schools ADD CONSTRAINT schools_max_teacher_devices_check
  CHECK ("maxTeacherDevices" BETWEEN 1 AND 5);

-- 03. TABEL REGISTRASI PERANGKAT RESMI GURU / PTK
CREATE TABLE IF NOT EXISTS public.teacher_registered_devices (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "schoolId" UUID NOT NULL,
  "teacherId" UUID NOT NULL,
  "userId" UUID,
  "deviceFingerprint" TEXT NOT NULL,
  "deviceName" TEXT NOT NULL DEFAULT 'Perangkat Tidak Dikenal',
  "devicePlatform" TEXT NOT NULL DEFAULT 'MOBILE',
  "osInfo" TEXT,
  "appVersion" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "lastIpAddress" TEXT,
  "lastUserAgent" TEXT,
  "registeredAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "lastUsedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "approvedBy" UUID,
  "approvedAt" TIMESTAMPTZ,
  "revokedBy" UUID,
  "revokedAt" TIMESTAMPTZ,
  "revokedReason" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT teacher_registered_devices_pkey PRIMARY KEY ("id"),
  CONSTRAINT teacher_registered_devices_status_check
    CHECK ("status" IN ('ACTIVE', 'PENDING', 'REVOKED')),
  CONSTRAINT teacher_registered_devices_school_fkey
    FOREIGN KEY ("schoolId") REFERENCES public.schools("id")
    ON DELETE CASCADE,
  CONSTRAINT teacher_registered_devices_teacher_fkey
    FOREIGN KEY ("schoolId", "teacherId") REFERENCES public.teachers("schoolId", "id")
    ON DELETE CASCADE,
  CONSTRAINT teacher_registered_devices_user_fkey
    FOREIGN KEY ("userId") REFERENCES public.users("id")
    ON DELETE SET NULL,
  CONSTRAINT teacher_registered_devices_approved_by_fkey
    FOREIGN KEY ("approvedBy") REFERENCES public.users("id")
    ON DELETE SET NULL,
  CONSTRAINT teacher_registered_devices_revoked_by_fkey
    FOREIGN KEY ("revokedBy") REFERENCES public.users("id")
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_teacher_registered_devices_fingerprint
  ON public.teacher_registered_devices ("schoolId", "teacherId", "deviceFingerprint");

CREATE INDEX IF NOT EXISTS idx_teacher_devices_school_teacher
  ON public.teacher_registered_devices ("schoolId", "teacherId", "status");

CREATE INDEX IF NOT EXISTS idx_teacher_devices_shared_lookup
  ON public.teacher_registered_devices ("schoolId", "deviceFingerprint", "status");

DROP TRIGGER IF EXISTS teacher_registered_devices_updated_at ON public.teacher_registered_devices;
CREATE TRIGGER teacher_registered_devices_updated_at
  BEFORE UPDATE ON public.teacher_registered_devices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.protect_teacher_device_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bypass BOOLEAN := (current_setting('erp.bypass_device_guard', true) = 'on');
  v_roles TEXT[];
  v_is_manager BOOLEAN;
BEGIN
  IF auth.uid() IS NULL OR v_bypass OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  v_roles := public.get_user_all_roles();
  v_is_manager := v_roles && ARRAY['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR']::text[];

  IF NOT v_is_manager THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Admin Sekolah, Kepala Sekolah, atau Operator yang berwenang mengelola registrasi perangkat PTK.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW."schoolId" IS DISTINCT FROM OLD."schoolId"
      OR NEW."teacherId" IS DISTINCT FROM OLD."teacherId"
      OR NEW."deviceFingerprint" IS DISTINCT FROM OLD."deviceFingerprint" THEN
      RAISE EXCEPTION 'Identitas sekolah, PTK, atau fingerprint perangkat tidak dapat diubah.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_teacher_device_mutation ON public.teacher_registered_devices;
CREATE TRIGGER trg_protect_teacher_device_mutation
  BEFORE INSERT OR UPDATE OR DELETE ON public.teacher_registered_devices
  FOR EACH ROW EXECUTE FUNCTION public.protect_teacher_device_mutation();

CREATE OR REPLACE FUNCTION public.protect_school_sensitive_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bypass BOOLEAN := (current_setting('erp.bypass_school_guard', true) = 'on');
  v_actor_roles TEXT[];
  v_is_top_admin BOOLEAN;
BEGIN
  IF auth.uid() IS NULL OR v_bypass OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  v_actor_roles := public.get_user_all_roles();
  v_is_top_admin := v_actor_roles && ARRAY['SUPER_ADMIN','ADMIN','KEPALA_SEKOLAH']::text[];

  IF NOT ('SUPER_ADMIN' = ANY(v_actor_roles)) THEN
    IF (NEW."settings"->>'teacherPhotoRetentionDays') IS DISTINCT FROM (OLD."settings"->>'teacherPhotoRetentionDays') THEN
      RAISE EXCEPTION 'Hanya Super Admin yang berhak mengubah masa retensi riwayat foto PTK.';
    END IF;
  END IF;

  IF NOT v_is_top_admin THEN
    IF NEW."allowDesktopAttendanceGlobal" IS DISTINCT FROM OLD."allowDesktopAttendanceGlobal" THEN
      RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang berhak mengubah kebijakan presensi desktop global.';
    END IF;

    IF NEW."teacherDeviceLockMode" IS DISTINCT FROM OLD."teacherDeviceLockMode"
      OR NEW."maxTeacherDevices" IS DISTINCT FROM OLD."maxTeacherDevices"
      OR NEW."allowOneDeviceMultiTeacher" IS DISTINCT FROM OLD."allowOneDeviceMultiTeacher"
      OR NEW."requireAdminApprovalNewDevice" IS DISTINCT FROM OLD."requireAdminApprovalNewDevice" THEN
      RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang berhak mengubah kebijakan pembatasan perangkat presensi.';
    END IF;

    IF NEW."attendanceRadiusMeters" IS DISTINCT FROM OLD."attendanceRadiusMeters"
      AND NEW."attendanceRadiusMeters" > 1000 THEN
      RAISE EXCEPTION 'Operator tidak diizinkan mengatur radius GPS melebihi 1000 meter tanpa persetujuan Kepala Sekolah.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 04. PENINGKATAN EKSTRAKSI IP & TELEMETRI LOGIN / GANTI PASSWORD
CREATE OR REPLACE FUNCTION public.extract_request_ip()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_headers JSONB;
  v_ip TEXT;
BEGIN
  BEGIN
    v_headers := NULLIF(current_setting('request.headers', true), '')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    v_headers := NULL;
  END;

  IF v_headers IS NULL THEN
    RETURN NULL;
  END IF;

  v_ip := COALESCE(
    NULLIF(trim(v_headers ->> 'cf-connecting-ip'), ''),
    NULLIF(trim(v_headers ->> 'true-client-ip'), ''),
    NULLIF(trim(v_headers ->> 'x-real-ip'), ''),
    NULLIF(trim(v_headers ->> 'x-client-ip'), ''),
    NULLIF(trim(split_part(COALESCE(v_headers ->> 'x-forwarded-for', ''), ',', 1)), '')
  );

  RETURN v_ip;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_user_login_activity(
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_device_fingerprint TEXT DEFAULT NULL,
  p_device_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_user RECORD;
  v_ip TEXT;
  v_ua TEXT;
  v_fp TEXT := NULLIF(trim(COALESCE(p_device_fingerprint, '')), '');
  v_dev_name TEXT := NULLIF(trim(COALESCE(p_device_name, '')), '');
  v_now TIMESTAMPTZ := now();
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'UNAUTHENTICATED');
  END IF;

  SELECT "id", "schoolId", "email", "fullName", "role", "lastLogin", "isFirstLogin"
  INTO v_user
  FROM public.users
  WHERE "id" = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'USER_NOT_FOUND');
  END IF;

  v_ip := COALESCE(
    NULLIF(trim(COALESCE(p_ip_address, '')), ''),
    public.extract_request_ip(),
    'Tidak terdeteksi'
  );
  v_ua := COALESCE(
    NULLIF(trim(COALESCE(p_user_agent, '')), ''),
    public.extract_request_user_agent(),
    'Browser / Perangkat Tidak Dikenal'
  );

  PERFORM set_config('erp.bypass_audit_guard', 'on', true);

  UPDATE public.users
  SET
    "lastLogin" = v_now,
    "isFirstLogin" = false,
    "updatedAt" = v_now
  WHERE "id" = v_uid;

  INSERT INTO public.user_security_profiles (
    "userId", "lastLoginIp", "lastLoginUserAgent", "updatedAt"
  )
  VALUES (
    v_uid, v_ip, v_ua, v_now
  )
  ON CONFLICT ("userId") DO UPDATE SET
    "lastLoginIp" = EXCLUDED."lastLoginIp",
    "lastLoginUserAgent" = EXCLUDED."lastLoginUserAgent",
    "updatedAt" = v_now;

  PERFORM set_config('erp.bypass_audit_guard', 'off', true);

  INSERT INTO public.audit_logs (
    "userId", "schoolId", "action", "module", "entityType", "entityId",
    "newValues", "ipAddress", "userAgent", "createdAt"
  ) VALUES (
    v_uid,
    v_user."schoolId",
    'LOGIN',
    'AUTH',
    'USER',
    v_uid::text,
    jsonb_build_object(
      'email', v_user."email",
      'role', v_user."role",
      'loginAt', v_now,
      'isFirstLogin', v_user."isFirstLogin",
      'deviceFingerprint', v_fp,
      'deviceName', v_dev_name
    ),
    v_ip,
    v_ua,
    v_now
  );

  RETURN jsonb_build_object(
    'success', true,
    'lastLogin', v_now,
    'lastLoginIp', v_ip,
    'lastLoginUserAgent', v_ua
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_password_change_activity(
  p_target_user_id UUID DEFAULT NULL,
  p_method TEXT DEFAULT 'SELF_SERVICE',
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_target_id UUID := COALESCE(p_target_user_id, auth.uid());
  v_actor_roles TEXT[];
  v_actor RECORD;
  v_target RECORD;
  v_ip TEXT;
  v_ua TEXT;
  v_now TIMESTAMPTZ := now();
  v_clean_method TEXT := upper(trim(COALESCE(p_method, 'SELF_SERVICE')));
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesi login tidak valid.';
  END IF;

  v_actor_roles := public.get_user_all_roles();

  IF v_target_id <> v_actor_id THEN
    IF NOT (v_actor_roles && ARRAY['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[]) THEN
      RAISE EXCEPTION 'Anda tidak memiliki hak untuk mencatat perubahan password akun lain.';
    END IF;
  END IF;

  SELECT "id", "fullName", "email", "role"
  INTO v_actor
  FROM public.users
  WHERE "id" = v_actor_id;

  SELECT "id", "schoolId", "email", "fullName", "role", "passwordChangeCount"
  INTO v_target
  FROM public.users
  WHERE "id" = v_target_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data akun target tidak ditemukan.';
  END IF;

  IF v_target_id <> v_actor_id AND NOT ('SUPER_ADMIN' = ANY(v_actor_roles)) THEN
    IF v_target."schoolId" IS DISTINCT FROM public.get_user_school_id() THEN
      RAISE EXCEPTION 'Akses ditolak: Akun target berasal dari sekolah lain.';
    END IF;
  END IF;

  v_ip := COALESCE(
    NULLIF(trim(COALESCE(p_ip_address, '')), ''),
    public.extract_request_ip(),
    'Tidak terdeteksi'
  );
  v_ua := COALESCE(
    NULLIF(trim(COALESCE(p_user_agent, '')), ''),
    public.extract_request_user_agent(),
    'Browser / Perangkat Tidak Dikenal'
  );

  PERFORM set_config('erp.bypass_audit_guard', 'on', true);

  UPDATE public.users
  SET
    "passwordChangedAt" = v_now,
    "passwordChangeCount" = COALESCE("passwordChangeCount", 0) + 1,
    "isFirstLogin" = false,
    "updatedAt" = v_now
  WHERE "id" = v_target_id;

  INSERT INTO public.user_security_profiles (
    "userId", "passwordChangedIp", "passwordChangedUserAgent", "updatedAt"
  )
  VALUES (
    v_target_id, v_ip, v_ua, v_now
  )
  ON CONFLICT ("userId") DO UPDATE SET
    "passwordChangedIp" = EXCLUDED."passwordChangedIp",
    "passwordChangedUserAgent" = EXCLUDED."passwordChangedUserAgent",
    "updatedAt" = v_now;

  PERFORM set_config('erp.bypass_audit_guard', 'off', true);

  INSERT INTO public.audit_logs (
    "userId", "schoolId", "action", "module", "entityType", "entityId",
    "newValues", "ipAddress", "userAgent", "createdAt"
  ) VALUES (
    v_actor_id,
    v_target."schoolId",
    CASE WHEN v_target_id = v_actor_id THEN 'CHANGE_PASSWORD' ELSE 'ADMIN_RESET_PASSWORD' END,
    'AUTH',
    'USER',
    v_target_id::text,
    jsonb_build_object(
      'actorUserId', v_actor_id,
      'actorFullName', v_actor."fullName",
      'actorRole', v_actor."role",
      'targetUserId', v_target_id,
      'targetEmail', v_target."email",
      'targetFullName', v_target."fullName",
      'targetRole', v_target."role",
      'method', v_clean_method,
      'changedAt', v_now
    ),
    v_ip,
    v_ua,
    v_now
  );

  RETURN jsonb_build_object(
    'success', true,
    'targetUserId', v_target_id,
    'passwordChangedAt', v_now
  );
END;
$$;

-- 05. REFAKTOR AUDIT KEAMANAN TERPISAH
CREATE OR REPLACE FUNCTION public.get_school_staff_security_summary(
  p_school_id UUID DEFAULT NULL,
  p_category TEXT DEFAULT 'ALL',
  p_search TEXT DEFAULT NULL
)
RETURNS TABLE (
  "userId" UUID,
  "teacherId" UUID,
  "schoolId" UUID,
  "schoolName" TEXT,
  "fullName" TEXT,
  "email" TEXT,
  "role" TEXT,
  "additionalRoles" TEXT[],
  "effectiveRoles" TEXT[],
  "accountCategory" TEXT,
  "position" TEXT,
  "nip" TEXT,
  "nuptk" TEXT,
  "isActive" BOOLEAN,
  "isFirstLogin" BOOLEAN,
  "lastLogin" TIMESTAMPTZ,
  "lastLoginIp" TEXT,
  "lastLoginUserAgent" TEXT,
  "passwordChangedAt" TIMESTAMPTZ,
  "passwordChangeCount" INTEGER,
  "passwordChangedIp" TEXT,
  "passwordChangedUserAgent" TEXT,
  "activeDeviceCount" BIGINT,
  "pendingDeviceCount" BIGINT,
  "createdAt" TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := public.is_super_admin();
  v_user_school UUID := public.get_user_school_id();
  v_roles TEXT[] := public.get_user_all_roles();
  v_target_school UUID;
  v_clean_search TEXT := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
  v_cat TEXT := upper(trim(COALESCE(p_category, 'ALL')));
BEGIN
  IF v_uid IS NULL OR NOT public.is_user_active() THEN
    RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
  END IF;

  IF v_is_super THEN
    v_target_school := p_school_id;
  ELSE
    IF NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
      RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat melihat audit keamanan.';
    END IF;
    v_target_school := v_user_school;
    IF v_target_school IS NULL THEN
      RETURN;
    END IF;
    IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
      RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
    END IF;
  END IF;

  RETURN QUERY
  WITH enriched AS (
    SELECT
      u."id" AS u_id,
      t."id" AS t_id,
      u."schoolId" AS u_school_id,
      s."name" AS s_name,
      COALESCE(t."fullName", u."fullName") AS disp_name,
      u."email" AS u_email,
      u."role" AS u_role,
      u."additionalRoles" AS u_add_roles,
      ARRAY(
        SELECT DISTINCT r
        FROM unnest(
          ARRAY[u."role"]
          || COALESCE(u."additionalRoles", '{}'::text[])
          || public.map_tugas_tambahan_to_roles(t."tugasTambahan")
        ) AS r
        WHERE r IS NOT NULL AND r <> ''
      ) AS eff_roles,
      t."position" AS t_pos,
      t."nip" AS t_nip,
      t."nuptk" AS t_nuptk,
      u."isActive" AS u_active,
      u."isFirstLogin" AS u_first_login,
      u."lastLogin" AS u_last_login,
      sp."lastLoginIp" AS sp_login_ip,
      sp."lastLoginUserAgent" AS sp_login_ua,
      u."passwordChangedAt" AS u_pwd_at,
      u."passwordChangeCount" AS u_pwd_count,
      sp."passwordChangedIp" AS sp_pwd_ip,
      sp."passwordChangedUserAgent" AS sp_pwd_ua,
      COALESCE((
        SELECT COUNT(*) FROM public.teacher_registered_devices d
        WHERE d."teacherId" = t."id" AND d."status" = 'ACTIVE'
      ), 0) AS dev_active,
      COALESCE((
        SELECT COUNT(*) FROM public.teacher_registered_devices d
        WHERE d."teacherId" = t."id" AND d."status" = 'PENDING'
      ), 0) AS dev_pending,
      u."createdAt" AS u_created
    FROM public.users u
    LEFT JOIN public.teachers t ON t."userId" = u."id"
    LEFT JOIN public.schools s ON s."id" = u."schoolId"
    LEFT JOIN public.user_security_profiles sp ON sp."userId" = u."id"
    WHERE u."role" NOT IN ('SISWA', 'ORANG_TUA')
      AND (v_is_super OR u."role" <> 'SUPER_ADMIN')
      AND (v_target_school IS NULL OR u."schoolId" = v_target_school)
  ),
  categorized AS (
    SELECT
      e.*,
      CASE
        WHEN e.u_role = 'SUPER_ADMIN' THEN 'SUPER_ADMIN'
        WHEN e.eff_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'BENDAHARA']::text[] THEN 'ADMIN_SEKOLAH'
        WHEN e.t_id IS NOT NULL THEN 'GURU'
        ELSE 'STAF'
      END AS acc_cat
    FROM enriched e
  )
  SELECT
    c.u_id, c.t_id, c.u_school_id, c.s_name, c.disp_name, c.u_email,
    c.u_role, c.u_add_roles, c.eff_roles, c.acc_cat, c.t_pos, c.t_nip,
    c.t_nuptk, c.u_active, c.u_first_login, c.u_last_login, c.sp_login_ip,
    c.sp_login_ua, c.u_pwd_at, c.u_pwd_count, c.sp_pwd_ip, c.sp_pwd_ua,
    c.dev_active, c.dev_pending, c.u_created
  FROM categorized c
  WHERE (v_cat = 'ALL' OR c.acc_cat = v_cat)
    AND (
      v_clean_search IS NULL
      OR lower(COALESCE(c.disp_name, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(c.u_email, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(c.t_nip, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(c.t_nuptk, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(c.s_name, '')) LIKE '%' || v_clean_search || '%'
    )
  ORDER BY
    CASE c.acc_cat
      WHEN 'SUPER_ADMIN' THEN 0
      WHEN 'ADMIN_SEKOLAH' THEN 1
      WHEN 'GURU' THEN 2
      ELSE 3
    END ASC,
    c.u_last_login DESC NULLS LAST,
    c.disp_name ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_login_audit_logs(
  p_school_id UUID DEFAULT NULL,
  p_category TEXT DEFAULT 'ALL',
  p_user_id UUID DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
  "id" UUID,
  "userId" UUID,
  "actorName" TEXT,
  "actorEmail" TEXT,
  "actorRole" TEXT,
  "accountCategory" TEXT,
  "schoolId" UUID,
  "schoolName" TEXT,
  "action" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "deviceName" TEXT,
  "deviceFingerprint" TEXT,
  "isFirstLogin" BOOLEAN,
  "createdAt" TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := public.is_super_admin();
  v_user_school UUID := public.get_user_school_id();
  v_roles TEXT[] := public.get_user_all_roles();
  v_target_school UUID;
  v_safe_limit INTEGER := LEAST(500, GREATEST(10, COALESCE(p_limit, 100)));
  v_clean_search TEXT := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
  v_cat TEXT := upper(trim(COALESCE(p_category, 'ALL')));
BEGIN
  IF v_uid IS NULL OR NOT public.is_user_active() THEN
    RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
  END IF;

  IF v_is_super THEN
    v_target_school := p_school_id;
  ELSE
    IF NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
      RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat melihat log login.';
    END IF;
    v_target_school := v_user_school;
    IF v_target_school IS NULL THEN
      RETURN;
    END IF;
    IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
      RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
    END IF;
  END IF;

  RETURN QUERY
  WITH base_logs AS (
    SELECT
      l."id" AS l_id,
      l."userId" AS l_user_id,
      COALESCE(t."fullName", u."fullName", l."newValues"->>'email', 'Pengguna') AS a_name,
      COALESCE(u."email", l."newValues"->>'email', '-') AS a_email,
      COALESCE(u."role", l."newValues"->>'role', '-') AS a_role,
      CASE
        WHEN COALESCE(u."role", '') = 'SUPER_ADMIN' THEN 'SUPER_ADMIN'
        WHEN COALESCE(u."role", '') IN ('SISWA', 'ORANG_TUA') THEN 'SISWA_WALI'
        WHEN (
          ARRAY[COALESCE(u."role", '')]
          || COALESCE(u."additionalRoles", '{}'::text[])
          || public.map_tugas_tambahan_to_roles(t."tugasTambahan")
        ) && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'BENDAHARA']::text[] THEN 'ADMIN_SEKOLAH'
        WHEN t."id" IS NOT NULL THEN 'GURU'
        ELSE 'STAF'
      END AS acc_cat,
      l."schoolId" AS l_school_id,
      s."name" AS s_name,
      l."action" AS l_action,
      l."ipAddress" AS l_ip,
      l."userAgent" AS l_ua,
      l."newValues"->>'deviceName' AS l_dev_name,
      l."newValues"->>'deviceFingerprint' AS l_dev_fp,
      COALESCE((l."newValues"->>'isFirstLogin')::BOOLEAN, false) AS l_first_login,
      l."createdAt" AS l_created
    FROM public.audit_logs l
    LEFT JOIN public.users u ON u."id" = l."userId"
    LEFT JOIN public.teachers t ON t."userId" = u."id"
    LEFT JOIN public.schools s ON s."id" = l."schoolId"
    WHERE l."action" IN ('LOGIN', 'LOGIN_BLOCKED_DEVICE')
      AND (v_is_super OR COALESCE(u."role", '') <> 'SUPER_ADMIN')
      AND (v_target_school IS NULL OR l."schoolId" = v_target_school)
      AND (p_user_id IS NULL OR l."userId" = p_user_id)
  )
  SELECT
    b.l_id, b.l_user_id, b.a_name, b.a_email, b.a_role, b.acc_cat,
    b.l_school_id, b.s_name, b.l_action, b.l_ip, b.l_ua, b.l_dev_name,
    b.l_dev_fp, b.l_first_login, b.l_created
  FROM base_logs b
  WHERE (
      v_cat = 'ALL'
      OR (v_cat = 'INTERNAL' AND b.acc_cat IN ('ADMIN_SEKOLAH', 'GURU', 'STAF'))
      OR b.acc_cat = v_cat
    )
    AND (
      v_clean_search IS NULL
      OR lower(COALESCE(b.a_name, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(b.a_email, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(b.l_ip, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(b.l_ua, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(b.l_dev_name, '')) LIKE '%' || v_clean_search || '%'
    )
  ORDER BY b.l_created DESC
  LIMIT v_safe_limit;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_password_audit_logs(
  p_school_id UUID DEFAULT NULL,
  p_category TEXT DEFAULT 'ALL',
  p_user_id UUID DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
  "id" UUID,
  "actorUserId" UUID,
  "actorName" TEXT,
  "actorRole" TEXT,
  "targetUserId" UUID,
  "targetName" TEXT,
  "targetEmail" TEXT,
  "targetRole" TEXT,
  "targetCategory" TEXT,
  "schoolId" UUID,
  "schoolName" TEXT,
  "action" TEXT,
  "method" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := public.is_super_admin();
  v_user_school UUID := public.get_user_school_id();
  v_roles TEXT[] := public.get_user_all_roles();
  v_target_school UUID;
  v_safe_limit INTEGER := LEAST(500, GREATEST(10, COALESCE(p_limit, 100)));
  v_clean_search TEXT := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
  v_cat TEXT := upper(trim(COALESCE(p_category, 'ALL')));
BEGIN
  IF v_uid IS NULL OR NOT public.is_user_active() THEN
    RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
  END IF;

  IF v_is_super THEN
    v_target_school := p_school_id;
  ELSE
    IF NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
      RAISE EXCEPTION 'Akses ditolak. Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat melihat log perubahan password.';
    END IF;
    v_target_school := v_user_school;
    IF v_target_school IS NULL THEN
      RETURN;
    END IF;
    IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
      RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
    END IF;
  END IF;

  RETURN QUERY
  WITH pwd_logs AS (
    SELECT
      l."id" AS l_id,
      l."userId" AS actor_id,
      COALESCE(actor_u."fullName", l."newValues"->>'actorFullName', 'Sistem') AS actor_name,
      COALESCE(actor_u."role", l."newValues"->>'actorRole', 'SYSTEM') AS actor_role,
      target_u."id" AS target_id,
      COALESCE(target_t."fullName", target_u."fullName", l."newValues"->>'targetFullName', '-') AS target_name,
      COALESCE(target_u."email", l."newValues"->>'targetEmail', '-') AS target_email,
      COALESCE(target_u."role", l."newValues"->>'targetRole', '-') AS target_role,
      CASE
        WHEN COALESCE(target_u."role", '') = 'SUPER_ADMIN' THEN 'SUPER_ADMIN'
        WHEN COALESCE(target_u."role", '') IN ('SISWA', 'ORANG_TUA') THEN 'SISWA_WALI'
        WHEN (
          ARRAY[COALESCE(target_u."role", '')]
          || COALESCE(target_u."additionalRoles", '{}'::text[])
          || public.map_tugas_tambahan_to_roles(target_t."tugasTambahan")
        ) && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'BENDAHARA']::text[] THEN 'ADMIN_SEKOLAH'
        WHEN target_t."id" IS NOT NULL THEN 'GURU'
        ELSE 'STAF'
      END AS target_cat,
      l."schoolId" AS l_school_id,
      s."name" AS s_name,
      l."action" AS l_action,
      COALESCE(l."newValues"->>'method', 'SELF_SERVICE') AS l_method,
      l."ipAddress" AS l_ip,
      l."userAgent" AS l_ua,
      l."createdAt" AS l_created
    FROM public.audit_logs l
    LEFT JOIN public.users actor_u ON actor_u."id" = l."userId"
    LEFT JOIN public.users target_u ON target_u."id"::text = COALESCE(l."newValues"->>'targetUserId', l."entityId")
    LEFT JOIN public.teachers target_t ON target_t."userId" = target_u."id"
    LEFT JOIN public.schools s ON s."id" = l."schoolId"
    WHERE l."action" IN ('CHANGE_PASSWORD', 'ADMIN_RESET_PASSWORD')
      AND (v_is_super OR COALESCE(target_u."role", '') <> 'SUPER_ADMIN')
      AND (v_target_school IS NULL OR l."schoolId" = v_target_school)
      AND (
        p_user_id IS NULL
        OR l."userId" = p_user_id
        OR l."entityId" = p_user_id::text
      )
  )
  SELECT
    p.l_id, p.actor_id, p.actor_name, p.actor_role, p.target_id,
    p.target_name, p.target_email, p.target_role, p.target_cat,
    p.l_school_id, p.s_name, p.l_action, p.l_method, p.l_ip, p.l_ua, p.l_created
  FROM pwd_logs p
  WHERE (
      v_cat = 'ALL'
      OR (v_cat = 'INTERNAL' AND p.target_cat IN ('ADMIN_SEKOLAH', 'GURU', 'STAF'))
      OR p.target_cat = v_cat
    )
    AND (
      v_clean_search IS NULL
      OR lower(COALESCE(p.actor_name, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(p.target_name, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(p.target_email, '')) LIKE '%' || v_clean_search || '%'
      OR lower(COALESCE(p.l_ip, '')) LIKE '%' || v_clean_search || '%'
    )
  ORDER BY p.l_created DESC
  LIMIT v_safe_limit;
END;
$$;

-- 06. RPC PENGATURAN & MANAJEMEN PERANGKAT ABSENSI GURU
CREATE OR REPLACE FUNCTION public.set_school_device_policy(
  p_school_id UUID,
  p_lock_mode TEXT,
  p_max_devices INTEGER DEFAULT 1,
  p_allow_shared_device BOOLEAN DEFAULT false,
  p_require_admin_approval BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := public.is_super_admin();
  v_user_school UUID := public.get_user_school_id();
  v_roles TEXT[] := public.get_user_all_roles();
  v_clean_mode TEXT := upper(trim(COALESCE(p_lock_mode, 'WARN_ONLY')));
BEGIN
  IF v_uid IS NULL OR NOT public.is_user_active() THEN
    RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
  END IF;

  IF v_clean_mode NOT IN ('OFF', 'WARN_ONLY', 'STRICT') THEN
    RAISE EXCEPTION 'Mode pembatasan perangkat tidak valid. Gunakan OFF, WARN_ONLY, atau STRICT.';
  END IF;

  IF p_max_devices IS NULL OR p_max_devices < 1 OR p_max_devices > 5 THEN
    RAISE EXCEPTION 'Batas maksimal perangkat per guru harus antara 1 hingga 5 perangkat.';
  END IF;

  IF NOT v_is_super THEN
    IF v_user_school IS DISTINCT FROM p_school_id
      OR NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH']::text[]) THEN
      RAISE EXCEPTION 'Hanya Kepala Sekolah atau Admin Sekolah yang berwenang mengatur kebijakan perangkat presensi.';
    END IF;
  END IF;

  PERFORM set_config('erp.bypass_school_guard', 'on', true);

  UPDATE public.schools
  SET
    "teacherDeviceLockMode" = v_clean_mode,
    "maxTeacherDevices" = p_max_devices,
    "allowOneDeviceMultiTeacher" = COALESCE(p_allow_shared_device, false),
    "requireAdminApprovalNewDevice" = COALESCE(p_require_admin_approval, false),
    "updatedAt" = now()
  WHERE "id" = p_school_id;

  PERFORM set_config('erp.bypass_school_guard', 'off', true);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data sekolah tidak ditemukan.';
  END IF;

  INSERT INTO public.audit_logs (
    "userId", "schoolId", "action", "module", "entityType", "entityId", "newValues"
  ) VALUES (
    v_uid, p_school_id, 'UPDATE_DEVICE_POLICY', 'KEPEGAWAIAN', 'SCHOOL', p_school_id::text,
    jsonb_build_object(
      'teacherDeviceLockMode', v_clean_mode,
      'maxTeacherDevices', p_max_devices,
      'allowOneDeviceMultiTeacher', COALESCE(p_allow_shared_device, false),
      'requireAdminApprovalNewDevice', COALESCE(p_require_admin_approval, false)
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'teacherDeviceLockMode', v_clean_mode,
    'maxTeacherDevices', p_max_devices,
    'allowOneDeviceMultiTeacher', COALESCE(p_allow_shared_device, false),
    'requireAdminApprovalNewDevice', COALESCE(p_require_admin_approval, false)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_teacher_registered_devices(
  p_school_id UUID DEFAULT NULL,
  p_teacher_id UUID DEFAULT NULL,
  p_status TEXT DEFAULT 'ALL'
)
RETURNS TABLE (
  "id" UUID,
  "schoolId" UUID,
  "teacherId" UUID,
  "teacherName" TEXT,
  "nip" TEXT,
  "nuptk" TEXT,
  "deviceFingerprint" TEXT,
  "deviceName" TEXT,
  "devicePlatform" TEXT,
  "osInfo" TEXT,
  "appVersion" TEXT,
  "status" TEXT,
  "isPrimary" BOOLEAN,
  "lastIpAddress" TEXT,
  "lastUserAgent" TEXT,
  "registeredAt" TIMESTAMPTZ,
  "lastUsedAt" TIMESTAMPTZ,
  "approvedAt" TIMESTAMPTZ,
  "revokedAt" TIMESTAMPTZ,
  "revokedReason" TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := public.is_super_admin();
  v_user_school UUID := public.get_user_school_id();
  v_roles TEXT[] := public.get_user_all_roles();
  v_target_school UUID;
  v_clean_status TEXT := upper(trim(COALESCE(p_status, 'ALL')));
BEGIN
  IF v_uid IS NULL OR NOT public.is_user_active() THEN
    RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
  END IF;

  IF v_is_super THEN
    v_target_school := p_school_id;
  ELSE
    v_target_school := v_user_school;
    IF v_target_school IS NULL THEN
      RETURN;
    END IF;
    IF p_school_id IS NOT NULL AND p_school_id IS DISTINCT FROM v_target_school THEN
      RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
    END IF;

    IF NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR', 'STAFF_TU']::text[]) THEN
      IF p_teacher_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.teachers t
        WHERE t."id" = p_teacher_id AND t."userId" = v_uid
      ) THEN
        RAISE EXCEPTION 'Anda hanya berwenang melihat perangkat milik Anda sendiri.';
      END IF;
    END IF;
  END IF;

  RETURN QUERY
  SELECT
    d."id", d."schoolId", d."teacherId", t."fullName" AS "teacherName",
    t."nip", t."nuptk", d."deviceFingerprint", d."deviceName",
    d."devicePlatform", d."osInfo", d."appVersion", d."status",
    d."isPrimary", d."lastIpAddress", d."lastUserAgent",
    d."registeredAt", d."lastUsedAt", d."approvedAt",
    d."revokedAt", d."revokedReason"
  FROM public.teacher_registered_devices d
  JOIN public.teachers t ON t."id" = d."teacherId"
  WHERE (v_target_school IS NULL OR d."schoolId" = v_target_school)
    AND (p_teacher_id IS NULL OR d."teacherId" = p_teacher_id)
    AND (v_clean_status = 'ALL' OR d."status" = v_clean_status)
  ORDER BY d."lastUsedAt" DESC, t."fullName" ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_teacher_device(
  p_device_id UUID,
  p_action TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := public.is_super_admin();
  v_user_school UUID := public.get_user_school_id();
  v_roles TEXT[] := public.get_user_all_roles();
  v_dev public.teacher_registered_devices;
  v_action TEXT := upper(trim(COALESCE(p_action, '')));
  v_clean_reason TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_max_devices INTEGER := 1;
  v_active_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.is_user_active() THEN
    RAISE EXCEPTION 'Sesi login tidak valid atau akun tidak aktif.';
  END IF;

  IF NOT v_is_super AND NOT (v_roles && ARRAY['ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR']::text[]) THEN
    RAISE EXCEPTION 'Hanya Admin Sekolah, Kepala Sekolah, atau Operator yang berwenang mengelola perangkat PTK.';
  END IF;

  SELECT * INTO v_dev
  FROM public.teacher_registered_devices
  WHERE "id" = p_device_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data perangkat tidak ditemukan.';
  END IF;

  IF NOT v_is_super AND v_dev."schoolId" IS DISTINCT FROM v_user_school THEN
    RAISE EXCEPTION 'Akses lintas sekolah ditolak.';
  END IF;

  PERFORM set_config('erp.bypass_device_guard', 'on', true);

  IF v_action = 'APPROVE' THEN
    SELECT COALESCE("maxTeacherDevices", 1) INTO v_max_devices
    FROM public.schools WHERE "id" = v_dev."schoolId";

    SELECT COUNT(*) INTO v_active_count
    FROM public.teacher_registered_devices
    WHERE "schoolId" = v_dev."schoolId"
      AND "teacherId" = v_dev."teacherId"
      AND "status" = 'ACTIVE'
      AND "id" <> p_device_id;

    IF v_active_count >= v_max_devices THEN
      RAISE EXCEPTION 'PTK ini sudah mencapai batas maksimal % perangkat aktif. Cabut/hapus perangkat lama terlebih dahulu.', v_max_devices;
    END IF;

    UPDATE public.teacher_registered_devices
    SET
      "status" = 'ACTIVE',
      "approvedBy" = v_uid,
      "approvedAt" = now(),
      "revokedBy" = NULL,
      "revokedAt" = NULL,
      "revokedReason" = NULL,
      "updatedAt" = now()
    WHERE "id" = p_device_id;

  ELSIF v_action = 'REVOKE' THEN
    UPDATE public.teacher_registered_devices
    SET
      "status" = 'REVOKED',
      "isPrimary" = false,
      "revokedBy" = v_uid,
      "revokedAt" = now(),
      "revokedReason" = COALESCE(v_clean_reason, 'Dicabut oleh Admin Sekolah'),
      "updatedAt" = now()
    WHERE "id" = p_device_id;

  ELSIF v_action = 'SET_PRIMARY' THEN
    IF v_dev."status" <> 'ACTIVE' THEN
      RAISE EXCEPTION 'Hanya perangkat berstatus ACTIVE yang dapat dijadikan perangkat utama.';
    END IF;

    UPDATE public.teacher_registered_devices
    SET "isPrimary" = false, "updatedAt" = now()
    WHERE "schoolId" = v_dev."schoolId"
      AND "teacherId" = v_dev."teacherId"
      AND "isPrimary" = true;

    UPDATE public.teacher_registered_devices
    SET "isPrimary" = true, "updatedAt" = now()
    WHERE "id" = p_device_id;

  ELSIF v_action = 'DELETE' THEN
    DELETE FROM public.teacher_registered_devices
    WHERE "id" = p_device_id;

  ELSE
    RAISE EXCEPTION 'Aksi perangkat tidak valid: %. Gunakan APPROVE, REVOKE, SET_PRIMARY, atau DELETE.', p_action;
  END IF;

  PERFORM set_config('erp.bypass_device_guard', 'off', true);

  INSERT INTO public.audit_logs (
    "userId", "schoolId", "action", "module", "entityType", "entityId", "newValues"
  ) VALUES (
    v_uid, v_dev."schoolId", 'MANAGE_TEACHER_DEVICE_' || v_action, 'KEPEGAWAIAN', 'TEACHER_DEVICE', p_device_id::text,
    jsonb_build_object(
      'teacherId', v_dev."teacherId",
      'deviceName', v_dev."deviceName",
      'deviceFingerprint', v_dev."deviceFingerprint",
      'action', v_action,
      'reason', v_clean_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'deviceId', p_device_id,
    'action', v_action
  );
END;
$$;

-- 07. INTEGRASI PEMBATASAN PERANGKAT PADA RPC PRESENSI GPS GURU
CREATE OR REPLACE FUNCTION public.submit_teacher_gps_attendance(
  p_mode TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_accuracy DOUBLE PRECISION,
  p_selfie_path TEXT DEFAULT NULL,
  p_early_reason TEXT DEFAULT NULL,
  p_is_suspected_mock BOOLEAN DEFAULT false,
  p_security_flags TEXT[] DEFAULT '{}'::text[],
  p_device_telemetry JSONB DEFAULT '{}'::jsonb,
  p_sim_teacher_id UUID DEFAULT NULL,
  p_sim_school_id UUID DEFAULT NULL,
  p_device_fingerprint TEXT DEFAULT NULL,
  p_device_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := public.is_super_admin();
  v_school_id UUID;
  v_teacher RECORD;
  v_school RECORD;
  v_timezone TEXT;
  v_now_utc TIMESTAMPTZ := now();
  v_now_local TIMESTAMP;
  v_today DATE;
  v_holiday_check JSONB;
  v_distance DOUBLE PRECISION;
  v_existing RECORD;
  v_start_parts TEXT[];
  v_end_parts TEXT[];
  v_deadline TIMESTAMP;
  v_scheduled_end TIMESTAMP;
  v_latest_ontime TIMESTAMP;
  v_status TEXT;
  v_diff_mins INTEGER;
  v_notes TEXT;
  v_clean_reason TEXT := trim(COALESCE(p_early_reason, ''));
  v_flags TEXT[] := COALESCE(p_security_flags, '{}'::text[]);
  v_is_desktop_request BOOLEAN := false;
  v_lock_mode TEXT;
  v_max_devices INTEGER;
  v_allow_shared BOOLEAN;
  v_require_approval BOOLEAN;
  v_fp TEXT;
  v_dev_name TEXT;
  v_dev_platform TEXT;
  v_os_info TEXT;
  v_app_ver TEXT;
  v_ip TEXT;
  v_ua TEXT;
  v_dev_rec public.teacher_registered_devices;
  v_other_owner_name TEXT;
  v_teacher_dev_count INTEGER;
  v_enriched_telemetry JSONB;
BEGIN
  IF v_uid IS NULL OR NOT public.is_user_active() THEN
    RAISE EXCEPTION 'Sesi login tidak valid. Silakan masuk kembali.';
  END IF;

  IF p_mode NOT IN ('CHECK_IN', 'CHECK_OUT') THEN
    RAISE EXCEPTION 'Mode presensi tidak valid.';
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
    RAISE EXCEPTION 'Koordinat GPS tidak valid.';
  END IF;

  IF p_accuracy IS NULL OR p_accuracy <= 1.0 THEN
    RAISE EXCEPTION 'Terdeteksi sinyal GPS tidak alami (akurasi <= 1m). Matikan aplikasi Fake GPS.';
  END IF;

  IF p_accuracy > 85.0 THEN
    RAISE EXCEPTION 'Akurasi GPS terlalu lemah (±% meter). Bergeser ke area terbuka agar sinyal satelit stabil.', round(p_accuracy);
  END IF;

  IF v_is_super AND p_sim_school_id IS NOT NULL AND p_sim_teacher_id IS NOT NULL THEN
    v_school_id := p_sim_school_id;
    SELECT * INTO v_teacher FROM public.teachers
    WHERE "id" = p_sim_teacher_id AND "schoolId" = v_school_id AND "isActive" = true;
  ELSE
    v_school_id := public.get_user_school_id();
    SELECT * INTO v_teacher FROM public.teachers
    WHERE "userId" = v_uid AND "schoolId" = v_school_id AND "isActive" = true
    LIMIT 1;
  END IF;

  IF v_teacher.id IS NULL THEN
    RAISE EXCEPTION 'Profil Guru/PTK Anda tidak ditemukan atau tidak aktif.';
  END IF;

  v_is_desktop_request := (v_flags @> ARRAY['DESKTOP_BROWSER']::text[])
    OR COALESCE(p_device_telemetry->>'deviceType', '') = 'DESKTOP';

  IF v_is_desktop_request AND NOT v_is_super AND NOT COALESCE(v_teacher."allowDesktopAttendance", false) THEN
    RAISE EXCEPTION 'Akun Anda tidak diizinkan melakukan presensi melalui komputer/laptop. Silakan gunakan HP atau APK Android.';
  END IF;

  SELECT * INTO v_school FROM public.schools WHERE "id" = v_school_id;
  IF v_school.latitude IS NULL OR v_school.longitude IS NULL THEN
    RAISE EXCEPTION 'Titik koordinat sekolah belum diatur oleh Admin.';
  END IF;

  -- VALIDASI PEMBATASAN PERANGKAT (DEVICE BINDING)
  v_lock_mode := COALESCE(v_school."teacherDeviceLockMode", 'WARN_ONLY');
  v_max_devices := COALESCE(v_school."maxTeacherDevices", 1);
  v_allow_shared := COALESCE(v_school."allowOneDeviceMultiTeacher", false);
  v_require_approval := COALESCE(v_school."requireAdminApprovalNewDevice", false);

  v_fp := COALESCE(
    NULLIF(trim(COALESCE(p_device_fingerprint, '')), ''),
    NULLIF(trim(COALESCE(p_device_telemetry->>'deviceFingerprint', '')), ''),
    NULLIF(trim(COALESCE(p_device_telemetry->>'deviceId', '')), '')
  );
  v_dev_name := COALESCE(
    NULLIF(trim(COALESCE(p_device_name, '')), ''),
    NULLIF(trim(COALESCE(p_device_telemetry->>'deviceName', '')), ''),
    NULLIF(trim(COALESCE(p_device_telemetry->>'model', '')), ''),
    'Perangkat Mobile'
  );
  v_dev_platform := COALESCE(NULLIF(trim(COALESCE(p_device_telemetry->>'deviceType', '')), ''), 'MOBILE');
  v_os_info := NULLIF(trim(COALESCE(p_device_telemetry->>'os', '')), '');
  v_app_ver := NULLIF(trim(COALESCE(p_device_telemetry->>'appVersion', '')), '');
  v_ip := COALESCE(public.extract_request_ip(), 'Tidak terdeteksi');
  v_ua := COALESCE(public.extract_request_user_agent(), 'Tidak terdeteksi');

  IF v_lock_mode <> 'OFF' AND NOT v_is_super THEN
    IF v_fp IS NULL THEN
      IF v_lock_mode = 'STRICT' THEN
        RAISE EXCEPTION 'Identitas perangkat (Device ID) tidak terbaca. Perbarui aplikasi atau aktifkan penyimpanan browser Anda.';
      ELSE
        v_flags := array_append(v_flags, 'MISSING_DEVICE_FINGERPRINT');
      END IF;
    ELSE
      IF NOT v_allow_shared THEN
        SELECT t."fullName" INTO v_other_owner_name
        FROM public.teacher_registered_devices d
        JOIN public.teachers t ON t."id" = d."teacherId"
        WHERE d."schoolId" = v_school_id
          AND d."deviceFingerprint" = v_fp
          AND d."teacherId" <> v_teacher.id
          AND d."status" = 'ACTIVE'
        LIMIT 1;

        IF v_other_owner_name IS NOT NULL THEN
          IF v_lock_mode = 'STRICT' THEN
            RAISE EXCEPTION 'Perangkat ini sudah terdaftar aktif atas nama PTK lain (%). Satu perangkat tidak diizinkan untuk beberapa akun.', v_other_owner_name;
          ELSE
            v_flags := array_append(v_flags, 'SHARED_DEVICE_DETECTED');
          END IF;
        END IF;
      END IF;

      SELECT * INTO v_dev_rec
      FROM public.teacher_registered_devices
      WHERE "schoolId" = v_school_id
        AND "teacherId" = v_teacher.id
        AND "deviceFingerprint" = v_fp
      FOR UPDATE;

      IF FOUND THEN
        IF v_dev_rec."status" = 'REVOKED' THEN
          IF v_lock_mode = 'STRICT' THEN
            RAISE EXCEPTION 'Perangkat ini telah diblokir/dicabut oleh Admin Sekolah (%). Hubungi Admin untuk pemulihan.',
              COALESCE(v_dev_rec."revokedReason", 'Kebijakan keamanan');
          ELSE
            v_flags := array_append(v_flags, 'REVOKED_DEVICE_USED');
          END IF;
        ELSIF v_dev_rec."status" = 'PENDING' THEN
          IF v_lock_mode = 'STRICT' THEN
            RAISE EXCEPTION 'Perangkat baru Anda (%) masih menunggu persetujuan Admin Sekolah / Kepala Sekolah sebelum dapat dipakai presensi.', v_dev_name;
          ELSE
            v_flags := array_append(v_flags, 'DEVICE_PENDING_APPROVAL');
          END IF;
        END IF;

        PERFORM set_config('erp.bypass_device_guard', 'on', true);
        UPDATE public.teacher_registered_devices
        SET
          "lastUsedAt" = v_now_utc,
          "lastIpAddress" = v_ip,
          "lastUserAgent" = v_ua,
          "deviceName" = COALESCE(NULLIF(v_dev_name, 'Perangkat Mobile'), "deviceName"),
          "appVersion" = COALESCE(v_app_ver, "appVersion"),
          "updatedAt" = v_now_utc
        WHERE "id" = v_dev_rec."id";
        PERFORM set_config('erp.bypass_device_guard', 'off', true);
      ELSE
        SELECT COUNT(*) INTO v_teacher_dev_count
        FROM public.teacher_registered_devices
        WHERE "schoolId" = v_school_id
          AND "teacherId" = v_teacher.id
          AND "status" IN ('ACTIVE', 'PENDING');

        IF v_teacher_dev_count >= v_max_devices THEN
          IF v_lock_mode = 'STRICT' THEN
            RAISE EXCEPTION 'Anda menggunakan perangkat baru, namun kuota maksimal perangkat terdaftar (% perangkat) sudah penuh. Minta Admin Sekolah untuk mereset perangkat lama Anda.', v_max_devices;
          ELSE
            v_flags := array_append(v_flags, 'UNREGISTERED_DEVICE_OVER_LIMIT');
          END IF;
        ELSE
          PERFORM set_config('erp.bypass_device_guard', 'on', true);
          INSERT INTO public.teacher_registered_devices (
            "schoolId", "teacherId", "userId", "deviceFingerprint",
            "deviceName", "devicePlatform", "osInfo", "appVersion",
            "status", "isPrimary", "lastIpAddress", "lastUserAgent",
            "registeredAt", "lastUsedAt", "approvedAt"
          ) VALUES (
            v_school_id, v_teacher.id, v_uid, v_fp,
            v_dev_name, v_dev_platform, v_os_info, v_app_ver,
            CASE WHEN v_require_approval THEN 'PENDING' ELSE 'ACTIVE' END,
            (v_teacher_dev_count = 0),
            v_ip, v_ua, v_now_utc, v_now_utc,
            CASE WHEN v_require_approval THEN NULL ELSE v_now_utc END
          );
          PERFORM set_config('erp.bypass_device_guard', 'off', true);

          IF v_require_approval THEN
            IF v_lock_mode = 'STRICT' THEN
              RAISE EXCEPTION 'Perangkat baru Anda (%) berhasil didaftarkan dan menunggu persetujuan Admin Sekolah / Kepala Sekolah.', v_dev_name;
            ELSE
              v_flags := array_append(v_flags, 'NEW_DEVICE_PENDING_APPROVAL');
            END IF;
          ELSE
            v_flags := array_append(v_flags, 'NEW_DEVICE_AUTO_REGISTERED');
          END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  v_flags := ARRAY(SELECT DISTINCT unnest(v_flags));
  v_enriched_telemetry := COALESCE(p_device_telemetry, '{}'::jsonb) || jsonb_build_object(
    'deviceFingerprint', v_fp,
    'deviceName', v_dev_name,
    'ipAddress', v_ip,
    'deviceLockMode', v_lock_mode
  );

  -- VALIDASI WAKTU, HARI LIBUR & RADIUS GPS
  v_timezone := public.get_school_timezone(v_school_id);
  v_now_local := v_now_utc AT TIME ZONE v_timezone;
  v_today := v_now_local::date;

  v_holiday_check := public.check_teacher_attendance_allowed(v_school_id, v_today);
  IF NOT COALESCE((v_holiday_check->>'allowed')::BOOLEAN, true) THEN
    RAISE EXCEPTION 'Presensi guru terkunci: %', COALESCE(v_holiday_check->>'reason', 'Hari Libur');
  END IF;

  v_distance := public.calculate_haversine_meters(
    p_lat, p_lng, v_school.latitude, v_school.longitude
  );

  IF v_distance > COALESCE(v_school."attendanceRadiusMeters", 200) THEN
    RAISE EXCEPTION 'Posisi Anda berada di luar radius sekolah (% meter dari batas % meter).',
      round(v_distance), COALESCE(v_school."attendanceRadiusMeters", 200);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_teacher.id::text || '|' || v_today::text, 0));

  SELECT * INTO v_existing
  FROM public.attendances
  WHERE "schoolId" = v_school_id
    AND "teacherId" = v_teacher.id
    AND "date" = v_today
    AND "type" = 'GURU'
  FOR UPDATE;

  IF p_mode = 'CHECK_IN' THEN
    IF v_existing.id IS NOT NULL THEN
      RAISE EXCEPTION 'Anda sudah memiliki catatan presensi hari ini (%).', v_existing.status;
    END IF;

    IF COALESCE(v_school."requireSelfieCheckIn", true) THEN
      IF p_selfie_path IS NULL OR trim(p_selfie_path) = '' THEN
        RAISE EXCEPTION 'Foto selfie wajib dilampirkan saat presensi datang.';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM storage.objects
        WHERE bucket_id = 'attendance-selfies'
          AND name = p_selfie_path
          AND (v_is_super OR public.is_own_school_storage_folder(name))
      ) THEN
        RAISE EXCEPTION 'Bukti foto selfie tidak ditemukan di server penyimpanan sekolah Anda.';
      END IF;
    END IF;

    v_start_parts := string_to_array(COALESCE(v_school."workStartTime", '07:30'), ':');
    v_deadline := date_trunc('day', v_now_local)
      + make_interval(
        hours => COALESCE(v_start_parts[1]::int, 7),
        mins => COALESCE(v_start_parts[2]::int, 30) + COALESCE(v_school."lateToleranceMinutes", 0),
        secs => 59
      );

    v_status := CASE WHEN v_now_local > v_deadline THEN 'TERLAMBAT' ELSE 'HADIR' END;

    PERFORM set_config('erp.bypass_attendance_guard', 'on', true);

    INSERT INTO public.attendances (
      "schoolId", "teacherId", "type", "date", "status",
      "checkInTime", "checkInLat", "checkInLng", "checkInDistance",
      "checkInAccuracy", "isCheckInMock", "checkInSelfieUrl",
      "securityFlags", "deviceTelemetry"
    ) VALUES (
      v_school_id, v_teacher.id, 'GURU', v_today, v_status,
      v_now_utc, p_lat, p_lng, round(v_distance),
      round(p_accuracy::numeric, 1), p_is_suspected_mock, p_selfie_path,
      v_flags, v_enriched_telemetry
    );

    PERFORM set_config('erp.bypass_attendance_guard', 'off', true);

    RETURN jsonb_build_object(
      'success', true,
      'mode', 'CHECK_IN',
      'status', v_status,
      'distance', round(v_distance),
      'serverTime', to_char(v_now_local, 'HH24:MI:SS'),
      'securityFlags', v_flags
    );
  END IF;

  IF v_existing.id IS NULL OR v_existing."checkInTime" IS NULL THEN
    RAISE EXCEPTION 'Anda belum melakukan Check-In masuk hari ini.';
  END IF;

  IF v_existing."checkOutTime" IS NOT NULL THEN
    RAISE EXCEPTION 'Anda sudah melakukan Check-Out pulang hari ini.';
  END IF;

  IF COALESCE(v_school."requireSelfieCheckOut", true) THEN
    IF p_selfie_path IS NULL OR trim(p_selfie_path) = '' THEN
      RAISE EXCEPTION 'Foto selfie wajib dilampirkan saat presensi pulang.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM storage.objects
      WHERE bucket_id = 'attendance-selfies'
        AND name = p_selfie_path
        AND (v_is_super OR public.is_own_school_storage_folder(name))
    ) THEN
      RAISE EXCEPTION 'Bukti foto selfie pulang tidak ditemukan di server penyimpanan sekolah Anda.';
    END IF;
  END IF;

  v_end_parts := string_to_array(COALESCE(v_school."workEndTime", '14:30'), ':');
  v_scheduled_end := date_trunc('day', v_now_local)
    + make_interval(
      hours => COALESCE(v_end_parts[1]::int, 14),
      mins => COALESCE(v_end_parts[2]::int, 30)
    );
  v_latest_ontime := v_scheduled_end + interval '30 minutes 59 seconds';

  v_notes := v_existing.notes;

  IF v_now_local < v_scheduled_end THEN
    IF length(v_clean_reason) < 10 THEN
      RAISE EXCEPTION 'Alasan pulang lebih awal wajib diisi minimal 10 karakter.';
    END IF;
    v_diff_mins := GREATEST(1, ceil(extract(epoch FROM (v_scheduled_end - v_now_local)) / 60.0)::int);
    v_notes := concat_ws(' | ', v_notes,
      format('[Pulang Lebih Awal] Pukul %s (jadwal %s, kurang %s menit) — Alasan: %s',
        to_char(v_now_local, 'HH24:MI'),
        COALESCE(v_school."workEndTime", '14:30'),
        v_diff_mins,
        v_clean_reason
      )
    );
  ELSIF v_now_local > v_latest_ontime THEN
    v_diff_mins := GREATEST(1, floor(extract(epoch FROM (v_now_local - v_scheduled_end)) / 60.0)::int);
    v_notes := concat_ws(' | ', v_notes,
      format('Pulang melewati jadwal pukul %s (jadwal %s, lewat %s menit)',
        to_char(v_now_local, 'HH24:MI'),
        COALESCE(v_school."workEndTime", '14:30'),
        v_diff_mins
      )
    );
  END IF;

  PERFORM set_config('erp.bypass_attendance_guard', 'on', true);

  UPDATE public.attendances
  SET
    "checkOutTime" = v_now_utc,
    "checkOutLat" = p_lat,
    "checkOutLng" = p_lng,
    "checkOutDistance" = round(v_distance),
    "checkOutAccuracy" = round(p_accuracy::numeric, 1),
    "isCheckOutMock" = p_is_suspected_mock,
    "checkOutSelfieUrl" = COALESCE(p_selfie_path, "checkOutSelfieUrl"),
    "notes" = v_notes,
    "securityFlags" = ARRAY(SELECT DISTINCT unnest(COALESCE("securityFlags", '{}'::text[]) || v_flags)),
    "deviceTelemetry" = COALESCE("deviceTelemetry", '{}'::jsonb) || jsonb_build_object('checkOut', v_enriched_telemetry)
  WHERE "id" = v_existing.id;

  PERFORM set_config('erp.bypass_attendance_guard', 'off', true);

  RETURN jsonb_build_object(
    'success', true,
    'mode', 'CHECK_OUT',
    'distance', round(v_distance),
    'serverTime', to_char(v_now_local, 'HH24:MI:SS'),
    'securityFlags', v_flags
  );
END;
$$;

-- 08. RLS POLICIES & GRANTS UNTUK TABEL & RPC BARU (DENGAN INITPLAN CACHING)
ALTER TABLE public.teacher_registered_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "teacher_devices_select" ON public.teacher_registered_devices;
CREATE POLICY "teacher_devices_select" ON public.teacher_registered_devices
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (
      "schoolId" = public.get_user_school_id()
      AND (
        public.is_school_admin()
        OR public.current_user_can_manage_users()
        OR EXISTS (
          SELECT 1 FROM public.teachers t
          WHERE t."id" = teacher_registered_devices."teacherId" AND t."userId" = (SELECT auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "teacher_devices_manage" ON public.teacher_registered_devices;
CREATE POLICY "teacher_devices_manage" ON public.teacher_registered_devices
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users())
  )
  WITH CHECK (
    public.is_super_admin()
    OR ("schoolId" = public.get_user_school_id() AND public.current_user_can_manage_users())
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.teacher_registered_devices TO authenticated;

GRANT EXECUTE ON FUNCTION public.record_user_login_activity(TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_password_change_activity(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_school_staff_security_summary(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_login_audit_logs(UUID, TEXT, UUID, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_password_audit_logs(UUID, TEXT, UUID, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_school_device_policy(UUID, TEXT, INTEGER, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_teacher_registered_devices(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manage_teacher_device(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_teacher_gps_attendance(
  TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
  TEXT, TEXT, BOOLEAN, TEXT[], JSONB, UUID, UUID, TEXT, TEXT
) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
