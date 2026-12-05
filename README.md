# SekolahERP — Sistem Manajemen Sekolah Multi-Tenant

**SekolahERP** adalah aplikasi Enterprise Resource Planning (ERP) dan Sistem Informasi Manajemen Sekolah berbasis web (PWA) dan Android (*Capacitor*) yang dirancang untuk ekosistem pendidikan Indonesia lintas jenjang (**TK, RA, SD, MI, SMP, MTs, SMA, MA, SMK, SLB, dan PKBM**).

Aplikasi ini terhubung langsung ke **Supabase Cloud (PostgreSQL, Auth, Hardened Row Level Security, Storage, dan Edge Functions)** dengan isolasi data ketat per satuan pendidikan (`schoolId`).

---

## Fitur Utama

### 1. Arsitektur Multi-Tenant, Autentikasi & Keamanan
* **Isolasi Data Per Sekolah (`schoolId`)**: Seluruh transaksi dan master data dilindungi kebijakan *Row Level Security* (RLS) PostgreSQL serta *composite foreign key* lintas tenant.
* **Login Multi-Identitas**: Mendukung masuk menggunakan **Email, NUPTK, NIP, NIK, NISN, atau NIS** melalui fungsi RPC server-side, dilengkapi konsol pemilihan sekolah (`TenantSelector`) dan paksaan ganti kata sandi pada login pertama (`ForceChangePasswordPage`).
* **Multi-Role & Tugas Tambahan**: Mendukung peran utama (`role`) dan peran rangkap (`additionalRoles`) yang tersinkronisasi otomatis dengan tugas tambahan PTK (Wali Kelas, Kepala Lab, Kepala Perpustakaan, Bendahara, dll.).
* **Panel Audit Keamanan (`SecurityAuditPanel`)**: Pemantauan riwayat login, alamat IP, perangkat (*device fingerprint*), serta log perubahan/reset kata sandi staf sekolah.

### 2. Master Akademik, Siswa, PTK & Rapor
* **Master Akademik & Branding Sekolah**: Pengelolaan profil sekolah, titik koordinat GPS & radius absensi, *branding* kop/logo sekolah, tahun ajaran, semester (`GANJIL`/`GENAP`), rombongan belajar/kelas, dan mata pelajaran.
* **Manajemen Siswa & Kesejahteraan**: Profil siswa standar Dapodik, riwayat kelas, data orang tua/wali, atribut kesejahteraan (**KIP, KKS, PKH, DTKS, dan Desil 1–10**), impor/ekspor massal Excel, serta cetak kartu pelajar dilengkapi **QR Code** dan **Barcode Code-128**.
* **Manajemen Guru & Tendik (PTK)**: CRUD lengkap data PTK, status kepegawaian, sertifikasi, dan pemetaan pembagian tugas mengajar per mata pelajaran dan kelas.
* **Nilai & Rapor Kurikulum Merdeka (`grades`)**: Input nilai sumatif/formatif, penghitungan nilai akhir otomatis, generator rapor PDF (`jsPDF` + `AutoTable`), serta portal nilai untuk siswa dan orang tua.

### 3. Presensi Cerdas, Kiosk & Manajemen Cuti Resmi
* **Presensi Siswa & Mode Kiosk (`attendance`)**: Input presensi harian kelas (`HADIR`, `SAKIT`, `IZIN`, `ALPA`) dan mode Kiosk pemindai QR/Barcode (`html5-qrcode`) dengan integrasi notifikasi WhatsApp.
* **Presensi Mandiri Guru & Tendik (`teacher-attendance`)**: Validasi lokasi GPS berbasis rumus Haversine terhadap radius sekolah, deteksi *anti-cheat* (mock GPS/perangkat), bukti foto kamera, peta interaktif Leaflet, dan rekap laporan bulanan.
* **Kalender Libur Terintegrasi**: Manajemen hari libur nasional, cuti bersama, kalender Jawa, sinkronisasi API/impor Excel, serta penguncian otomatis presensi pada hari libur (`useHolidayLock`).
* **Pengajuan Cuti & Izin Resmi Guru (`teacher-leave`)**: Pengajuan cuti/izin terstruktur dengan kontrol kuota, alur persetujuan pimpinan, penunjukan guru pengganti, dan sinkronisasi otomatis ke tabel presensi agar tidak terjadi duplikasi data.

