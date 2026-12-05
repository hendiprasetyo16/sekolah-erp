# Status Pengembangan SekolahERP

## Ringkasan Eksekutif

**SekolahERP** berjalan pada arsitektur *serverless* **React 19 + Vite 8 + TypeScript 6** di sisi frontend/PWA, dibungkus dengan **Capacitor 8** untuk aplikasi Android (`id.sekolah.erp`), serta didukung **Supabase Cloud (PostgreSQL + Auth + Hardened RLS + Edge Functions)** dan **Vercel** di sisi backend.

* **Database & Keamanan Backend (Supabase PostgreSQL v22.9 / v23):** Selesai dan aktif di produksi (**38 tabel relasional**, **100% RLS aktif / 0 tabel tanpa RLS**, *triggers* otomatis, *Security Definer RPCs*, dan **5 Storage buckets**).
* **Aplikasi Frontend (`src/modules/`):** Seluruh **15 modul domain utama** telah terimplementasi dan terhubung ke Supabase. Fokus pengembangan saat ini bergeser ke **audit stabilitas lintas modul, optimasi performa, dan pembersihan kode legacy**.

---

## Status Modul Frontend (`src/modules/`)

| No | Modul | Direktori | Status | Keterangan Fitur Terimplementasi |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **Autentikasi & Tenant** | `src/modules/auth` | Selesai | Login multi-ID (Email/NUPTK/NIP/NIK/NISN/NIS), `TenantSelector`, `ForceChangePasswordPage`. |
| 2 | **Dashboard & Portal** | `src/modules/dashboard` | Selesai | `AdminDashboard`, `StudentDashboard`, `ParentDashboard`, dan `PortalSubPages`. |
| 3 | **Master Akademik** | `src/modules/academic` | Selesai | Profil sekolah, *branding* kop/logo, tahun ajaran, semester, dan manajemen rombel/kelas. |
| 4 | **Mata Pelajaran** | `src/modules/subjects` | Selesai | Pengelolaan master mata pelajaran per jenjang dan kurikulum sekolah. |
| 5 | **Manajemen Siswa** | `src/modules/students` | Selesai | CRUD siswa Dapodik, kesejahteraan/PIP/Desil, impor Excel, cetak kartu QR & Code-128. |
| 6 | **Manajemen PTK / Guru** | `src/modules/teachers` | Selesai | CRUD guru & tendik, status kepegawaian, serta pembagian tugas mengajar mapel/kelas. |
| 7 | **Admin & Audit Keamanan** | `src/modules/admin` | Selesai | Manajemen user, multi-role, dan `SecurityAuditPanel` (log login, IP & reset password). |
| 8 | **Jadwal Pelajaran** | `src/modules/schedules` | Selesai | Dashboard jadwal mengajar, modal form jadwal, dan validasi anti-bentrok. |
| 9 | **Presensi Siswa & Kiosk** | `src/modules/attendance` | Selesai | Presensi kelas, Kiosk QR/Barcode, kalender libur nasional/Jawa, kontrol desktop & WA. |
| 10 | **Presensi GPS Guru** | `src/modules/teacher-attendance` | Selesai | Presensi mandiri GPS (Haversine), *anti-cheat*, kamera selfie, peta Leaflet, log & laporan. |
| 11 | **Cuti & Izin Guru** | `src/modules/teacher-leave` | Selesai | Pengajuan izin/cuti resmi, panel kuota, modal persetujuan, dan sinkronisasi presensi. |
| 12 | **Nilai & Rapor** | `src/modules/grades` | Selesai | Input nilai Kurikulum Merdeka, generator rapor PDF (`reportPdfGenerator`), dan portal nilai. |
| 13 | **Keuangan** | `src/modules/finance` | Selesai | Dashboard pengelolaan tagihan iuran dan pencatatan pembayaran siswa. |
| 14 | **Laporan Terpadu** | `src/modules/reports` | Selesai | Pusat rekapitulasi laporan operasional sekolah. |
| 15 | **Profil Pengguna** | `src/modules/profile` | Selesai | Pengaturan profil akun dan pembaruan kata sandi mandiri. |

---

## Status Infrastruktur Backend, Serverless & CI/CD

