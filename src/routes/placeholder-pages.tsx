// src/routes/placeholder-pages.tsx
import { motion } from 'framer-motion';
import {
  Package,
  Library,
  FileText,
  Award,
  Settings,
  Construction,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import type { TranslationKey } from '@/constants/translations';

function PlaceholderPage({
  icon: Icon,
  titleKey,
  color,
}: {
  icon: LucideIcon;
  titleKey: TranslationKey;
  color: string;
}) {
  const { t, locale } = useTranslation();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center"
    >
      <div className={`mb-5 flex h-16 w-16 items-center justify-center rounded-2xl ${color}`}>
        <Icon size={30} className="text-white" />
      </div>
      <h1 className="mb-2 text-xl font-bold text-foreground">{t(titleKey)}</h1>
      <div className="mb-5 flex items-center gap-2 text-muted-foreground">
        <Construction size={16} />
        <p className="text-sm">
          {locale === 'id'
            ? 'Modul ini sedang disiapkan untuk pembaruan berikutnya'
            : 'This module is scheduled for an upcoming release'}
        </p>
      </div>
      <div className="max-w-md rounded-xl border border-border bg-card p-5 shadow-xs">
        <p className="text-sm leading-relaxed text-muted-foreground">
          {locale === 'id'
            ? 'Struktur database untuk modul ini sudah tersedia. Antarmuka operasional akan diaktifkan pada tahap rilis berikutnya.'
            : 'The database schema for this module is ready. The operational interface will be activated in the next release phase.'}
        </p>
      </div>
    </motion.div>
  );
}

export function InventoryPlaceholder() {
  return <PlaceholderPage icon={Package} titleKey="inventory.title" color="stat-gradient-amber" />;
}

export function LibraryPlaceholder() {
  return <PlaceholderPage icon={Library} titleKey="sidebar.library" color="stat-gradient-emerald" />;
}

export function AdminPlaceholder() {
  return <PlaceholderPage icon={FileText} titleKey="administration.title" color="stat-gradient-rose" />;
}

export function ScholarshipsPlaceholder() {
  return <PlaceholderPage icon={Award} titleKey="sidebar.scholarships" color="stat-gradient-indigo" />;
}

export function SettingsPlaceholder() {
  return <PlaceholderPage icon={Settings} titleKey="sidebar.settings" color="stat-gradient-violet" />;
}