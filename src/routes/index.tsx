// src/routes/index.tsx
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MainLayout } from '@/components/layouts/MainLayout';
import { LoginPage } from '@/modules/auth/pages/LoginPage';
import { useAuthStore } from '@/modules/auth/store/auth.store';
import { getEffectiveRoles } from '@/modules/admin/types/user-management.types';
import { resolvePostLoginRedirectPath } from '@/utils/devicePlatform';

// ============================================================================
// LAZY-LOADED PAGES (Code-splitting per rute untuk mempercepat muat PWA & APK)
// ============================================================================
const ForceChangePasswordPage = lazy(() =>
  import('@/modules/auth/pages/ForceChangePasswordPage').then((m) => ({
    default: m.ForceChangePasswordPage,
  }))
);
const ProfilePage = lazy(() =>
  import('@/modules/profile/pages/ProfilePage').then((m) => ({
    default: m.ProfilePage,
  }))
);

// Dashboards & Portal
const AdminDashboard = lazy(() =>
  import('@/modules/dashboard/pages/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  }))
);
const StudentDashboard = lazy(() =>
  import('@/modules/dashboard/pages/StudentDashboard').then((m) => ({
    default: m.StudentDashboard,
  }))
);
const ParentDashboard = lazy(() =>
  import('@/modules/dashboard/pages/ParentDashboard').then((m) => ({
    default: m.ParentDashboard,
  }))
);
const PortalSchedulePage = lazy(() =>
  import('@/modules/dashboard/pages/PortalSubPages').then((m) => ({
    default: m.PortalSchedulePage,
  }))
);
const PortalAttendancePage = lazy(() =>
  import('@/modules/dashboard/pages/PortalSubPages').then((m) => ({
    default: m.PortalAttendancePage,
  }))
);
const PortalFinancePage = lazy(() =>
  import('@/modules/dashboard/pages/PortalSubPages').then((m) => ({
    default: m.PortalFinancePage,
  }))
);
const PortalGradesPage = lazy(() => import('@/modules/grades/pages/PortalGradesPage'));

// Academic & Subjects
const MasterSettingsPage = lazy(() =>
  import('@/modules/academic/pages/MasterSettingsPage').then((m) => ({
    default: m.MasterSettingsPage,
  }))
);
const ClassFormPage = lazy(() =>
  import('@/modules/academic/pages/ClassFormPage').then((m) => ({
    default: m.ClassFormPage,
  }))
);
const SubjectsPage = lazy(() => import('@/modules/subjects/pages/SubjectsPage'));

// Students
const StudentListPage = lazy(() =>
  import('@/modules/students/pages/StudentListPage').then((m) => ({
    default: m.StudentListPage,
  }))
);
const StudentFormPage = lazy(() =>
  import('@/modules/students/pages/StudentFormPage').then((m) => ({
    default: m.StudentFormPage,
  }))
);
const StudentDetailPage = lazy(() =>
  import('@/modules/students/pages/StudentDetailPage').then((m) => ({
    default: m.StudentDetailPage,
  }))
);
const StudentCardPrintPage = lazy(() =>
  import('@/modules/students/pages/StudentCardPrintPage').then((m) => ({
    default: m.StudentCardPrintPage,
  }))
);

// Teachers
const TeacherListPage = lazy(() =>
  import('@/modules/teachers/pages/TeacherListPage').then((m) => ({
    default: m.TeacherListPage,
  }))
);
const TeacherFormPage = lazy(() => import('@/modules/teachers/pages/TeacherFormPage'));
const TeacherDetailPage = lazy(() => import('@/modules/teachers/pages/TeacherDetailPage'));

// Grades, Schedules, Finance & Reports
const GradesAndReportPage = lazy(() => import('@/modules/grades/pages/GradesAndReportPage'));
const ScheduleDashboardPage = lazy(() => import('@/modules/schedules/pages/ScheduleDashboardPage'));
const FinanceDashboardPage = lazy(() => import('@/modules/finance/pages/FinanceDashboardPage'));
const ReportsDashboardPage = lazy(() => import('@/modules/reports/pages/ReportsDashboardPage'));

// Admin & Users
const UserManagementPage = lazy(() =>
  import('@/modules/admin/pages/UserManagementPage').then((m) => ({
    default: m.UserManagementPage,
  }))
);

// Attendance & Teacher Leave
const AttendanceDashboardPage = lazy(() =>
  import('@/modules/attendance/pages/AttendanceDashboardPage').then((m) => ({
    default: m.AttendanceDashboardPage,
  }))
);
const StudentClassAttendancePage = lazy(() =>
  import('@/modules/attendance/pages/StudentClassAttendancePage').then((m) => ({
    default: m.StudentClassAttendancePage,
  }))
);
const TeacherAttendancePage = lazy(() =>
  import('@/modules/attendance/pages/TeacherAttendancePage').then((m) => ({
    default: m.TeacherAttendancePage,
  }))
);
const TeacherLeavePage = lazy(() =>
  import('@/modules/teacher-leave/pages/TeacherLeavePage').then((m) => ({
    default: m.TeacherLeavePage,
  }))
);
const DailyQuotesManagePage = lazy(() =>
  import('@/modules/attendance/pages/DailyQuotesManagePage').then((m) => ({
    default: m.DailyQuotesManagePage,
  }))
);
const StudentKioskPage = lazy(() =>
  import('@/modules/attendance/pages/StudentKioskPage').then((m) => ({
    default: m.StudentKioskPage,
  }))
);
const AttendanceSettingsPage = lazy(() =>
  import('@/modules/attendance/pages/AttendanceSettingsPage').then((m) => ({
    default: m.AttendanceSettingsPage,
  }))
);

// Placeholders (Modul fase lanjutan)
const InventoryPlaceholder = lazy(() =>
  import('./placeholder-pages').then((m) => ({ default: m.InventoryPlaceholder }))
);
const LibraryPlaceholder = lazy(() =>
  import('./placeholder-pages').then((m) => ({ default: m.LibraryPlaceholder }))
);
const AdminPlaceholder = lazy(() =>
  import('./placeholder-pages').then((m) => ({ default: m.AdminPlaceholder }))
);
const ScholarshipsPlaceholder = lazy(() =>
  import('./placeholder-pages').then((m) => ({ default: m.ScholarshipsPlaceholder }))
);

// ============================================================================
// DAFTAR HAK AKSES ROLE (Diselaraskan dengan Sidebar.tsx & SQL v22.3+)
// ============================================================================
const CORE_ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR'] as const;
const CLASS_EDITOR_ROLES = CORE_ADMIN_ROLES;
const ACADEMIC_STAFF_ROLES = [...CORE_ADMIN_ROLES, 'WALI_KELAS', 'GURU', 'STAFF_TU'] as const;
const GRADES_STAFF_ROLES = [...CORE_ADMIN_ROLES, 'WALI_KELAS', 'GURU'] as const;
const FINANCE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'BENDAHARA'] as const;
const INVENTORY_ROLES = ['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'STAFF_SARPRAS'] as const;
const LIBRARY_ROLES = ['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'STAFF_PERPUS'] as const;
const TU_ROLES = [...CORE_ADMIN_ROLES, 'STAFF_TU'] as const;
const USER_MANAGEMENT_ROLES = ['SUPER_ADMIN', 'ADMIN', 'OPERATOR', 'STAFF_TU'] as const;
const REPORT_ROLES = [...CORE_ADMIN_ROLES, 'BENDAHARA'] as const;
const ATTENDANCE_RECAP_ROLES = [...CORE_ADMIN_ROLES, 'WALI_KELAS', 'GURU'] as const;
const PORTAL_ROLES = ['SISWA', 'ORANG_TUA'] as const;
const KIOSK_OPERATOR_ROLES = ACADEMIC_STAFF_ROLES;

const ATTENDANCE_GPS_ROLES = [
  'SUPER_ADMIN',
  'KEPALA_SEKOLAH',
  'OPERATOR',
  'WALI_KELAS',
  'GURU',
  'STAFF_TU',
  'STAFF_SARPRAS',
  'STAFF_PERPUS',
  'BENDAHARA',
] as const;

// ADMIN disertakan agar dapat mengelola/menyetujui pengajuan cuti tanpa wajib membuka absensi GPS harian
const LEAVE_ACCESS_ROLES = [...ATTENDANCE_GPS_ROLES, 'ADMIN'] as const;

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[50vh] w-full items-center justify-center p-6"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <span className="text-xs font-medium text-muted-foreground">Memuat halaman...</span>
      </div>
    </div>
  );
}