| Komponen | Lokasi | Status | Detail |
| :--- | :--- | :---: | :--- |
| **PostgreSQL Schema & RLS** | Supabase Cloud (v22.9 / v23) | Aktif | 38 tabel, isolasi `schoolId`, RLS aktif di semua tabel, RPC *Security Definer*, dan 5 *buckets*. |
| **Supabase Edge Functions** | `supabase/functions/*` | Aktif | `create-user`, `delete-user`, `delete-users-by-role`, `generate-accounts-from-master`, `reset-password`, dan layanan notifikasi. |
| **Vercel Serverless API** | `api/client-meta.ts` | Aktif | Pengambilan metadata klien (IP & informasi request) untuk audit keamanan login. |
| **GitHub Actions Workflows** | `.github/workflows/*` | Aktif | Otomasi deployment (`deploy.yml`) dan penjadwalan *keep-alive* Supabase (`supabase-keep-alive.yml`). |
| **Capacitor Android App** | `android/` (`id.sekolah.erp`) | Siap Build | Wrapper Android Capacitor 8 untuk akses kamera dan GPS native. |
| **Backend NestJS + Prisma** | `server/` | Legacy | Arsip backend lama sebelum migrasi penuh ke Supabase; dijadwalkan untuk dibersihkan/diarsipkan. |

---

## Prioritas Pekerjaan Saat Ini (Fase 4 — Stabilisasi & Hardening)

| Prioritas | Target Pekerjaan | Keterangan |
| :---: | :--- | :--- |
| **1** | **Audit Lintas Modul & Rute** | Memastikan seluruh rute di `src/routes/index.tsx` bersih dari halaman *placeholder* lama dan seluruh *query key* terisolasi per `schoolId`. |
| **2** | **Sinkronisasi Akhir Cuti & Presensi** | Uji regresi alur pengajuan cuti (`teacher-leave`) terhadap status kehadiran harian (`teacher-attendance`) dan penguncian hari libur (`useHolidayLock`). |
| **3** | **Pembersihan Folder `server/`** | Menghapus folder legacy `server/` dari repositori utama setelah memastikan tidak ada dependensi yang memakainya. |
| **4** | **Optimasi Bundle & Rilis APK** | Pemecahan *chunk* build Vite (`manualChunks`) untuk mempercepat waktu muat mobile/PWA serta kompilasi APK rilis teruji. |

---

## Arsitektur Sistem Terkini

```mermaid
graph TB
    subgraph Frontend["Frontend PWA & Android (React 19 + Vite 8 + Capacitor 8)"]
        CORE["Core & Master: Auth, Dashboard, Academic, Subjects, Students, Teachers, Admin/Audit"]
        OPS["Operasional: Schedules, Student Attendance/Kiosk, Teacher GPS Attendance, Teacher Leave"]
        FIN["Akademik Lanjut & Keuangan: Grades/Raport PDF, Finance, Reports, Profile"]
    end

    subgraph Serverless["Edge & Serverless"]
        EDGE["Supabase Edge Functions (Deno)"]
        VERCEL["Vercel Serverless (api/client-meta.ts)"]
    end

    subgraph Supabase["Supabase Cloud (PostgreSQL v22.9 / v23)"]
        AUTH["Supabase Auth & Multi-Role"]
        RPC["Security Definer RPCs & Triggers"]
        RLS["Hardened RLS Multi-Tenant (100% Tables)"]
        DB[("38 Tables + 5 Storage Buckets")]
    end

    CORE --> AUTH
    CORE --> RLS
    OPS --> RPC
    OPS --> RLS
    FIN --> RLS
    CORE --> EDGE
    CORE --> VERCEL
    AUTH --> DB
    RPC --> DB
    RLS --> DB

Panduan Pembaruan & Build File APK Android
Setiap kali melakukan perubahan pada kode sumber di src/, jalankan urutan perintah berikut untuk memperbarui aplikasi Android:

1. **Install Dependencies**
   npm install

2. **Build Project**
   npm run build

3. **Rebuild Android App**
   npx cap sync
   npx cap sync android

4. **Run in Emulator/Device**
   npx cap open android

Di dalam Android Studio:

1. Hubungkan perangkat Android melalui USB (USB Debugging aktif) atau jalankan Emulator.
2. Pilih menu Build > Build Bundle(s) / APK(s) > Build APK(s) untuk pengujian internal, atau Generate Signed Bundle / APK untuk distribusi produksi.

atau

Perintah Lengkap (Copy-Paste)
Jika Anda sudah berada di folder root proyek:

bash
# 1. Install dependencies (jika ada perubahan)
npm install

# 2. Build React app
npm run build

# 3. Sync ke Android Capacitor
npx cap sync android

# 4. Buka Android Studio
npx cap open android
Setelah terbuka di Android Studio, pilih Build > Build APK(s) di menu atas untuk membuat file APK.