### 4. Penjadwalan, Keuangan & Portal Pengguna
* **Jadwal Pelajaran (`schedules`)**: Penyusunan jadwal mengajar per kelas, hari, jam pelajaran, guru pengampu, dan ruangan dengan validasi pencegahan bentrok jadwal.
* **Keuangan & Laporan (`finance`, `reports`)**: Ringkasan tagihan, pembayaran iuran siswa, dan rekapitulasi laporan operasional sekolah.
* **Portal Multi-Peran (`dashboard`)**: Tampilan khusus untuk **Admin/Operator Sekolah**, **Guru/PTK**, **Siswa**, dan **Orang Tua/Wali**.

---

## Tech Stack

### Frontend & Mobile
* **Core**: React 19, TypeScript 6, Vite 8
* **UI & Styling**: Tailwind CSS v4, Radix UI Primitives, Lucide Icons, Framer Motion, Sonner
* **State & Data Fetching**: TanStack Query v5 (cache terisolasi per `schoolId`), Zustand v5
* **Form & Validasi**: React Hook Form + Zod
* **Peta, Pemindai & Dokumen**: Leaflet & React-Leaflet, `html5-qrcode`, `jsPDF` + `jspdf-autotable`, `xlsx` (SheetJS), Recharts
* **PWA & Native Android**: `vite-plugin-pwa`, Capacitor 8 (`@capacitor/android`, package `id.sekolah.erp`)

### Backend, Database & Otomasi
* **Database & Auth**: Supabase Cloud (PostgreSQL + Supabase Auth + Hardened RLS + Security Definer RPC)
* **Serverless & Edge**: Supabase Edge Functions (`Deno` — manajemen akun & reset password) dan Vercel Serverless (`api/client-meta.ts`)
* **CI/CD**: GitHub Actions (`.github/workflows/deploy.yml` dan `supabase-keep-alive.yml`)

---

## Arsitektur & Struktur Direktori

```mermaid
graph TD
    subgraph Client ["Frontend Web PWA & Android (Capacitor 8)"]
        UI["Pages & UI Components (React 19 + Tailwind v4)"]
        Store["Global State (Zustand) & Query Cache (TanStack Query)"]
        Services["Domain Services (src/modules/*/services)"]
        Utils["GPS Haversine, Anti-Cheat, Barcode/QR & PDF Generator"]
        UI --> Store
        UI --> Services
        UI --> Utils
    end

    subgraph Edge ["Serverless & Edge Layer"]
        Vercel["Vercel Function (api/client-meta.ts)"]
        SupaEdge["Supabase Edge Functions (create-user, generate-accounts, reset-password, dll)"]
    end

    subgraph Supabase ["Supabase Cloud (PostgreSQL)"]
        Auth["Supabase Auth & Multi-Role"]
        DB[("PostgreSQL (38 Tables + Hardened RLS)")]
        RPC["Security Definer RPCs & Triggers"]
        Storage["Storage Buckets"]
    end

    Services --> Auth
    Services --> DB
    Services --> RPC
    Services --> Storage
    Services --> SupaEdge
    Services --> Vercel
```

