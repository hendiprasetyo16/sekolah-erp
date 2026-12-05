# Rencana Implementasi: SekolahERP (Multi-Tenant School ERP)

## 1. Tujuan & Prinsip Arsitektur

1. **Isolasi Multi-Tenant Ketat (`schoolId`)**: Seluruh data akademik, kepegawaian, presensi, penilaian, dan keuangan dipisahkan per satuan pendidikan di lapisan database (PostgreSQL Row Level Security & *composite foreign keys*) maupun lapisan *client cache*.
2. **Dukungan Lintas Jenjang & Multi-Role**: Mendukung 11 jenjang pendidikan (**TK, RA, SD, MI, SMP, MTs, SMA, MA, SMK, SLB, PKBM**) beserta pemetaan tingkat kelas (`0–12`) dan peran ganda PTK (`role` utama + `additionalRoles`).
3. **Keamanan & Kepatuhan Data Pribadi**: Data pribadi anak/siswa dan PTK dilindungi dengan prinsip *least privilege*, validasi server-side melalui *Security Definer RPC* dan Edge Functions, serta pencatatan log audit keamanan sesuai prinsip perlindungan data pribadi (UU PDP).

### Standar Wajib Pengembangan
* **Filter `schoolId` Eksplisit**: Setiap kueri tabel operasional wajib menyertakan filter `schoolId` aktif selain proteksi RLS di database.
* **Isolasi Cache TanStack Query**: Seluruh *query key* wajib menyertakan `schoolId` (contoh: `['teacher-leave', schoolId, activeYearId]`) untuk mencegah kebocoran tampilan data saat pengguna berpindah sekolah.
* **Migrasi SQL Idempoten**: Setiap perubahan skema database ditulis secara idempoten (`IF NOT EXISTS`, `CREATE OR REPLACE`) dan diakhiri `NOTIFY pgrst, 'reload schema'` tanpa menghapus data produksi.
* **Single Source of Truth**: Gunakan konstanta terpusat di `src/constants/school.constants.ts` dan `src/constants/permissions.ts` untuk validasi jenjang dan otorisasi menu.

---

## 2. Roadmap & Tahapan Eksekusi

### Fase 1: Fondasi Database, Multi-Tenant Auth & Master Data — Selesai
* **Skema Database Produksi (v22.9 / v23)**: 38 tabel relasional dengan 100% RLS aktif, indeks performa, *triggers* otomatis, fungsi RPC *Security Definer*, dan 5 *Storage buckets*.
* **Autentikasi & Multi-Tenant (`auth`)**: Login fleksibel (Email/NUPTK/NIP/NIK/NISN/NIS), pemilihan sekolah (`TenantSelector`), dan paksaan ganti kata sandi awal (`ForceChangePasswordPage`).
* **Master Akademik & Mata Pelajaran (`academic`, `subjects`)**: Profil sekolah (koordinat GPS & radius), *branding* sekolah, tahun ajaran, semester, kelas/rombel, dan mata pelajaran.
* **Master Siswa & PTK (`students`, `teachers`)**: CRUD lengkap standar Dapodik, kesejahteraan/PIP/Desil, impor/ekspor Excel, cetak kartu pelajar QR/Barcode, dan pembagian tugas mengajar PTK.

### Fase 2: Operasional Harian (Jadwal, Presensi Siswa/Guru & Cuti Resmi) — Selesai
* **Jadwal Pelajaran (`schedules`)**: Penyusunan jadwal per kelas, hari, jam, guru, dan ruangan dengan deteksi bentrok otomatis.
* **Presensi Siswa & Kiosk (`attendance`)**: Presensi harian per kelas, Kiosk pemindai QR/Barcode (`html5-qrcode`), kalender libur nasional & kalender Jawa (`useHolidayLock`), pengaturan akses desktop guru, serta integrasi WhatsApp.
* **Presensi Mandiri Guru & Tendik (`teacher-attendance`)**: Presensi GPS (rumus Haversine), modul *anti-cheat*, kamera selfie, peta interaktif Leaflet, log harian, dan laporan rekapitulasi.
* **Manajemen Cuti & Izin Resmi Guru (`teacher-leave`)**: Pengajuan izin/cuti non-redundan (terpisah dari `SAKIT` harian agar tidak duplikat), manajemen kuota cuti, persetujuan pimpinan, penunjukan guru pengganti, dan sinkronisasi otomatis ke tabel `attendances`.

### Fase 3: Penilaian Kurikulum Merdeka, Keuangan, Portal & Audit Keamanan — Selesai
* **Nilai & Rapor (`grades`)**: Pengelolaan penilaian Kurikulum Merdeka dan cetak rapor PDF (`reportPdfGenerator.ts`), serta tampilan nilai di portal siswa/orang tua (`PortalGradesPage`).
* **Portal Multi-Peran (`dashboard`, `profile`)**: Dashboard khusus Admin, Guru, Siswa, dan Orang Tua/Wali beserta pengelolaan profil pengguna.
* **Keuangan & Laporan (`finance`, `reports`)**: Dashboard pengelolaan tagihan/pembayaran siswa serta pusat laporan rekapitulasi sekolah.
* **Manajemen User & Audit Keamanan (`admin`)**: Pengelolaan akun massal dari master data (`generate-accounts-from-master`), sinkronisasi multi-role, dan `SecurityAuditPanel` untuk memantau riwayat login, IP, dan aktivitas kata sandi.

### Fase 4: Stabilisasi Produksi, Audit Menyeluruh & Pembersihan Legacy — Berjalan
* **Audit Keamanan & Sinkronisasi Antar-Modul**: Verifikasi ulang seluruh kebijakan RLS, integritas relasi PostgREST, edge case sinkronisasi `teacher-leave` ↔ `teacher-attendance`, dan pembersihan rute placeholder yang tidak relevan.
* **Pembersihan Arsip Legacy**: Menghapus atau mengarsipkan folder `server/` (NestJS/Prisma awal) setelah memastikan tidak ada referensi tersisa di skrip build maupun CI/CD.
* **Optimasi Performa Frontend**: Audit ukuran *bundle* Vite, *code-splitting* per modul rute, dan efisiensi kueri Supabase pada data siswa/presensi skala besar.

### Fase 5: Distribusi Android APK & Ekspansi Modul Lanjutan — Terjadwal
* **Rilis Android Produksi (Capacitor 8)**: Pengujian menyeluruh izin kamera, GPS akurasi tinggi, dan penyimpanan lokal pada perangkat Android fisik, diikuti konfigurasi *signing keystore* untuk rilis APK/AAB produksi.
* **Ekspansi Modul Administrasi Tambahan (Opsional)**: Pembangunan antarmuka frontend untuk modul pendukung yang tabelnya sudah tersedia di skema database (Inventaris/Sarpras, Perpustakaan, dan Persuratan TU) sesuai prioritas sekolah pengguna.