// src/lib/reportFormatters.ts

export type ReportPeriodType = 'STS' | 'SAS';
export type SignerIdDisplayMode = 'AUTO' | 'NIP_ONLY' | 'NUPTK_ONLY' | 'NONE';
export type LegacyTeacherIdLabelType = 'NIP' | 'NUPTK' | 'NBM' | 'NIY' | 'NONE';

export interface SignerIdentity {
  fullName?: string;
  nip?: string | null;
  nuptk?: string | null;
}

const VALID_SIGNER_MODES: readonly SignerIdDisplayMode[] = [
  'AUTO',
  'NIP_ONLY',
  'NUPTK_ONLY',
  'NONE',
];

export function resolveSignerIdDisplayMode(raw?: unknown): SignerIdDisplayMode {
  if (typeof raw !== 'string') return 'AUTO';
  const normalized = raw.trim().toUpperCase() as SignerIdDisplayMode;
  return VALID_SIGNER_MODES.includes(normalized) ? normalized : 'AUTO';
}

/**
 * Judul dokumen raport resmi sesuai Panduan Pembelajaran dan Asesmen Kurikulum Merdeka.
 * Tidak mencantumkan singkatan "SAS" maupun "STS" pada kepala dokumen resmi.
 */
export function getKurikulumMerdekaReportTitle(
  period: ReportPeriodType,
  lang: 'id' | 'en' = 'id'
): {
  title: string;
  subtitle: string;
} {
  if (period === 'STS') {
    return {
      title:
        lang === 'en'
          ? 'MID-SEMESTER LEARNING PROGRESS REPORT'
          : 'LAPORAN HASIL BELAJAR TENGAH SEMESTER',
      subtitle: lang === 'en' ? 'MERDEKA CURRICULUM' : 'KURIKULUM MERDEKA',
    };
  }

  return {
    title:
      lang === 'en'
        ? 'STUDENT LEARNING REPORT'
        : 'LAPORAN HASIL BELAJAR',
    subtitle: lang === 'en' ? 'MERDEKA CURRICULUM' : 'KURIKULUM MERDEKA',
  };
}

function normalizeIdentityNumber(value?: string | null): string | null {
  if (!value) return null;
  const cleaned = value.trim();
  if (!cleaned || cleaned === '-' || cleaned === '0') return null;
  return cleaned;
}

/**
 * Memformat baris nomor induk penandatangan raport (Kepala Sekolah & Wali Kelas).
 * - Default mode = 'AUTO' jika belum diatur di profil sekolah (NIP -> fallback NUPTK -> 'NIP. -').
 * - Mendukung override label khusus (NIY / NBM) bila dipilih secara manual saat cetak.
 */
export function formatSignerIdentityLine(
  signer: SignerIdentity,
  mode?: SignerIdDisplayMode | string | null,
  legacyLabelOverride?: LegacyTeacherIdLabelType | null
): string {
  const nip = normalizeIdentityNumber(signer.nip);
  const nuptk = normalizeIdentityNumber(signer.nuptk);

  if (legacyLabelOverride) {
    if (legacyLabelOverride === 'NONE') return '';
    if (legacyLabelOverride === 'NUPTK') {
      const val = nuptk ?? nip ?? '-';
      return `NUPTK. ${val}`;
    }
    if (legacyLabelOverride === 'NIP') {
      return `NIP. ${nip ?? '-'}`;
    }
    // NIY atau NBM (biasanya disimpan pada kolom nip/nomor induk pegawai yayasan)
    return `${legacyLabelOverride}. ${nip ?? '-'}`;
  }

  const resolvedMode = resolveSignerIdDisplayMode(mode);
  if (resolvedMode === 'NONE') return '';

  if (resolvedMode === 'NIP_ONLY') {
    return nip ? `NIP. ${nip}` : 'NIP. -';
  }

  if (resolvedMode === 'NUPTK_ONLY') {
    return nuptk ? `NUPTK. ${nuptk}` : 'NUPTK. -';
  }

  // Default 'AUTO': tampilkan NIP jika ada, jika kosong tampilkan NUPTK
  if (nip) return `NIP. ${nip}`;
  if (nuptk) return `NUPTK. ${nuptk}`;
  return 'NIP. -';
}