```text
sekolah-erp/
├── .github/workflows/        # CI/CD deployment & Supabase keep-alive scheduler
├── android/                  # Project native Android (Capacitor 8 - id.sekolah.erp)
├── api/                      # Vercel serverless endpoint (client-meta.ts)
├── public/                   # Aset statis & ikon Progressive Web App (PWA)
├── supabase/
│   ├── config.toml           # Konfigurasi Supabase CLI
│   └── functions/            # Edge Functions (create-user, delete-user, generate-accounts-from-master, reset-password, dll)
├── src/
│   ├── app/                  # Root App, ErrorBoundary & global providers
│   ├── components/           # Layout (Header, Sidebar, MainLayout), Peta Leaflet & komponen UI Radix
│   ├── config/               # Konfigurasi environment (env.ts)
│   ├── constants/            # Konstanta jenjang sekolah, hak akses, dan lokalisasi (ID/EN)
│   ├── hooks/                # Custom hooks global (usePermission, useTeacherScope, dll)
│   ├── lib/                  # Formatter laporan
│   ├── modules/              # 15 Modul Bisnis Domain-Driven:
│   │   ├── academic/         # Profil sekolah, branding, tahun ajaran, kelas
│   │   ├── admin/            # Manajemen user, multi-role & SecurityAuditPanel
│   │   ├── attendance/       # Presensi siswa, Kiosk QR/Barcode, kalender libur & pengaturan WA
│   │   ├── auth/             # Login multi-ID, TenantSelector & ForceChangePassword
│   │   ├── dashboard/        # Dashboard Admin, Guru, Siswa & Orang Tua
│   │   ├── finance/          # Manajemen tagihan & pembayaran siswa
│   │   ├── grades/           # Penilaian & generator rapor PDF Kurikulum Merdeka
│   │   ├── profile/          # Profil & keamanan akun pengguna aktif
│   │   ├── reports/          # Rekapitulasi laporan terpadu
│   │   ├── schedules/        # Jadwal pelajaran & deteksi bentrok
│   │   ├── students/         # Master siswa, Dapodik import & cetak kartu QR/Barcode
│   │   ├── subjects/         # Master mata pelajaran
│   │   ├── teacher-attendance/ # Presensi GPS/selfie guru, peta Leaflet & log harian
│   │   ├── teacher-leave/    # Pengajuan, kuota & persetujuan cuti/izin resmi guru
│   │   └── teachers/         # Master PTK & pembagian tugas mengajar
│   ├── routes/               # Konfigurasi routing & proteksi role
│   ├── services/             # Supabase client, HTTP client & security audit service
│   ├── stores/               # Zustand stores (notifikasi & state UI)
│   ├── styles/               # Global CSS & styling presensi
│   ├── types/                # Definisi tipe TypeScript global & permission
│   └── utils/                # Device fingerprinting, deteksi platform & formatter
└── server/                   # [Legacy] Arsip backend awal NestJS + Prisma (tidak dipakai di produksi)
```

---

## Panduan Menjalankan Proyek (Lokal)

### 1. Prasyarat
* Node.js v20 atau v22 LTS
* npm v10+
* Akun dan proyek aktif di Supabase Cloud

### 2. Konfigurasi Environment
Salin file `.env.example` menjadi `.env` di direktori root:

```bash
cp .env.example .env
```

Isi variabel environment sesuai kredensial proyek Supabase Anda:

```env
VITE_APP_NAME=SekolahERP
VITE_APP_VERSION=1.0.0
VITE_ENABLE_MOCK=false
VITE_ENABLE_DEBUG=false

VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 3. Instalasi & Menjalankan Server Development

```bash
npm install
npm run dev
```

Aplikasi dapat diakses melalui browser di `http://localhost:5173`.

### 4. Pemeriksaan Lint & Build Produksi

```bash
npm run lint
npm run build
```

---

## Setup Backend Supabase
* **Database & RLS**: Jalankan skrip migrasi SQL versi produksi terbaru (skema 38 tabel dengan RLS aktif di seluruh tabel) pada **Supabase Dashboard > SQL Editor**.
* **Storage Buckets**: Pastikan bucket penyimpanan (seperti foto selfie presensi, lampiran izin/cuti, dan aset branding sekolah) telah dikonfigurasi dengan kebijakan akses yang sesuai.
* **Edge Functions**: Deploy seluruh fungsi di `supabase/functions/` menggunakan Supabase CLI (`supabase functions deploy`) dan atur secrets (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) di dashboard Supabase.

---

## Setup Frontend Deployment (Vercel)

Instal Vercel CLI:
```bash
npm install -g vercel
```

Login:
```bash
vercel login
```

Deploy proyek:
```bash
vercel --prod
```

---

## Build Aplikasi Android (Capacitor)

```bash
# 1. Kompilasi aplikasi web ke folder dist/
npm run build

# 2. Sinkronkan hasil build ke proyek native Android
npx cap sync android

# 3. Buka proyek di Android Studio untuk build APK / AAB
npx cap open android
```

---

## Lisensi
Hak Cipta © 2026 Tim Pengembang SekolahERP. Seluruh hak cipta dilindungi undang-undang.