function useCombinedRoles(): string[] {
  const { user, getEffectiveRoles: storeGetEffectiveRoles } = useAuthStore();
  return Array.from(new Set<string>([...getEffectiveRoles(user), ...storeGetEffectiveRoles()]));
}

function resolveAuthenticatedLandingPath(
  userRole: string | undefined,
  combinedRoles: readonly string[]
): string {
  const targetPath = resolvePostLoginRedirectPath(userRole);
  if (targetPath === '/attendance/teacher') {
    const canAccessTeacherAttendance = combinedRoles.some((role) =>
      (ATTENDANCE_GPS_ROLES as readonly string[]).includes(role)
    );
    return canAccessTeacherAttendance ? targetPath : '/dashboard';
  }
  return targetPath || '/dashboard';
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuthStore();
  const combinedRoles = useCombinedRoles();
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  if (user?.isFirstLogin && location.pathname !== '/force-change-password') {
    return <Navigate to="/force-change-password" replace />;
  }

  if (!user?.isFirstLogin && location.pathname === '/force-change-password') {
    const targetPath = resolveAuthenticatedLandingPath(user?.role, combinedRoles);
    return <Navigate to={targetPath} replace />;
  }

  return <>{children}</>;
}

function RoleRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly string[];
  children: React.ReactNode;
}) {
  const combinedRoles = useCombinedRoles();
  const isAllowed = combinedRoles.some((userRole) => allowedRoles.includes(userRole));

  if (!isAllowed) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function DashboardGate() {
  const role = useAuthStore((state) => state.user?.role);

  if (role === 'SISWA') return <StudentDashboard />;
  if (role === 'ORANG_TUA') return <ParentDashboard />;
  return <AdminDashboard />;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuthStore();
  const combinedRoles = useCombinedRoles();

  if (isAuthenticated) {
    if (user?.isFirstLogin) {
      return <Navigate to="/force-change-password" replace />;
    }
    const targetPath = resolveAuthenticatedLandingPath(user?.role, combinedRoles);
    return <Navigate to={targetPath} replace />;
  }

  return <>{children}</>;
}

function RootRedirect() {
  const { isAuthenticated, user } = useAuthStore();
  const combinedRoles = useCombinedRoles();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (user?.isFirstLogin) {
    return <Navigate to="/force-change-password" replace />;
  }

  const targetPath = resolveAuthenticatedLandingPath(user?.role, combinedRoles);
  return <Navigate to={targetPath} replace />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* RUTE PUBLIK */}
          <Route
            path="/login"
            element={
              <PublicRoute>
                <LoginPage />
              </PublicRoute>
            }
          />

          {/* RUTE STANDALONE */}
          <Route
            path="/force-change-password"
            element={
              <ProtectedRoute>
                <ForceChangePasswordPage />
              </ProtectedRoute>
            }
          />

          {/* RUTE TERLINDUNGI */}
          <Route
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardGate />} />
            <Route path="/profile" element={<ProfilePage />} />

            {/* Portal Siswa & Orang Tua */}
            <Route
              path="/portal/schedules"
              element={
                <RoleRoute allowedRoles={PORTAL_ROLES}>
                  <PortalSchedulePage />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/attendance"
              element={
                <RoleRoute allowedRoles={PORTAL_ROLES}>
                  <PortalAttendancePage />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/grades"
              element={
                <RoleRoute allowedRoles={PORTAL_ROLES}>
                  <PortalGradesPage />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/finance"
              element={
                <RoleRoute allowedRoles={PORTAL_ROLES}>
                  <PortalFinancePage />
                </RoleRoute>
              }
            />

            {/* Academic / Master Data */}
            <Route
              path="/academic/master-data"
              element={
                <RoleRoute allowedRoles={CORE_ADMIN_ROLES}>
                  <MasterSettingsPage />
                </RoleRoute>
              }
            />
            <Route
              path="/academic/subjects"
              element={
                <RoleRoute allowedRoles={GRADES_STAFF_ROLES}>
                  <SubjectsPage />
                </RoleRoute>
              }
            />
            <Route
              path="/academic/classes/new"
              element={
                <RoleRoute allowedRoles={CLASS_EDITOR_ROLES}>
                  <ClassFormPage />
                </RoleRoute>
              }
            />
            <Route
              path="/academic/classes/:id/edit"
              element={
                <RoleRoute allowedRoles={CLASS_EDITOR_ROLES}>
                  <ClassFormPage />
                </RoleRoute>
              }
            />

            {/* Modul Nilai & Raport Kurikulum Merdeka */}
            <Route
              path="/grades"
              element={
                <RoleRoute allowedRoles={GRADES_STAFF_ROLES}>
                  <GradesAndReportPage />
                </RoleRoute>
              }
            />

            {/* Students */}
            <Route
              path="/students"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <StudentListPage />
                </RoleRoute>
              }
            />
            <Route
              path="/students/new"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <StudentFormPage />
                </RoleRoute>
              }
            />
            <Route
              path="/students/print-cards"
              element={
                <RoleRoute allowedRoles={TU_ROLES}>
                  <StudentCardPrintPage />
                </RoleRoute>
              }
            />
            <Route
              path="/students/:id"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <StudentDetailPage />
                </RoleRoute>
              }
            />
            <Route
              path="/students/:id/edit"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <StudentFormPage />
                </RoleRoute>
              }
            />

            {/* Teachers */}
            <Route
              path="/teachers"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <TeacherListPage />
                </RoleRoute>
              }
            />
            <Route
              path="/teachers/new"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <TeacherFormPage />
                </RoleRoute>
              }
            />
            <Route
              path="/teachers/:id"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <TeacherDetailPage />
                </RoleRoute>
              }
            />
            <Route
              path="/teachers/:id/edit"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <TeacherFormPage />
                </RoleRoute>
              }
            />

            {/* Finance */}
            <Route
              path="/finance"
              element={
                <RoleRoute allowedRoles={FINANCE_ROLES}>
                  <FinanceDashboardPage />
                </RoleRoute>
              }
            />
            <Route
              path="/finance/*"
              element={
                <RoleRoute allowedRoles={FINANCE_ROLES}>
                  <FinanceDashboardPage />
                </RoleRoute>
              }
            />

            {/* Schedules */}
            <Route
              path="/schedules"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <ScheduleDashboardPage />
                </RoleRoute>
              }
            />
            <Route
              path="/schedules/*"
              element={
                <RoleRoute allowedRoles={ACADEMIC_STAFF_ROLES}>
                  <ScheduleDashboardPage />
                </RoleRoute>
              }
            />

            {/* Reports */}
            <Route
              path="/reports"
              element={
                <RoleRoute allowedRoles={REPORT_ROLES}>
                  <ReportsDashboardPage />
                </RoleRoute>
              }
            />
            <Route
              path="/reports/*"
              element={
                <RoleRoute allowedRoles={REPORT_ROLES}>
                  <ReportsDashboardPage />
                </RoleRoute>
              }
            />

            {/* User Management */}
            <Route
              path="/admin/users"
              element={
                <RoleRoute allowedRoles={USER_MANAGEMENT_ROLES}>
                  <UserManagementPage />
                </RoleRoute>
              }
            />

            {/* Attendance & Teacher Leave */}
            <Route
              path="/attendance"
              element={
                <RoleRoute allowedRoles={ATTENDANCE_RECAP_ROLES}>
                  <AttendanceDashboardPage />
                </RoleRoute>
              }
            />
            <Route
              path="/attendance/class"
              element={
                <RoleRoute allowedRoles={ATTENDANCE_RECAP_ROLES}>
                  <StudentClassAttendancePage />
                </RoleRoute>
              }
            />
            <Route
              path="/attendance/teacher"
              element={
                <RoleRoute allowedRoles={ATTENDANCE_GPS_ROLES}>
                  <TeacherAttendancePage />
                </RoleRoute>
              }
            />
            <Route
              path="/attendance/leave"
              element={
                <RoleRoute allowedRoles={LEAVE_ACCESS_ROLES}>
                  <TeacherLeavePage />
                </RoleRoute>
              }
            />
            <Route
              path="/attendance/quotes"
              element={
                <RoleRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
                  <DailyQuotesManagePage />
                </RoleRoute>
              }
            />

            {/* Settings (Pengaturan Presensi) */}
            <Route
              path="/settings/school"
              element={<Navigate to="/academic/master-data" state={{ tab: 'sekolah' }} replace />}
            />
            <Route
              path="/settings"
              element={
                <RoleRoute allowedRoles={CORE_ADMIN_ROLES}>
                  <AttendanceSettingsPage />
                </RoleRoute>
              }
            />
            <Route
              path="/settings/*"
              element={
                <RoleRoute allowedRoles={CORE_ADMIN_ROLES}>
                  <AttendanceSettingsPage />
                </RoleRoute>
              }
            />

            {/* Placeholders Modul Fase Lanjutan */}
            <Route
              path="/inventory/*"
              element={
                <RoleRoute allowedRoles={INVENTORY_ROLES}>
                  <InventoryPlaceholder />
                </RoleRoute>
              }
            />
            <Route
              path="/library/*"
              element={
                <RoleRoute allowedRoles={LIBRARY_ROLES}>
                  <LibraryPlaceholder />
                </RoleRoute>
              }
            />
            <Route
              path="/admin/*"
              element={
                <RoleRoute allowedRoles={TU_ROLES}>
                  <AdminPlaceholder />
                </RoleRoute>
              }
            />
            <Route
              path="/scholarships/*"
              element={
                <RoleRoute allowedRoles={TU_ROLES}>
                  <ScholarshipsPlaceholder />
                </RoleRoute>
              }
            />
          </Route>

          {/* Kiosk Absensi Siswa (Wajib sesi staf/operator sekolah) */}
          <Route
            path="/kiosk"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={KIOSK_OPERATOR_ROLES}>
                  <StudentKioskPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Redirect */}
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}