// src/modules/attendance/pages/AttendanceSettingsPage.tsx
import { motion } from 'framer-motion';
import { ShieldAlert } from 'lucide-react';

import { useAuthStore } from '@/modules/auth/store/auth.store';
import { useTranslation } from '@/hooks/useTranslation';
import { Card, CardContent } from '@/components/ui/card';
import { AttendanceSettingsTab } from '@/modules/attendance/components/AttendanceSettingsTab';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR'] as const;

export function AttendanceSettingsPage() {
    const { locale } = useTranslation();
    const user = useAuthStore((state) => state.user);
    const isId = locale === 'id';

    const isAllowed = Boolean(
        user?.role && (ALLOWED_ROLES as readonly string[]).includes(user.role)
    );

    if (!isAllowed) {
        return (
            <Card className="max-w-2xl border-destructive/30 shadow-sm">
                <CardContent className="flex items-start gap-3 p-6 text-destructive">
                    <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
                    <div>
                        <h3 className="font-semibold">
                            {isId ? 'Akses Dibatasi' : 'Access Restricted'}
                        </h3>
                        <p className="mt-1 text-sm">
                            {isId
                                ? 'Pengaturan Presensi hanya dapat diakses oleh Super Admin, Admin Sekolah, Kepala Sekolah, dan Operator.'
                                : 'Attendance Settings can only be accessed by Super Admin, School Admin, Principal, and Operator.'}
                        </p>
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            <div>
                <h1 className="text-2xl font-bold">
                    {isId ? 'Pengaturan Presensi' : 'Attendance Settings'}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    {isId
                        ? 'Konfigurasi jam kerja, toleransi keterlambatan, hari libur, serta aturan presensi pegawai dan siswa.'
                        : 'Configure working hours, late tolerance, holidays, and staff & student attendance rules.'}
                </p>
            </div>

            <AttendanceSettingsTab />
        </motion.div>
    );
}