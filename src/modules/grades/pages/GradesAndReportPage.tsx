// src/modules/grades/pages/GradesAndReportPage.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Award,
    BookOpen,
    Calendar,
    CheckCircle2,
    ClipboardCheck,
    Download,
    FileCheck2,
    FileSpreadsheet,
    FileText,
    GraduationCap,
    IdCard,
    Layers,
    Loader2,
    Medal,
    Pencil,
    Plus,
    RefreshCw,
    RotateCcw,
    Save,
    Search,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    TrendingUp,
    Trophy,
    Users,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/utils/cn';
import { supabase } from '@/services/supabase.client';
import { useAuthStore } from '@/modules/auth/store/auth.store';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { useTranslation } from '@/hooks/useTranslation';
import { getKurikulumMerdekaReportTitle } from '@/lib/reportFormatters';
import type { TranslationKey } from '@/constants/translations';
import {
    gradeService,
    type GradeSheetRow,
} from '../services/grade.service';
import {
    generateClassBatchReportPdf,
    generateCurriculumMerdekaReportPdf,
} from '../utils/reportPdfGenerator';
import type {
    ClassRankingRow,
    ClassReportContext,
    ExtracurricularItem,
    PromotionStatus,
    ReportExamMode,
    ReportPrintContext,
    StudentReportNoteRecord,
    SubjectOption,
    TeacherIdLabelType,
} from '../types/grade.types';

interface AcademicYearOption {
    id: string;
    name: string;
    isActive: boolean;
}

interface SemesterOption {
    id: string;
    academicYearId: string;
    type: 'GANJIL' | 'GENAP';
    isActive: boolean;
}

interface ClassOption {
    id: string;
    name: string;
    gradeLevel: number;
    homeroomTeacherName: string;
    homeroomTeacherNip: string | null;
}

interface StudentCrossSubjectGrade {
    studentId: string;
    subjectId: string;
    formativeAvg: number | null;
    stsScore: number | null;
    sasScore: number | null;
    finalScore: number | null;
}

type ActiveTab = 'GRADES' | 'NOTES' | 'RANKING';
type P5LevelCode = 'MB' | 'SB' | 'BSH' | 'SAB';
type SignerDropdownOption = 'AUTO' | TeacherIdLabelType;

const ID_COLLATOR = new Intl.Collator('id', { sensitivity: 'base' });
const VALID_ID_LABEL_TYPES: SignerDropdownOption[] = [
    'AUTO',
    'NIP',
    'NUPTK',
    'NIY',
    'NBM',
    'NONE',
];

function getTeacherIdStorageKey(schoolId: string): string {
    return `raport_teacher_id_label_${schoolId || 'default'}`;
}

function formatShortReportDate(
    dateStr?: string | null,
    lang: 'id' | 'en' = 'id'
): string | null {
    if (!dateStr || !dateStr.trim()) return null;
    const locale = lang === 'en' ? 'en-US' : 'id-ID';
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
    const parsed = isoMatch
        ? new Date(
            Number(isoMatch[1]),
            Number(isoMatch[2]) - 1,
            Number(isoMatch[3])
        )
        : new Date(dateStr);

    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

const P5_THEMES: { id: string; idLabel: string; enLabel: string }[] = [
    {
        id: 'SUSTAINABLE',
        idLabel: 'Gaya Hidup Berkelanjutan',
        enLabel: 'Sustainable Lifestyle (Gaya Hidup Berkelanjutan)',
    },
    {
        id: 'LOCAL_WISDOM',
        idLabel: 'Kearifan Lokal',
        enLabel: 'Local Wisdom (Kearifan Lokal)',
    },
    {
        id: 'DIVERSITY',
        idLabel: 'Bhinneka Tunggal Ika',
        enLabel: 'Unity in Diversity (Bhinneka Tunggal Ika)',
    },
    {
        id: 'BODY_SOUL',
        idLabel: 'Bangunlah Jiwa dan Raganya',
        enLabel: 'Build Soul and Body (Bangunlah Jiwa dan Raganya)',
    },
    {
        id: 'DEMOCRACY',
        idLabel: 'Suara Demokrasi',
        enLabel: 'Voice of Democracy (Suara Demokrasi)',
    },
    {
        id: 'ENGINEERING',
        idLabel: 'Rekayasa dan Teknologi',
        enLabel: 'Engineering and Technology (Rekayasa dan Teknologi)',
    },
    {
        id: 'ENTREPRENEURSHIP',
        idLabel: 'Kewirausahaan',
        enLabel: 'Entrepreneurship (Kewirausahaan)',
    },
    {
        id: 'EMPLOYABILITY',
        idLabel: 'Kebekerjaan',
        enLabel: 'Work Readiness (Kebekerjaan)',
    },
];

const P5_DIMENSION_KEYS: {
    id: string;
    key: TranslationKey;
    idText: string;
}[] = [
        {
            id: 'BERIMAN',
            key: 'grades.p5Dim_BERIMAN',
            idText: 'Beriman & Berakhlak Mulia',
        },
        {
            id: 'GLOBAL',
            key: 'grades.p5Dim_GLOBAL',
            idText: 'Berkebinekaan Global',
        },
        {
            id: 'GOTONG_ROYONG',
            key: 'grades.p5Dim_GOTONG_ROYONG',
            idText: 'Bergotong Royong',
        },
        {
            id: 'MANDIRI',
            key: 'grades.p5Dim_MANDIRI',
            idText: 'Mandiri',
        },
        {
            id: 'BERNALAR_KRITIS',
            key: 'grades.p5Dim_BERNALAR_KRITIS',
            idText: 'Bernalar Kritis',
        },
        {
            id: 'KREATIF',
            key: 'grades.p5Dim_KREATIF',
            idText: 'Kreatif',
        },
    ];

const P5_LEVEL_META: {
    code: P5LevelCode;
    labelKey: TranslationKey;
    fullTitle: string;
    badgeClass: string;
}[] = [
        {
            code: 'SAB',
            labelKey: 'grades.p5Level_SAB',
            fullTitle: 'Sangat Berkembang (SAB)',
            badgeClass:
                'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
        },
        {
            code: 'BSH',
            labelKey: 'grades.p5Level_BSH',
            fullTitle: 'Berkembang Sesuai Harapan (BSH)',
            badgeClass:
                'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
        },
        {
            code: 'SB',
            labelKey: 'grades.p5Level_SB',
            fullTitle: 'Sedang Berkembang (SB)',
            badgeClass:
                'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        },
        {
            code: 'MB',
            labelKey: 'grades.p5Level_MB',
            fullTitle: 'Mulai Berkembang (MB)',
            badgeClass:
                'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
        },
    ];

function getPredicateBadgeStyle(predicate: string | null): string {
    switch (predicate) {
        case 'A':
            return 'bg-emerald-50 text-emerald-700 border-emerald-300/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
        case 'B':
            return 'bg-sky-50 text-sky-700 border-sky-300/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800';
        case 'C':
            return 'bg-amber-50 text-amber-700 border-amber-300/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
        case 'D':
            return 'bg-rose-50 text-rose-700 border-rose-300/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
        default:
            return 'bg-muted text-muted-foreground border-border';
    }
}

function getStudentInitials(fullName: string): string {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'S';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function clampScore(raw: string): number | null {
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    const num = Number(trimmed);
    if (Number.isNaN(num)) return null;
    return Math.max(0, Math.min(100, Math.round(num * 100) / 100));
}

function computeFormativeAverage(scores: number[]): number | null {
    const valid = scores.filter((v) => typeof v === 'number' && !Number.isNaN(v));
    if (valid.length === 0) return null;
    const sum = valid.reduce((acc, cur) => acc + cur, 0);
    return Math.round((sum / valid.length) * 100) / 100;
}

function computeWeightedFinalScore(
    formativeAvg: number | null,
    stsScore: number | null,
    sasScore: number | null,
    weights: { formative: number; sts: number; sas: number }
): number | null {
    let weightedSum = 0;
    let activeWeight = 0;

    if (formativeAvg !== null && !Number.isNaN(formativeAvg)) {
        weightedSum += formativeAvg * weights.formative;
        activeWeight += weights.formative;
    }
    if (stsScore !== null && !Number.isNaN(stsScore)) {
        weightedSum += stsScore * weights.sts;
        activeWeight += weights.sts;
    }
    if (sasScore !== null && !Number.isNaN(sasScore)) {
        weightedSum += sasScore * weights.sas;
        activeWeight += weights.sas;
    }

    if (activeWeight <= 0) return null;
    return Math.round((weightedSum / activeWeight) * 100) / 100;
}

function computePredicate(score: number | null): string | null {
    if (score === null || Number.isNaN(score)) return null;
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    return 'D';
}

function buildAutoDescription(
    subjectName: string,
    score: number | null,
    isSts: boolean
): string {
    if (score === null) return '';
    const periodLabel = isSts ? 'tengah semester ini' : 'semester ini';
    if (score >= 90) {
        return `Menunjukkan penguasaan yang sangat baik dalam memahami dan menerapkan kompetensi ${subjectName} pada ${periodLabel}.`;
    }
    if (score >= 80) {
        return `Menunjukkan penguasaan yang baik dalam memahami kompetensi dasar ${subjectName} pada ${periodLabel}.`;
    }
    if (score >= 70) {
        return `Cukup mampu memahami kompetensi ${subjectName} pada ${periodLabel}, namun perlu latihan tambahan pada beberapa materi.`;
    }
    return `Memerlukan bimbingan dan pendampingan lebih intensif untuk mencapai ketuntasan kompetensi ${subjectName} pada ${periodLabel}.`;
}

function composeP5Narrative(params: {
    studentName: string;
    theme: string;
    activityTitle: string;
    dimensions: string[];
    level: P5LevelCode;
}): string {
    const firstName =
        params.studentName.trim().split(' ')[0] || params.studentName;
    const levelObj =
        P5_LEVEL_META.find((l) => l.code === params.level) ?? P5_LEVEL_META[1];

    const dimList =
        params.dimensions.length > 0
            ? params.dimensions.join(', ')
            : 'Bergotong Royong, Bernalar Kritis, dan Kreatif';

    const activityClause = params.activityTitle.trim()
        ? ` melalui kegiatan "${params.activityTitle.trim()}"`
        : '';

    const behaviorTail: Record<P5LevelCode, string> = {
        SAB: 'dengan menunjukkan inisiatif tinggi, konsistensi kolaborasi, serta mampu menjadi teladan dalam kelompok.',
        BSH: 'melalui partisipasi aktif dalam diskusi kelompok dan penyelesaian produk projek sesuai target yang ditetapkan.',
        SB: 'dan mulai menunjukkan keterlibatan positif dalam tahapan projek, namun masih memerlukan penguatan pada konsistensi kerja mandiri.',
        MB: 'dengan pendampingan bertapah dari fasilitator untuk menumbuhkan keberanian berpendapat dan kerja sama kelompok.',
    };

    return `Dalam kegiatan Kokurikuler / Projek Penguatan Profil Pelajar Pancasila (P5) bertema "${params.theme}"${activityClause}, ananda ${firstName} menunjukkan capaian ${levelObj.fullTitle} pada dimensi ${dimList} ${behaviorTail[params.level]}`;
}

function detectP5LevelFromText(text?: string | null): P5LevelCode {
    if (!text) return 'BSH';
    if (text.includes('(SAB)') || text.includes('Sangat Berkembang')) return 'SAB';
    if (text.includes('(MB)') || text.includes('Mulai Berkembang')) return 'MB';
    if (text.includes('(SB)') || text.includes('Sedang Berkembang')) return 'SB';
    return 'BSH';
}

function inferP5LevelFromScores(
    subjectScores: { subjectName: string; score: number }[]
): P5LevelCode {
    if (subjectScores.length === 0) return 'BSH';
    const avg =
        subjectScores.reduce((acc, item) => acc + item.score, 0) /
        subjectScores.length;
    if (avg >= 88) return 'SAB';
    if (avg >= 75) return 'BSH';
    if (avg >= 65) return 'SB';
    return 'MB';
}

function buildAutoHomeroomNote(params: {
    studentName: string;
    mode: ReportExamMode;
    subjectScores: { subjectName: string; score: number }[];
    sickDays: number;
    permissionDays: number;
    alphaDays: number;
    extracurriculars: ExtracurricularItem[];
}): string {
    const {
        studentName,
        mode,
        subjectScores,
        sickDays,
        permissionDays,
        alphaDays,
        extracurriculars,
    } = params;

    const firstName = studentName.trim().split(' ')[0] || studentName;
    const periodText =
        mode === 'STS' ? 'tengah semester ini' : 'akhir semester ini';

    const parts: string[] = [];

    if (subjectScores.length > 0) {
        const sorted = [...subjectScores].sort((a, b) => b.score - a.score);
        const avg =
            sorted.reduce((sum, item) => sum + item.score, 0) / sorted.length;
        const topTwo = sorted
            .slice(0, 2)
            .map((s) => s.subjectName)
            .join(' dan ');
        const needSupport = sorted
            .filter((s) => s.score < 75)
            .slice(-2)
            .map((s) => s.subjectName);

        if (avg >= 90) {
            parts.push(
                `Ananda ${firstName} menunjukkan prestasi akademik yang sangat membanggakan pada ${periodText}, khususnya pada mata pelajaran ${topTwo}. Pertahankan semangat belajar dan ketekunan yang sudah sangat baik ini.`
            );
        } else if (avg >= 80) {
            parts.push(
                `Ananda ${firstName} menunjukkan perkembangan belajar yang baik pada ${periodText} dengan capaian menonjol di mata pelajaran ${topTwo}. Terus tingkatkan konsistensi belajar agar meraih hasil yang lebih optimal.`
            );
        } else if (avg >= 70) {
            const supportText =
                needSupport.length > 0
                    ? ` serta memperbanyak latihan pada mata pelajaran ${needSupport.join(' dan ')}`
                    : '';
            parts.push(
                `Ananda ${firstName} mengikuti pembelajaran dengan cukup baik pada ${periodText}. Diharapkan lebih percaya diri dalam berdiskusi${supportText}.`
            );
        } else {
            const supportText =
                needSupport.length > 0
                    ? ` terutama pada mata pelajaran ${needSupport.join(' dan ')}`
                    : '';
            parts.push(
                `Ananda ${firstName} perlu meningkatkan fokus dan kedisiplinan belajar pada ${periodText}${supportText}. Kerja sama antara sekolah dan orang tua sangat diharapkan untuk mendampingi belajar di rumah.`
            );
        }
    } else {
        parts.push(
            `Ananda ${firstName} mengikuti kegiatan pembelajaran dengan baik pada ${periodText}. Terus jaga motivasi belajar, sikap santun, dan semangat berprestasi.`
        );
    }

    const activeEkskul = extracurriculars
        .filter((e) => e.name.trim())
        .map((e) => e.name.trim());
    if (activeEkskul.length > 0) {
        parts.push(
            `Keaktifan dalam kegiatan ekstrakurikuler ${activeEkskul.join(', ')} patut diapresiasi.`
        );
    }

    if (alphaDays >= 3) {
        parts.push(
            `Perlu perhatian khusus terkait kedisiplinan kehadiran di sekolah agar tidak tertinggal materi pelajaran.`
        );
    } else if (alphaDays === 0 && sickDays === 0 && permissionDays === 0) {
        parts.push(`Kedisiplinan dan tingkat kehadiran sangat baik.`);
    }

    return parts.join(' ');
}

function createDefaultNoteRecord(params: {
    schoolId: string;
    academicYearId: string;
    semesterId: string;
    classId: string;
    studentId: string;
    stsOverrideDate?: string | null;
    sasOverrideDate?: string | null;
}): StudentReportNoteRecord {
    return {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        semesterId: params.semesterId,
        classId: params.classId,
        studentId: params.studentId,
        extracurriculars: [],
        cocurricularNote: '',
        stsHomeroomNote: '',
        homeroomNote: '',
        stsSickDays: 0,
        stsPermissionDays: 0,
        stsAlphaDays: 0,
        sickDays: 0,
        permissionDays: 0,
        alphaDays: 0,
        promotionStatus: 'PROSES',
        reportDateSts: params.stsOverrideDate?.trim() || null,
        reportDateSas: params.sasOverrideDate?.trim() || null,
        isStsPublished: false,
        isSasPublished: false,
    };
}

function sortRowsByName(
    rows: GradeSheetRow[],
    order: 'asc' | 'desc'
): GradeSheetRow[] {
    const copy = [...rows];
    copy.sort((a, b) => {
        const cmp = ID_COLLATOR.compare(a.student.fullName, b.student.fullName);
        return order === 'asc' ? cmp : -cmp;
    });
    return copy;
}

// ============================================================================
// KOMPONEN BARIS MEMOIZED TAB 1: LEMBAR INPUT NILAI MATA PELAJARAN
// ============================================================================
interface GradeSheetTableRowProps {
    row: GradeSheetRow;
    index: number;
    tpCount: number;
    placeholderDescSts: string;
    placeholderDescSas: string;
    onTpChange: (studentId: string, tpIndex: number, rawValue: string) => void;
    onExamChange: (
        studentId: string,
        field: 'stsScore' | 'sasScore' | 'finalScore',
        rawValue: string
    ) => void;
    onDescChange: (
        studentId: string,
        field: 'stsCompetencyDescription' | 'competencyDescription',
        value: string
    ) => void;
}

const GradeSheetTableRow = React.memo(function GradeSheetTableRow({
    row,
    index,
    tpCount,
    placeholderDescSts,
    placeholderDescSas,
    onTpChange,
    onExamChange,
    onDescChange,
}: GradeSheetTableRowProps) {
    const studentId = row.student.id;
    const isLowFinal =
        row.grade.finalScore !== null && row.grade.finalScore < 70;

    return (
        <tr className="group border-b border-border/60 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/15 transition-colors align-top">
            <td className="sticky left-0 z-10 bg-card group-hover:bg-emerald-50/40 dark:group-hover:bg-emerald-950/25 transition-colors px-2.5 py-2.5 text-center text-muted-foreground font-mono tabular-nums border-r border-border/50">
                {index + 1}
            </td>
            <td className="sticky left-10 z-10 bg-card group-hover:bg-emerald-50/40 dark:group-hover:bg-emerald-950/25 transition-colors px-3 py-2.5 border-r border-border/70 shadow-[2px_0_8px_-3px_rgba(15,23,42,0.08)]">
                <div className="font-semibold text-foreground text-xs sm:text-sm leading-snug">
                    {row.student.fullName}
                </div>
                <div className="text-[11px] text-muted-foreground font-mono mt-0.5 tabular-nums">
                    NISN {row.student.nisn}
                </div>
            </td>

            {Array.from({ length: tpCount }).map((_, tpIdx) => {
                const val = row.grade.formativeScores[tpIdx];
                return (
                    <td key={tpIdx} className="px-1.5 py-2 text-center">
                        <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            aria-label={`${row.student.fullName} TP ${tpIdx + 1}`}
                            value={val !== undefined && !Number.isNaN(val) ? val : ''}
                            onChange={(e) => onTpChange(studentId, tpIdx, e.target.value)}
                            className="w-14 h-8 px-1.5 text-center rounded-lg border border-input bg-background font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                    </td>
                );
            })}

            <td className="px-2.5 py-2.5 text-center font-semibold font-mono tabular-nums text-foreground/90 bg-muted/25 border-x border-border/40">
                {row.grade.formativeAvg !== null
                    ? row.grade.formativeAvg.toFixed(1)
                    : '-'}
            </td>

            <td className="px-1.5 py-2 text-center">
                <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    aria-label={`${row.student.fullName} STS`}
                    value={row.grade.stsScore ?? ''}
                    onChange={(e) =>
                        onExamChange(studentId, 'stsScore', e.target.value)
                    }
                    className="w-16 h-8 px-1.5 text-center rounded-lg border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/30 dark:bg-amber-950/15 font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
            </td>

            <td className="px-1.5 py-2 text-center">
                <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    aria-label={`${row.student.fullName} SAS`}
                    value={row.grade.sasScore ?? ''}
                    onChange={(e) =>
                        onExamChange(studentId, 'sasScore', e.target.value)
                    }
                    className="w-16 h-8 px-1.5 text-center rounded-lg border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/30 dark:bg-emerald-950/15 font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
            </td>

            <td className="px-1.5 py-2 text-center bg-emerald-500/4">
                <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    aria-label={`${row.student.fullName} Final Score`}
                    value={row.grade.finalScore ?? ''}
                    onChange={(e) =>
                        onExamChange(studentId, 'finalScore', e.target.value)
                    }
                    className={cn(
                        'w-16 h-8 px-1.5 text-center rounded-lg border font-bold tabular-nums focus:outline-none focus:ring-2 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
                        isLowFinal
                            ? 'border-rose-300 bg-rose-50/60 text-rose-700 focus:ring-rose-500/30 focus:border-rose-600 dark:bg-rose-950/30 dark:text-rose-300'
                            : 'border-emerald-500/50 bg-emerald-50/60 text-emerald-800 focus:ring-emerald-500/30 focus:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300'
                    )}
                />
            </td>

            <td className="px-2 py-2.5 text-center">
                {row.grade.predicate ? (
                    <span
                        className={cn(
                            'inline-flex items-center justify-center w-7 h-7 rounded-lg border text-xs font-bold',
                            getPredicateBadgeStyle(row.grade.predicate)
                        )}
                    >
                        {row.grade.predicate}
                    </span>
                ) : (
                    <span className="text-muted-foreground">-</span>
                )}
            </td>

            <td className="px-2 py-2">
                <textarea
                    rows={2}
                    value={row.grade.stsCompetencyDescription ?? ''}
                    onChange={(e) =>
                        onDescChange(
                            studentId,
                            'stsCompetencyDescription',
                            e.target.value
                        )
                    }
                    placeholder={placeholderDescSts}
                    className="w-full p-2 rounded-lg border border-input bg-background text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                />
            </td>

            <td className="px-2 py-2">
                <textarea
                    rows={2}
                    value={row.grade.competencyDescription ?? ''}
                    onChange={(e) =>
                        onDescChange(studentId, 'competencyDescription', e.target.value)
                    }
                    placeholder={placeholderDescSas}
                    className="w-full p-2 rounded-lg border border-input bg-background text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                />
            </td>
        </tr>
    );
});

// ============================================================================
// KOMPONEN BARIS MEMOIZED TAB 2: CATATAN WALI KELAS, P5, PUBLIKASI & CETAK PDF
// ============================================================================
interface StudentNoteTableRowProps {
    row: GradeSheetRow;
    index: number;
    note: StudentReportNoteRecord;
    examMode: ReportExamMode;
    p5Code: P5LevelCode;
    isPrintingThis: boolean;
    p5LevelOptions: { code: P5LevelCode; label: string }[];
    labels: {
        attSickTitle: string;
        attPermTitle: string;
        attAlphaTitle: string;
        attSickShort: string;
        attPermShort: string;
        attAlphaShort: string;
        p5EmptyPreview: string;
        homeroomNotePlaceholder: string;
        btnAutoSingleTooltip: string;
        ekskulBtnText: string;
        promoProses: string;
        promoNaik: string;
        promoTinggal: string;
        promoLulus: string;
        promoTidakLulus: string;
        statusPublished: string;
        statusDraft: string;
        btnPdf: string;
    };
    onUpdateNote: (
        studentId: string,
        updater: (prev: StudentReportNoteRecord) => StudentReportNoteRecord
    ) => void;
    onP5LevelChange: (row: GradeSheetRow, newLevel: P5LevelCode) => void;
    onGenerateSingle: (row: GradeSheetRow) => void;
    onOpenDetail: (row: GradeSheetRow) => void;
    onPrintSingle: (row: GradeSheetRow) => void;
}

const StudentNoteTableRow = React.memo(function StudentNoteTableRow({
    row,
    index,
    note,
    examMode,
    p5Code,
    isPrintingThis,
    p5LevelOptions,
    labels,
    onUpdateNote,
    onP5LevelChange,
    onGenerateSingle,
    onOpenDetail,
    onPrintSingle,
}: StudentNoteTableRowProps) {
    const studentId = row.student.id;
    const p5Meta =
        P5_LEVEL_META.find((o) => o.code === p5Code) ?? P5_LEVEL_META[1];
    const isPublished =
        examMode === 'STS' ? note.isStsPublished : note.isSasPublished;

    return (
        <tr className="group border-b border-border/60 last:border-0 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/15 transition-colors align-top">
            <td className="sticky left-0 z-10 bg-card group-hover:bg-emerald-50/40 dark:group-hover:bg-emerald-950/25 transition-colors px-2.5 py-3 text-center text-muted-foreground font-mono tabular-nums border-r border-border/50">
                {index + 1}
            </td>

            <td className="sticky left-10 z-10 bg-card group-hover:bg-emerald-50/40 dark:group-hover:bg-emerald-950/25 transition-colors px-3 py-3 border-r border-border/70 shadow-[2px_0_8px_-3px_rgba(15,23,42,0.08)]">
                <div className="font-semibold text-foreground text-xs sm:text-sm leading-snug">
                    {row.student.fullName}
                </div>
                <div className="text-[11px] text-muted-foreground font-mono mt-0.5 tabular-nums">
                    NISN {row.student.nisn}
                </div>
            </td>

            <td className="px-2.5 py-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex flex-col items-center gap-1">
                        <input
                            type="number"
                            min={0}
                            title={labels.attSickTitle}
                            value={examMode === 'STS' ? note.stsSickDays : note.sickDays}
                            onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                onUpdateNote(studentId, (prev) => ({
                                    ...prev,
                                    stsSickDays: examMode === 'STS' ? val : prev.stsSickDays,
                                    sickDays: examMode === 'SAS' ? val : prev.sickDays,
                                }));
                            }}
                            className="w-11 h-8 px-1 text-center rounded-lg border border-input bg-background font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            {labels.attSickShort}
                        </span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                        <input
                            type="number"
                            min={0}
                            title={labels.attPermTitle}
                            value={
                                examMode === 'STS'
                                    ? note.stsPermissionDays
                                    : note.permissionDays
                            }
                            onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                onUpdateNote(studentId, (prev) => ({
                                    ...prev,
                                    stsPermissionDays:
                                        examMode === 'STS' ? val : prev.stsPermissionDays,
                                    permissionDays:
                                        examMode === 'SAS' ? val : prev.permissionDays,
                                }));
                            }}
                            className="w-11 h-8 px-1 text-center rounded-lg border border-input bg-background font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                            {labels.attPermShort}
                        </span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                        <input
                            type="number"
                            min={0}
                            title={labels.attAlphaTitle}
                            value={examMode === 'STS' ? note.stsAlphaDays : note.alphaDays}
                            onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                onUpdateNote(studentId, (prev) => ({
                                    ...prev,
                                    stsAlphaDays: examMode === 'STS' ? val : prev.stsAlphaDays,
                                    alphaDays: examMode === 'SAS' ? val : prev.alphaDays,
                                }));
                            }}
                            className="w-11 h-8 px-1 text-center rounded-lg border border-input bg-background font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-rose-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                            {labels.attAlphaShort}
                        </span>
                    </div>
                </div>
            </td>

            {examMode === 'SAS' && (
                <td className="px-3 py-2.5 space-y-1.5">
                    <select
                        value={p5Code}
                        onChange={(e) =>
                            onP5LevelChange(row, e.target.value as P5LevelCode)
                        }
                        className={cn(
                            'w-full h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/25',
                            p5Meta.badgeClass
                        )}
                    >
                        {p5LevelOptions.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                    <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                        {note.cocurricularNote?.trim() || labels.p5EmptyPreview}
                    </p>
                </td>
            )}

            <td className="px-3 py-2.5">
                <div className="flex items-start gap-1.5">
                    <textarea
                        rows={2}
                        value={
                            examMode === 'STS'
                                ? (note.stsHomeroomNote ?? '')
                                : (note.homeroomNote ?? '')
                        }
                        onChange={(e) => {
                            const val = e.target.value;
                            onUpdateNote(studentId, (prev) => ({
                                ...prev,
                                stsHomeroomNote:
                                    examMode === 'STS' ? val : prev.stsHomeroomNote,
                                homeroomNote: examMode === 'SAS' ? val : prev.homeroomNote,
                            }));
                        }}
                        placeholder={labels.homeroomNotePlaceholder}
                        className="w-full p-2 rounded-lg border border-input bg-background text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                    />
                    <button
                        type="button"
                        title={labels.btnAutoSingleTooltip}
                        onClick={() => onGenerateSingle(row)}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-amber-300/80 bg-amber-50/80 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-300 shrink-0 transition-colors"
                    >
                        <Sparkles className="w-3.5 h-3.5" />
                    </button>
                </div>
            </td>

            <td className="px-3 py-2.5 space-y-1.5">
                <button
                    type="button"
                    onClick={() => onOpenDetail(row)}
                    className="w-full h-8 inline-flex items-center justify-between gap-1.5 px-2.5 rounded-lg border border-input bg-background hover:bg-muted/70 text-xs font-medium transition-colors"
                >
                    <span className="truncate">{labels.ekskulBtnText}</span>
                    <Pencil className="w-3 h-3 text-muted-foreground shrink-0" />
                </button>

                {examMode === 'SAS' && (
                    <select
                        value={note.promotionStatus}
                        onChange={(e) => {
                            const status = e.target.value as PromotionStatus;
                            onUpdateNote(studentId, (prev) => ({
                                ...prev,
                                promotionStatus: status,
                            }));
                        }}
                        className="w-full h-8 px-2 rounded-lg border border-input bg-muted/40 text-[11px] font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                    >
                        <option value="PROSES">{labels.promoProses}</option>
                        <option value="NAIK_KELAS">{labels.promoNaik}</option>
                        <option value="TINGGAL_KELAS">{labels.promoTinggal}</option>
                        <option value="LULUS">{labels.promoLulus}</option>
                        <option value="TIDAK_LULUS">{labels.promoTidakLulus}</option>
                    </select>
                )}
            </td>

            <td className="px-3 py-2.5 text-center">
                <label
                    className={cn(
                        'h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border cursor-pointer text-[11px] font-semibold transition-all select-none',
                        isPublished
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted'
                    )}
                >
                    <input
                        type="checkbox"
                        checked={isPublished}
                        onChange={(e) => {
                            const checked = e.target.checked;
                            onUpdateNote(studentId, (prev) => ({
                                ...prev,
                                isStsPublished:
                                    examMode === 'STS' ? checked : prev.isStsPublished,
                                isSasPublished:
                                    examMode === 'SAS' ? checked : prev.isSasPublished,
                            }));
                        }}
                        className="sr-only"
                    />
                    <span
                        className={cn(
                            'w-2 h-2 rounded-full',
                            isPublished ? 'bg-emerald-600' : 'bg-muted-foreground/40'
                        )}
                    />
                    <span>
                        {isPublished ? labels.statusPublished : labels.statusDraft}
                    </span>
                </label>
            </td>

            <td className="px-3 py-2.5 text-right">
                <button
                    type="button"
                    onClick={() => onPrintSingle(row)}
                    disabled={isPrintingThis}
                    className="h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:border-emerald-500/50 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 disabled:opacity-50 transition-all"
                >
                    {isPrintingThis ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                    ) : (
                        <FileText className="w-3.5 h-3.5 text-rose-600" />
                    )}
                    <span>{labels.btnPdf}</span>
                </button>
            </td>
        </tr>
    );
});

export default function GradesAndReportPage() {
    const { t, locale } = useTranslation();
    const activeLang: 'id' | 'en' = locale === 'en' ? 'en' : 'id';

    const tr = useCallback(
        (key: TranslationKey, vars?: Record<string, string | number>): string => {
            let text = String(t(key));
            if (vars) {
                Object.entries(vars).forEach(([k, v]) => {
                    text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
                });
            }
            return text;
        },
        [t]
    );

    const trRef = useRef(tr);
    trRef.current = tr;

    const authUser = useAuthStore((state) => state.user);
    const authSchool = useAuthStore((state) => state.school);

    const [resolvedSchoolId, setResolvedSchoolId] = useState<string>('');
    const [teacherId, setTeacherId] = useState<string | null>(null);

    const { isElementaryHomeroomRestricted, homeroomClassIds } =
        useTeacherScope(resolvedSchoolId);
    const homeroomClassIdsKey = homeroomClassIds.join(',');

    // Pengaturan Label Identitas Wali Kelas & Kepala Sekolah (Default: AUTO mengikuti profil sekolah)
    const [teacherIdLabelType, setTeacherIdLabelType] =
        useState<SignerDropdownOption>('AUTO');
    const teacherIdLabelTypeRef = useRef(teacherIdLabelType);
    teacherIdLabelTypeRef.current = teacherIdLabelType;

    // Filter Akademik
    const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([]);
    const [selectedYearId, setSelectedYearId] = useState<string>('');
    const [semesters, setSemesters] = useState<SemesterOption[]>([]);
    const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
    const [classes, setClasses] = useState<ClassOption[]>([]);
    const [selectedClassId, setSelectedClassId] = useState<string>('');
    const [subjects, setSubjects] = useState<SubjectOption[]>([]);
    const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

    const [examMode, setExamMode] = useState<ReportExamMode>('SAS');
    const [activeTab, setActiveTab] = useState<ActiveTab>('GRADES');

    const reportHeader = useMemo(
        () => getKurikulumMerdekaReportTitle(examMode, activeLang),
        [examMode, activeLang]
    );

    // Pengurutan Abjad & Pencarian Siswa
    const [nameSortOrder, setNameSortOrder] = useState<'asc' | 'desc'>('asc');
    const nameSortOrderRef = useRef(nameSortOrder);
    nameSortOrderRef.current = nameSortOrder;

    const [gradeSearchQuery, setGradeSearchQuery] = useState<string>('');
    const [rankingNameSort, setRankingNameSort] = useState<'asc' | 'desc' | null>(
        null
    );

    const handleToggleNameSort = useCallback(() => {
        setNameSortOrder((prev) => {
            const next = prev === 'asc' ? 'desc' : 'asc';
            setGradeRows((rows) => sortRowsByName(rows, next));
            return next;
        });
    }, []);

    const handleToggleRankingNameSort = useCallback(() => {
        setRankingNameSort((prev) => {
            if (prev === null) return 'asc';
            if (prev === 'asc') return 'desc';
            return null;
        });
    }, []);

    // Bobot Penilaian
    const [weights, setWeights] = useState({
        formative: 40,
        sts: 30,
        sas: 30,
    });
    const weightsRef = useRef(weights);
    weightsRef.current = weights;

    const totalWeight = weights.formative + weights.sts + weights.sas;
    const [tpCount, setTpCount] = useState<number>(3);

    // State Data Tab 1: Nilai Mapel
    const [gradeRows, setGradeRows] = useState<GradeSheetRow[]>([]);
    const [isLoadingSheet, setIsLoadingSheet] = useState<boolean>(false);
    const [isSavingGrades, setIsSavingGrades] = useState<boolean>(false);

    // State Data Tab 2: Catatan Wali Kelas, Kokurikuler P5 & Publikasi
    const [notesMap, setNotesMap] = useState<
        Map<string, StudentReportNoteRecord>
    >(new Map());
    const [classAllGrades, setClassAllGrades] = useState<
        StudentCrossSubjectGrade[]
    >([]);

    // Kosong ('') = otomatis mewarisi jadwal resmi sekolah/kelas; isi tanggal jika ingin override
    const [classReportDate, setClassReportDate] = useState<string>('');
    const classReportDateRef = useRef(classReportDate);
    classReportDateRef.current = classReportDate;

    const [reportPrintContext, setReportPrintContext] =
        useState<ReportPrintContext | null>(null);

    const [noteSearchQuery, setNoteSearchQuery] = useState<string>('');
    const [hasUnsavedNotes, setHasUnsavedNotes] = useState<boolean>(false);

    // Master Konfigurasi Projek P5 Tingkat Kelas
    const [p5Theme, setP5Theme] = useState<string>(P5_THEMES[0].idLabel);
    const [p5ActivityTitle, setP5ActivityTitle] = useState<string>('');
    const [p5Dimensions, setP5Dimensions] = useState<string[]>([
        'Bergotong Royong',
        'Bernalar Kritis',
        'Kreatif',
    ]);
    const [p5LevelByStudent, setP5LevelByStudent] = useState<
        Record<string, P5LevelCode>
    >({});

    // Modal Detail Siswa
    const [detailStudentRow, setDetailStudentRow] =
        useState<GradeSheetRow | null>(null);

    const [isSyncingAttendance, setIsSyncingAttendance] =
        useState<boolean>(false);
    const [isSavingAllNotes, setIsSavingAllNotes] = useState<boolean>(false);
    const [isPublishingBatch, setIsPublishingBatch] = useState<boolean>(false);
    const [printingStudentId, setPrintingStudentId] = useState<string | null>(
        null
    );
    const [isPrintingBatch, setIsPrintingBatch] = useState<boolean>(false);

    // State Data Tab 3: Peringkat Kelas
    const [rankings, setRankings] = useState<ClassRankingRow[]>([]);
    const [isLoadingRankings, setIsLoadingRankings] = useState<boolean>(false);

    const scopeRef = useRef({
        schoolId: resolvedSchoolId,
        yearId: selectedYearId,
        semesterId: selectedSemesterId,
        classId: selectedClassId,
        examMode,
    });
    scopeRef.current = {
        schoolId: resolvedSchoolId,
        yearId: selectedYearId,
        semesterId: selectedSemesterId,
        classId: selectedClassId,
        examMode,
    };

    // Muat konteks resmi tempat & tanggal raport (Sekolah / Kelas)
    useEffect(() => {
        if (!resolvedSchoolId || !selectedClassId || !selectedSemesterId) {
            setReportPrintContext(null);
            return;
        }
        let active = true;
        const loadPrintContext = async () => {
            const res = await gradeService.getReportPrintContext({
                schoolId: resolvedSchoolId,
                classId: selectedClassId,
                semesterId: selectedSemesterId,
            });
            if (active) {
                setReportPrintContext(res.data);
            }
        };
        void loadPrintContext();
        return () => {
            active = false;
        };
    }, [resolvedSchoolId, selectedClassId, selectedSemesterId]);

    // Sinkronisasi input override tanggal saat berpindah antara STS dan SAS
    useEffect(() => {
        const notesList = Array.from(notesMap.values());
        const existingOverride = notesList
            .map((n) => (examMode === 'STS' ? n.reportDateSts : n.reportDateSas))
            .find((d): d is string => Boolean(d && d.trim()));
        setClassReportDate(existingOverride ?? '');
    }, [examMode, notesMap]);

    // Muat preferensi format identitas Wali Kelas / Kepsek dari localStorage per sekolah
    useEffect(() => {
        if (!resolvedSchoolId) return;
        try {
            const saved = localStorage.getItem(
                getTeacherIdStorageKey(resolvedSchoolId)
            ) as SignerDropdownOption | null;
            if (saved && VALID_ID_LABEL_TYPES.includes(saved)) {
                setTeacherIdLabelType(saved);
            }
        } catch {
            // Abaikan jika storage tidak tersedia
        }
    }, [resolvedSchoolId]);

    const handleTeacherIdLabelTypeChange = (nextType: SignerDropdownOption) => {
        setTeacherIdLabelType(nextType);
        if (!resolvedSchoolId) return;
        try {
            localStorage.setItem(
                getTeacherIdStorageKey(resolvedSchoolId),
                nextType
            );
        } catch {
            // Abaikan jika storage penuh/diblokir
        }
        toast.success(
            nextType === 'AUTO'
                ? activeLang === 'en'
                    ? 'Report signature ID set to automatic (NIP / NUPTK from school profile).'
                    : 'Identitas tanda tangan raport diatur ke Otomatis (NIP / NUPTK profil sekolah).'
                : nextType === 'NONE'
                    ? activeLang === 'en'
                        ? 'Teacher & principal ID number hidden from report PDF.'
                        : 'Nomor induk Wali Kelas & Kepala Sekolah disembunyikan pada PDF.'
                    : activeLang === 'en'
                        ? `Report signature ID format set to ${nextType}.`
                        : `Format identitas tanda tangan raport diatur ke ${nextType}.`
        );
    };

    // 1. Resolusi School ID & Teacher ID
    useEffect(() => {
        let active = true;
        const initIdentity = async () => {
            let sId = authSchool?.id || authUser?.schoolId || '';
            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (!sId && user) {
                const { data: profile } = await supabase
                    .from('users')
                    .select('schoolId')
                    .eq('id', user.id)
                    .single();
                sId = (profile?.schoolId as string) || '';
            }

            if (active) setResolvedSchoolId(sId);

            if (sId && user) {
                const { data: teacherRow } = await supabase
                    .from('teachers')
                    .select('id')
                    .eq('schoolId', sId)
                    .eq('userId', user.id)
                    .maybeSingle();

                if (active && teacherRow?.id) {
                    setTeacherId(String(teacherRow.id));
                }
            }
        };

        void initIdentity();
        return () => {
            active = false;
        };
    }, [authSchool?.id, authUser?.schoolId]);

    // 2. Muat Tahun Ajaran, Semester, dan Mata Pelajaran
    useEffect(() => {
        if (!resolvedSchoolId) return;
        let active = true;

        const loadMasterFilters = async () => {
            const [ayRes, semRes, subjRes] = await Promise.all([
                supabase
                    .from('academic_years')
                    .select('id, name, isActive')
                    .eq('schoolId', resolvedSchoolId)
                    .order('startYear', { ascending: false }),
                supabase
                    .from('semesters')
                    .select('id, academicYearId, type, isActive')
                    .eq('schoolId', resolvedSchoolId)
                    .order('type', { ascending: true }),
                supabase
                    .from('subjects')
                    .select('id, code, name, category, sortOrder')
                    .eq('schoolId', resolvedSchoolId)
                    .eq('isActive', true)
                    .order('sortOrder', { ascending: true })
                    .order('name', { ascending: true }),
            ]);

            if (!active) return;

            const ayList = (ayRes.data ?? []) as AcademicYearOption[];
            const semList = (semRes.data ?? []) as SemesterOption[];
            const subjList = (subjRes.data ?? []) as SubjectOption[];

            setAcademicYears(ayList);
            setSemesters(semList);
            setSubjects(subjList);

            const activeAy = ayList.find((a) => a.isActive) ?? ayList[0];
            if (activeAy) {
                setSelectedYearId(activeAy.id);
                const relatedSems = semList.filter(
                    (s) => s.academicYearId === activeAy.id
                );
                const activeSem =
                    relatedSems.find((s) => s.isActive) ?? relatedSems[0];
                if (activeSem) setSelectedSemesterId(activeSem.id);
            }

            if (subjList.length > 0) {
                setSelectedSubjectId((prev) => prev || subjList[0].id);
            }
        };

        void loadMasterFilters();
        return () => {
            active = false;
        };
    }, [resolvedSchoolId]);

    const filteredSemesters = useMemo(
        () => semesters.filter((s) => s.academicYearId === selectedYearId),
        [semesters, selectedYearId]
    );

    useEffect(() => {
        if (
            filteredSemesters.length > 0 &&
            !filteredSemesters.some((s) => s.id === selectedSemesterId)
        ) {
            const activeSem =
                filteredSemesters.find((s) => s.isActive) ?? filteredSemesters[0];
            setSelectedSemesterId(activeSem.id);
        }
    }, [filteredSemesters, selectedSemesterId]);

    // 3. Muat Daftar Kelas
    useEffect(() => {
        if (!resolvedSchoolId || !selectedYearId) return;
        let active = true;

        const loadClasses = async () => {
            const { data, error } = await supabase
                .from('classes')
                .select(
                    'id, name, gradeLevel, homeroomTeacher:teachers(fullName, nip)'
                )
                .eq('schoolId', resolvedSchoolId)
                .eq('academicYearId', selectedYearId)
                .order('gradeLevel', { ascending: true })
                .order('name', { ascending: true });

            if (error || !active) return;

            let mapped: ClassOption[] = (data ?? []).map(
                (row: Record<string, unknown>) => {
                    const hr = row.homeroomTeacher as
                        | { fullName?: string; nip?: string | null }
                        | null
                        | undefined;
                    return {
                        id: String(row.id),
                        name: String(row.name),
                        gradeLevel: Number(row.gradeLevel ?? 1),
                        homeroomTeacherName: hr?.fullName || '-',
                        homeroomTeacherNip: hr?.nip || null,
                    };
                }
            );

            const allowedIds = homeroomClassIdsKey
                ? homeroomClassIdsKey.split(',')
                : [];
            if (isElementaryHomeroomRestricted && allowedIds.length > 0) {
                mapped = mapped.filter((c) => allowedIds.includes(c.id));
            }

            setClasses(mapped);
            setSelectedClassId((prev) => {
                if (mapped.length === 0) return '';
                if (mapped.some((c) => c.id === prev)) return prev;
                return mapped[0].id;
            });
        };

        void loadClasses();
        return () => {
            active = false;
        };
    }, [
        resolvedSchoolId,
        selectedYearId,
        isElementaryHomeroomRestricted,
        homeroomClassIdsKey,
    ]);

    // 4. Muat Lembar Nilai & Catatan Wali Kelas
    const loadGradeAndNotesData = useCallback(async () => {
        if (
            !resolvedSchoolId ||
            !selectedYearId ||
            !selectedSemesterId ||
            !selectedClassId ||
            !selectedSubjectId
        ) {
            setGradeRows([]);
            return;
        }

        setIsLoadingSheet(true);
        try {
            const [sheetRes, notesRes] = await Promise.all([
                gradeService.getSubjectGradeSheet({
                    schoolId: resolvedSchoolId,
                    academicYearId: selectedYearId,
                    semesterId: selectedSemesterId,
                    classId: selectedClassId,
                    subjectId: selectedSubjectId,
                    teacherId,
                }),
                gradeService.getClassReportNotes({
                    schoolId: resolvedSchoolId,
                    academicYearId: selectedYearId,
                    semesterId: selectedSemesterId,
                    classId: selectedClassId,
                }),
            ]);

            const sortedRows = sortRowsByName(
                sheetRes.data,
                nameSortOrderRef.current
            );
            const maxExistingTp = sortedRows.reduce(
                (max, r) => Math.max(max, r.grade.formativeScores.length),
                3
            );
            setTpCount(Math.max(3, maxExistingTp));
            setGradeRows(sortedRows);

            const hydratedMap = new Map<string, StudentReportNoteRecord>();
            const detectedLevels: Record<string, P5LevelCode> = {};

            sortedRows.forEach((r) => {
                const existing = notesRes.data.get(r.student.id);
                const noteRecord =
                    existing ??
                    createDefaultNoteRecord({
                        schoolId: resolvedSchoolId,
                        academicYearId: selectedYearId,
                        semesterId: selectedSemesterId,
                        classId: selectedClassId,
                        studentId: r.student.id,
                    });
                hydratedMap.set(r.student.id, noteRecord);
                detectedLevels[r.student.id] = detectP5LevelFromText(
                    noteRecord.cocurricularNote
                );
            });

            const existingOverride = Array.from(notesRes.data.values())
                .map((n) =>
                    scopeRef.current.examMode === 'STS'
                        ? n.reportDateSts
                        : n.reportDateSas
                )
                .find((d): d is string => Boolean(d && d.trim()));

            setClassReportDate(existingOverride ?? '');
            setNotesMap(hydratedMap);
            setP5LevelByStudent(detectedLevels);
            setHasUnsavedNotes(false);
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : trRef.current('grades.errLoadSheet')
            );
        } finally {
            setIsLoadingSheet(false);
        }
    }, [
        resolvedSchoolId,
        selectedYearId,
        selectedSemesterId,
        selectedClassId,
        selectedSubjectId,
        teacherId,
    ]);

    useEffect(() => {
        void loadGradeAndNotesData();
    }, [loadGradeAndNotesData]);

    // 5. Muat Nilai Seluruh Mapel untuk Generator Catatan & P5 Otomatis di Tab 2
    const loadAllClassGradesForNotes = useCallback(async () => {
        if (!resolvedSchoolId || !selectedSemesterId || !selectedClassId) return;
        const { data } = await supabase
            .from('student_grades')
            .select(
                'studentId, subjectId, formativeAvg, stsScore, sasScore, finalScore'
            )
            .eq('schoolId', resolvedSchoolId)
            .eq('semesterId', selectedSemesterId)
            .eq('classId', selectedClassId);

        if (data) {
            setClassAllGrades(
                data.map((r: Record<string, unknown>) => ({
                    studentId: String(r.studentId),
                    subjectId: String(r.subjectId),
                    formativeAvg:
                        r.formativeAvg !== null && r.formativeAvg !== undefined
                            ? Number(r.formativeAvg)
                            : null,
                    stsScore:
                        r.stsScore !== null && r.stsScore !== undefined
                            ? Number(r.stsScore)
                            : null,
                    sasScore:
                        r.sasScore !== null && r.sasScore !== undefined
                            ? Number(r.sasScore)
                            : null,
                    finalScore:
                        r.finalScore !== null && r.finalScore !== undefined
                            ? Number(r.finalScore)
                            : null,
                }))
            );
        }
    }, [resolvedSchoolId, selectedSemesterId, selectedClassId]);

    useEffect(() => {
        if (activeTab === 'NOTES') {
            void loadAllClassGradesForNotes();
        }
    }, [activeTab, loadAllClassGradesForNotes]);

    // 6. Muat Peringkat Kelas saat Tab Ranking dibuka
    const loadRankings = useCallback(async () => {
        if (!resolvedSchoolId || !selectedSemesterId || !selectedClassId) return;
        setIsLoadingRankings(true);
        try {
            const res = await gradeService.getClassRankings({
                schoolId: resolvedSchoolId,
                semesterId: selectedSemesterId,
                classId: selectedClassId,
                examType: examMode,
            });
            setRankings(res.data);
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : trRef.current('grades.errLoadRanking')
            );
        } finally {
            setIsLoadingRankings(false);
        }
    }, [resolvedSchoolId, selectedSemesterId, selectedClassId, examMode]);

    useEffect(() => {
        if (activeTab === 'RANKING') {
            void loadRankings();
        }
    }, [activeTab, loadRankings]);

    // Handler Input Tab 1
    const handleFormativeTpChange = useCallback(
        (studentId: string, tpIndex: number, rawValue: string) => {
            const parsedVal = clampScore(rawValue);
            setGradeRows((prev) =>
                prev.map((row) => {
                    if (row.student.id !== studentId) return row;

                    const nextScores = [...row.grade.formativeScores];
                    while (nextScores.length <= tpIndex) {
                        nextScores.push(Number.NaN);
                    }
                    nextScores[tpIndex] = parsedVal === null ? Number.NaN : parsedVal;

                    while (
                        nextScores.length > 0 &&
                        Number.isNaN(nextScores[nextScores.length - 1])
                    ) {
                        nextScores.pop();
                    }

                    const nextAvg = computeFormativeAverage(nextScores);
                    const nextFinal = row.isManualFinalScore
                        ? row.grade.finalScore
                        : computeWeightedFinalScore(
                            nextAvg,
                            row.grade.stsScore,
                            row.grade.sasScore,
                            weightsRef.current
                        );

                    return {
                        ...row,
                        grade: {
                            ...row.grade,
                            formativeScores: nextScores,
                            formativeAvg: nextAvg,
                            finalScore: nextFinal,
                            predicate: computePredicate(nextFinal),
                        },
                    };
                })
            );
        },
        []
    );

    const handleExamScoreChange = useCallback(
        (
            studentId: string,
            field: 'stsScore' | 'sasScore' | 'finalScore',
            rawValue: string
        ) => {
            const parsedVal = clampScore(rawValue);
            setGradeRows((prev) =>
                prev.map((row) => {
                    if (row.student.id !== studentId) return row;

                    if (field === 'finalScore') {
                        return {
                            ...row,
                            isManualFinalScore: parsedVal !== null,
                            grade: {
                                ...row.grade,
                                finalScore: parsedVal,
                                predicate: computePredicate(parsedVal),
                            },
                        };
                    }

                    const nextSts =
                        field === 'stsScore' ? parsedVal : row.grade.stsScore;
                    const nextSas =
                        field === 'sasScore' ? parsedVal : row.grade.sasScore;
                    const nextFinal = row.isManualFinalScore
                        ? row.grade.finalScore
                        : computeWeightedFinalScore(
                            row.grade.formativeAvg,
                            nextSts,
                            nextSas,
                            weightsRef.current
                        );

                    return {
                        ...row,
                        grade: {
                            ...row.grade,
                            stsScore: nextSts,
                            sasScore: nextSas,
                            finalScore: nextFinal,
                            predicate: computePredicate(nextFinal),
                        },
                    };
                })
            );
        },
        []
    );

    const handleDescriptionChange = useCallback(
        (
            studentId: string,
            field: 'stsCompetencyDescription' | 'competencyDescription',
            value: string
        ) => {
            setGradeRows((prev) =>
                prev.map((row) =>
                    row.student.id === studentId
                        ? {
                            ...row,
                            grade: {
                                ...row.grade,
                                [field]: value,
                            },
                        }
                        : row
                )
            );
        },
        []
    );

    const handleRecalculateAll = () => {
        setGradeRows((prev) =>
            prev.map((row) => {
                const nextFinal = computeWeightedFinalScore(
                    row.grade.formativeAvg,
                    row.grade.stsScore,
                    row.grade.sasScore,
                    weights
                );
                return {
                    ...row,
                    isManualFinalScore: false,
                    grade: {
                        ...row.grade,
                        finalScore: nextFinal,
                        predicate: computePredicate(nextFinal),
                    },
                };
            })
        );
        toast.success(tr('grades.toastRecalculated'));
    };

    const handleAutoFillDescriptions = () => {
        const subjName =
            subjects.find((s) => s.id === selectedSubjectId)?.name ||
            'mata pelajaran ini';

        setGradeRows((prev) =>
            prev.map((row) => {
                const stsBasis = row.grade.stsScore ?? row.grade.formativeAvg;
                const sasBasis = row.grade.finalScore;

                return {
                    ...row,
                    grade: {
                        ...row.grade,
                        stsCompetencyDescription:
                            row.grade.stsCompetencyDescription?.trim()
                                ? row.grade.stsCompetencyDescription
                                : buildAutoDescription(subjName, stsBasis, true),
                        competencyDescription: row.grade.competencyDescription?.trim()
                            ? row.grade.competencyDescription
                            : buildAutoDescription(subjName, sasBasis, false),
                    },
                };
            })
        );
        toast.success(tr('grades.toastAutoDescFilled'));
    };

    const handleSaveAllGrades = async () => {
        if (gradeRows.length === 0) return;
        setIsSavingGrades(true);
        try {
            const records = gradeRows.map((r) => ({
                ...r.grade,
                formativeScores: r.grade.formativeScores.filter(
                    (n) => !Number.isNaN(n)
                ),
            }));
            const res = await gradeService.saveSubjectGradesBatch(records);
            toast.success(res.message);
            await loadGradeAndNotesData();
        } catch (err) {
            toast.error(
                err instanceof Error ? err.message : tr('grades.errSaveGrades')
            );
        } finally {
            setIsSavingGrades(false);
        }
    };

    // Handler Input Tab 2
    const updateStudentNoteState = useCallback(
        (
            studentId: string,
            updater: (prev: StudentReportNoteRecord) => StudentReportNoteRecord
        ) => {
            setHasUnsavedNotes(true);
            setNotesMap((prev) => {
                const next = new Map(prev);
                const current =
                    prev.get(studentId) ??
                    createDefaultNoteRecord({
                        schoolId: scopeRef.current.schoolId,
                        academicYearId: scopeRef.current.yearId,
                        semesterId: scopeRef.current.semesterId,
                        classId: scopeRef.current.classId,
                        studentId,
                        stsOverrideDate:
                            scopeRef.current.examMode === 'STS'
                                ? classReportDateRef.current
                                : null,
                        sasOverrideDate:
                            scopeRef.current.examMode === 'SAS'
                                ? classReportDateRef.current
                                : null,
                    });
                next.set(studentId, updater(current));
                return next;
            });
        },
        []
    );

    const handleClassReportDateChange = (newDate: string) => {
        const cleanDate = newDate.trim();
        setClassReportDate(cleanDate);
        setHasUnsavedNotes(true);
        setNotesMap((prev) => {
            const next = new Map(prev);
            prev.forEach((current, sId) => {
                next.set(sId, {
                    ...current,
                    reportDateSts:
                        examMode === 'STS' ? cleanDate || null : current.reportDateSts,
                    reportDateSas:
                        examMode === 'SAS' ? cleanDate || null : current.reportDateSas,
                });
            });
            return next;
        });
    };

    const toggleP5Dimension = (idLabel: string) => {
        setP5Dimensions((prev) =>
            prev.includes(idLabel)
                ? prev.filter((d) => d !== idLabel)
                : [...prev, idLabel]
        );
    };

    const p5ConfigRef = useRef({
        theme: p5Theme,
        activityTitle: p5ActivityTitle,
        dimensions: p5Dimensions,
    });
    p5ConfigRef.current = {
        theme: p5Theme,
        activityTitle: p5ActivityTitle,
        dimensions: p5Dimensions,
    };

    const handleStudentP5LevelChange = useCallback(
        (row: GradeSheetRow, newLevel: P5LevelCode) => {
            setP5LevelByStudent((prev) => ({
                ...prev,
                [row.student.id]: newLevel,
            }));

            const narrative = composeP5Narrative({
                studentName: row.student.fullName,
                theme: p5ConfigRef.current.theme,
                activityTitle: p5ConfigRef.current.activityTitle,
                dimensions: p5ConfigRef.current.dimensions,
                level: newLevel,
            });

            updateStudentNoteState(row.student.id, (prev) => ({
                ...prev,
                cocurricularNote: narrative,
            }));
        },
        [updateStudentNoteState]
    );

    const getStudentSubjectScores = useCallback(
        (studentId: string): { subjectName: string; score: number }[] => {
            const subjectNameById = new Map(subjects.map((s) => [s.id, s.name]));
            return classAllGrades
                .filter((g) => g.studentId === studentId)
                .map((g) => {
                    const rawScore =
                        examMode === 'STS'
                            ? (g.stsScore ?? g.formativeAvg)
                            : (g.finalScore ?? g.sasScore ?? g.stsScore);
                    return {
                        subjectName:
                            subjectNameById.get(g.subjectId) || 'Mata Pelajaran',
                        score: rawScore,
                    };
                })
                .filter(
                    (item): item is { subjectName: string; score: number } =>
                        item.score !== null && !Number.isNaN(item.score)
                );
        },
        [classAllGrades, subjects, examMode]
    );

    const handleGenerateSingleStudentNotes = useCallback(
        (row: GradeSheetRow) => {
            const subjectScores = getStudentSubjectScores(row.student.id);
            const inferredLevel = inferP5LevelFromScores(subjectScores);
            const mode = scopeRef.current.examMode;

            setP5LevelByStudent((prev) => ({
                ...prev,
                [row.student.id]: inferredLevel,
            }));

            updateStudentNoteState(row.student.id, (prev) => {
                const autoHomeroom = buildAutoHomeroomNote({
                    studentName: row.student.fullName,
                    mode,
                    subjectScores,
                    sickDays: mode === 'STS' ? prev.stsSickDays : prev.sickDays,
                    permissionDays:
                        mode === 'STS' ? prev.stsPermissionDays : prev.permissionDays,
                    alphaDays: mode === 'STS' ? prev.stsAlphaDays : prev.alphaDays,
                    extracurriculars: prev.extracurriculars,
                });

                const autoP5 = composeP5Narrative({
                    studentName: row.student.fullName,
                    theme: p5ConfigRef.current.theme,
                    activityTitle: p5ConfigRef.current.activityTitle,
                    dimensions: p5ConfigRef.current.dimensions,
                    level: inferredLevel,
                });

                return {
                    ...prev,
                    stsHomeroomNote:
                        mode === 'STS' ? autoHomeroom : prev.stsHomeroomNote,
                    homeroomNote: mode === 'SAS' ? autoHomeroom : prev.homeroomNote,
                    cocurricularNote: mode === 'SAS' ? autoP5 : prev.cocurricularNote,
                };
            });

            toast.success(
                trRef.current('grades.toastSingleGenerated', {
                    level: inferredLevel,
                    name: row.student.fullName,
                })
            );
        },
        [getStudentSubjectScores, updateStudentNoteState]
    );

    const handleGenerateAllClassNotes = (overwriteExisting: boolean) => {
        if (gradeRows.length === 0) return;

        let updatedCount = 0;
        const nextLevels: Record<string, P5LevelCode> = { ...p5LevelByStudent };

        setNotesMap((prev) => {
            const next = new Map(prev);
            gradeRows.forEach((row) => {
                const current =
                    prev.get(row.student.id) ??
                    createDefaultNoteRecord({
                        schoolId: resolvedSchoolId,
                        academicYearId: selectedYearId,
                        semesterId: selectedSemesterId,
                        classId: selectedClassId,
                        studentId: row.student.id,
                        stsOverrideDate: examMode === 'STS' ? classReportDate : null,
                        sasOverrideDate: examMode === 'SAS' ? classReportDate : null,
                    });
                const subjectScores = getStudentSubjectScores(row.student.id);
                const inferredLevel = inferP5LevelFromScores(subjectScores);

                const existingNote =
                    examMode === 'STS'
                        ? current.stsHomeroomNote
                        : current.homeroomNote;

                const shouldFillHomeroom =
                    overwriteExisting || !existingNote?.trim();
                const shouldFillP5 =
                    examMode === 'SAS' &&
                    (overwriteExisting || !current.cocurricularNote?.trim());

                if (shouldFillHomeroom || shouldFillP5) {
                    updatedCount += 1;
                }

                if (shouldFillP5) {
                    nextLevels[row.student.id] = inferredLevel;
                }

                const autoHomeroom = buildAutoHomeroomNote({
                    studentName: row.student.fullName,
                    mode: examMode,
                    subjectScores,
                    sickDays:
                        examMode === 'STS' ? current.stsSickDays : current.sickDays,
                    permissionDays:
                        examMode === 'STS'
                            ? current.stsPermissionDays
                            : current.permissionDays,
                    alphaDays:
                        examMode === 'STS' ? current.stsAlphaDays : current.alphaDays,
                    extracurriculars: current.extracurriculars,
                });

                const autoP5 = composeP5Narrative({
                    studentName: row.student.fullName,
                    theme: p5Theme,
                    activityTitle: p5ActivityTitle,
                    dimensions: p5Dimensions,
                    level: inferredLevel,
                });

                next.set(row.student.id, {
                    ...current,
                    stsHomeroomNote:
                        examMode === 'STS' && shouldFillHomeroom
                            ? autoHomeroom
                            : current.stsHomeroomNote,
                    homeroomNote:
                        examMode === 'SAS' && shouldFillHomeroom
                            ? autoHomeroom
                            : current.homeroomNote,
                    cocurricularNote: shouldFillP5 ? autoP5 : current.cocurricularNote,
                });
            });
            return next;
        });

        setP5LevelByStudent(nextLevels);
        setHasUnsavedNotes(true);
        toast.success(
            tr('grades.toastAllGenerated', { count: updatedCount })
        );
    };

    const handleBulkPromotionStatus = (status: PromotionStatus) => {
        if (gradeRows.length === 0) return;
        setHasUnsavedNotes(true);
        setNotesMap((prev) => {
            const next = new Map(prev);
            prev.forEach((current, sId) => {
                next.set(sId, {
                    ...current,
                    promotionStatus: status,
                });
            });
            return next;
        });
        toast.success(
            tr('grades.toastBulkPromoUpdated', {
                status: status.replace('_', ' '),
            })
        );
    };

    const handleSaveAllNotesBatch = async () => {
        if (gradeRows.length === 0) return;
        setIsSavingAllNotes(true);
        try {
            const cleanDate = classReportDate.trim() || null;
            for (const row of gradeRows) {
                const note =
                    notesMap.get(row.student.id) ??
                    createDefaultNoteRecord({
                        schoolId: resolvedSchoolId,
                        academicYearId: selectedYearId,
                        semesterId: selectedSemesterId,
                        classId: selectedClassId,
                        studentId: row.student.id,
                    });
                await gradeService.saveStudentReportNote(
                    {
                        ...note,
                        reportDateSts:
                            examMode === 'STS' ? cleanDate : note.reportDateSts,
                        reportDateSas:
                            examMode === 'SAS' ? cleanDate : note.reportDateSas,
                    },
                    authUser?.id
                );
            }
            setHasUnsavedNotes(false);
            toast.success(
                activeLang === 'en'
                    ? `${reportHeader.title} notes saved for ${gradeRows.length} students.`
                    : `Catatan ${reportHeader.title} untuk ${gradeRows.length} siswa berhasil disimpan.`
            );
            await loadGradeAndNotesData();
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : tr('grades.errSaveAllNotes')
            );
        } finally {
            setIsSavingAllNotes(false);
        }
    };

    const handleSyncDailyAttendance = async () => {
        if (!resolvedSchoolId || !selectedSemesterId || !selectedClassId) return;
        setIsSyncingAttendance(true);
        try {
            const res = await gradeService.syncAttendanceFromDaily({
                schoolId: resolvedSchoolId,
                semesterId: selectedSemesterId,
                classId: selectedClassId,
            });
            toast.success(res.message);
            await loadGradeAndNotesData();
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : tr('grades.errSyncAttendance')
            );
        } finally {
            setIsSyncingAttendance(false);
        }
    };

    const handlePublishAllClassReports = async (
        mode: ReportExamMode,
        publish: boolean
    ) => {
        if (
            !resolvedSchoolId ||
            !selectedYearId ||
            !selectedSemesterId ||
            !selectedClassId
        )
            return;
        setIsPublishingBatch(true);
        try {
            const studentIds = gradeRows.map((r) => r.student.id);
            const res = await gradeService.publishClassReportsBatch({
                schoolId: resolvedSchoolId,
                academicYearId: selectedYearId,
                semesterId: selectedSemesterId,
                classId: selectedClassId,
                studentIds,
                existingNotesMap: notesMap,
                mode,
                isPublished: publish,
                updatedBy: authUser?.id,
            });
            toast.success(res.message);
            await loadGradeAndNotesData();
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : tr('grades.errPublishBatch')
            );
        } finally {
            setIsPublishingBatch(false);
        }
    };

    const currentClassContext = useMemo((): ClassReportContext | null => {
        const cls = classes.find((c) => c.id === selectedClassId);
        const ay = academicYears.find((a) => a.id === selectedYearId);
        const sem = semesters.find((s) => s.id === selectedSemesterId);
        if (!cls || !ay || !sem) return null;

        return {
            classId: cls.id,
            className: cls.name,
            gradeLevel: cls.gradeLevel,
            academicYearName: ay.name,
            semesterType: sem.type,
            homeroomTeacherName: cls.homeroomTeacherName,
            homeroomTeacherNip: cls.homeroomTeacherNip,
            teacherIdLabelType:
                teacherIdLabelType === 'AUTO' ? undefined : teacherIdLabelType,
        };
    }, [
        classes,
        selectedClassId,
        academicYears,
        selectedYearId,
        semesters,
        selectedSemesterId,
        teacherIdLabelType,
    ]);

    const currentClassContextRef = useRef(currentClassContext);
    currentClassContextRef.current = currentClassContext;

    const notesMapRef = useRef(notesMap);
    notesMapRef.current = notesMap;

    const handlePrintSingleStudentPdf = useCallback(
        async (row: GradeSheetRow) => {
            const { schoolId, semesterId, examMode: mode } = scopeRef.current;
            const ctx = currentClassContextRef.current;
            if (!schoolId || !semesterId || !ctx) return;

            setPrintingStudentId(row.student.id);
            try {
                const bundleRes =
                    await gradeService.getStudentCompleteReportBundle({
                        schoolId,
                        semesterId,
                        studentId: row.student.id,
                        classId: ctx.classId,
                    });

                const resolvedSigners = bundleRes.data.signers;
                const resolvedCtx = bundleRes.data.printContext;
                const manualOverride =
                    teacherIdLabelTypeRef.current === 'AUTO'
                        ? undefined
                        : teacherIdLabelTypeRef.current;

                const effectiveClassContext: ClassReportContext = {
                    ...ctx,
                    homeroomTeacherName:
                        resolvedSigners?.homeroomName ?? ctx.homeroomTeacherName,
                    homeroomTeacherNip:
                        resolvedSigners?.homeroomNip ?? ctx.homeroomTeacherNip,
                    homeroomTeacherNuptk:
                        resolvedSigners?.homeroomNuptk ??
                        ctx.homeroomTeacherNuptk ??
                        null,
                    reportSignerIdMode:
                        resolvedSigners?.signerIdMode ??
                        bundleRes.data.school.reportSignerIdMode,
                    teacherIdLabelType: manualOverride,
                    reportCity:
                        resolvedCtx?.reportCity ?? bundleRes.data.school.reportCity,
                    stsReportDate: resolvedCtx?.defaults.classStsDate ?? null,
                    sasReportDate: resolvedCtx?.defaults.classSasDate ?? null,
                };

                const note =
                    notesMapRef.current.get(row.student.id) ??
                    createDefaultNoteRecord({
                        schoolId,
                        academicYearId: scopeRef.current.yearId,
                        semesterId,
                        classId: scopeRef.current.classId,
                        studentId: row.student.id,
                        stsOverrideDate:
                            mode === 'STS' ? classReportDateRef.current : null,
                        sasOverrideDate:
                            mode === 'SAS' ? classReportDateRef.current : null,
                    });

                await generateCurriculumMerdekaReportPdf({
                    mode,
                    lang: activeLang,
                    teacherIdLabelType: manualOverride,
                    school: bundleRes.data.school,
                    classContext: effectiveClassContext,
                    student: row.student,
                    subjects: bundleRes.data.subjects,
                    grades: bundleRes.data.grades,
                    reportNote: note,
                    achievements: bundleRes.data.achievements,
                    printContext: resolvedCtx,
                });

                const docTitle = getKurikulumMerdekaReportTitle(mode, activeLang).title;
                toast.success(
                    activeLang === 'en'
                        ? `${docTitle} PDF for ${row.student.fullName} downloaded.`
                        : `PDF ${docTitle} untuk ${row.student.fullName} berhasil diunduh.`
                );
            } catch (err) {
                toast.error(
                    err instanceof Error
                        ? err.message
                        : trRef.current('grades.errPrintPdf')
                );
            } finally {
                setPrintingStudentId(null);
            }
        },
        [activeLang]
    );

    const handlePrintEntireClassPdf = async () => {
        if (
            !resolvedSchoolId ||
            !selectedSemesterId ||
            !selectedClassId ||
            !currentClassContext ||
            gradeRows.length === 0
        )
            return;

        setIsPrintingBatch(true);
        try {
            const studentIds = gradeRows.map((r) => r.student.id);
            const batchRes = await gradeService.getClassCompleteReportBundles({
                schoolId: resolvedSchoolId,
                semesterId: selectedSemesterId,
                classId: selectedClassId,
                studentIds,
            });

            const resolvedSigners = batchRes.data.signers;
            const resolvedCtx = batchRes.data.printContext;
            const manualOverride =
                teacherIdLabelType === 'AUTO' ? undefined : teacherIdLabelType;

            const effectiveClassContext: ClassReportContext = {
                ...currentClassContext,
                homeroomTeacherName:
                    resolvedSigners?.homeroomName ??
                    currentClassContext.homeroomTeacherName,
                homeroomTeacherNip:
                    resolvedSigners?.homeroomNip ??
                    currentClassContext.homeroomTeacherNip,
                homeroomTeacherNuptk:
                    resolvedSigners?.homeroomNuptk ??
                    currentClassContext.homeroomTeacherNuptk ??
                    null,
                reportSignerIdMode:
                    resolvedSigners?.signerIdMode ??
                    batchRes.data.school.reportSignerIdMode,
                teacherIdLabelType: manualOverride,
                reportCity:
                    resolvedCtx?.reportCity ?? batchRes.data.school.reportCity,
                stsReportDate: resolvedCtx?.defaults.classStsDate ?? null,
                sasReportDate: resolvedCtx?.defaults.classSasDate ?? null,
            };

            const inputs = gradeRows.map((row) => ({
                mode: examMode,
                lang: activeLang,
                teacherIdLabelType: manualOverride,
                school: batchRes.data.school,
                classContext: effectiveClassContext,
                student: row.student,
                subjects: batchRes.data.subjects,
                grades: batchRes.data.gradesByStudent.get(row.student.id) ?? [],
                reportNote:
                    notesMap.get(row.student.id) ??
                    createDefaultNoteRecord({
                        schoolId: resolvedSchoolId,
                        academicYearId: selectedYearId,
                        semesterId: selectedSemesterId,
                        classId: selectedClassId,
                        studentId: row.student.id,
                        stsOverrideDate:
                            examMode === 'STS' ? classReportDate : null,
                        sasOverrideDate:
                            examMode === 'SAS' ? classReportDate : null,
                    }),
                achievements:
                    batchRes.data.achievementsByStudent.get(row.student.id) ?? [],
                printContext: resolvedCtx,
            }));

            await generateClassBatchReportPdf(inputs);
            toast.success(
                activeLang === 'en'
                    ? `${inputs.length} ${reportHeader.title} PDFs downloaded.`
                    : `PDF ${reportHeader.title} untuk ${inputs.length} siswa berhasil diunduh.`
            );
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : tr('grades.errPrintClassPdf')
            );
        } finally {
            setIsPrintingBatch(false);
        }
    };

    const filteredGradeRows = useMemo(() => {
        const q = gradeSearchQuery.trim().toLowerCase();
        if (!q) return gradeRows;
        return gradeRows.filter(
            (r) =>
                r.student.fullName.toLowerCase().includes(q) ||
                r.student.nisn.toLowerCase().includes(q) ||
                (r.student.nis ?? '').toLowerCase().includes(q)
        );
    }, [gradeRows, gradeSearchQuery]);

    const filteredNoteRows = useMemo(() => {
        const q = noteSearchQuery.trim().toLowerCase();
        if (!q) return gradeRows;
        return gradeRows.filter(
            (r) =>
                r.student.fullName.toLowerCase().includes(q) ||
                r.student.nisn.toLowerCase().includes(q) ||
                (r.student.nis ?? '').toLowerCase().includes(q)
        );
    }, [gradeRows, noteSearchQuery]);

    const displayedRankings = useMemo(() => {
        if (!rankingNameSort) return rankings;
        const copy = [...rankings];
        copy.sort((a, b) => {
            const cmp = ID_COLLATOR.compare(a.fullName, b.fullName);
            return rankingNameSort === 'asc' ? cmp : -cmp;
        });
        return copy;
    }, [rankings, rankingNameSort]);

    // Statistik Ringkas Real-Time (Unified Telemetry Strip)
    const summaryMetrics = useMemo(() => {
        const totalStudents = gradeRows.length;
        const activeScores = gradeRows
            .map((r) =>
                examMode === 'STS'
                    ? (r.grade.stsScore ?? r.grade.formativeAvg)
                    : r.grade.finalScore
            )
            .filter((v): v is number => v !== null && !Number.isNaN(v));

        const subjectAvg =
            activeScores.length > 0
                ? activeScores.reduce((acc, cur) => acc + cur, 0) /
                activeScores.length
                : null;

        let publishedCount = 0;
        let notedCount = 0;
        gradeRows.forEach((r) => {
            const n = notesMap.get(r.student.id);
            if (!n) return;
            const isPub =
                examMode === 'STS' ? n.isStsPublished : n.isSasPublished;
            const hasText =
                examMode === 'STS'
                    ? Boolean(n.stsHomeroomNote?.trim())
                    : Boolean(n.homeroomNote?.trim());
            if (isPub) publishedCount += 1;
            if (hasText) notedCount += 1;
        });

        const gradedPct =
            totalStudents > 0
                ? Math.round((activeScores.length / totalStudents) * 100)
                : 0;
        const publishedPct =
            totalStudents > 0
                ? Math.round((publishedCount / totalStudents) * 100)
                : 0;

        return {
            totalStudents,
            gradedCount: activeScores.length,
            gradedPct,
            subjectAvg,
            publishedCount,
            publishedPct,
            notedCount,
        };
    }, [gradeRows, examMode, notesMap]);

    const topThreeRankings = useMemo(() => {
        return [...rankings]
            .filter((r) => r.rank !== null && r.rank >= 1 && r.rank <= 3)
            .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
            .slice(0, 3);
    }, [rankings]);

    const p5LevelOptions = useMemo(
        () =>
            P5_LEVEL_META.map((opt) => ({
                code: opt.code,
                label: tr(opt.labelKey),
            })),
        [tr]
    );

    const staticNoteRowLabels = useMemo(
        () => ({
            attSickTitle: tr('grades.attSickTitle'),
            attPermTitle: tr('grades.attPermTitle'),
            attAlphaTitle: tr('grades.attAlphaTitle'),
            attSickShort: tr('grades.attSickShort'),
            attPermShort: tr('grades.attPermShort'),
            attAlphaShort: tr('grades.attAlphaShort'),
            p5EmptyPreview: tr('grades.p5EmptyPreview'),
            homeroomNotePlaceholder: tr('grades.homeroomNotePlaceholder'),
            btnAutoSingleTooltip: tr('grades.btnAutoSingleTooltip'),
            promoProses: tr('grades.promoProses'),
            promoNaik: tr('grades.promoNaik'),
            promoTinggal: tr('grades.promoTinggal'),
            promoLulus: tr('grades.promoLulus'),
            promoTidakLulus: tr('grades.promoTidakLulus'),
            statusPublished: tr('grades.statusPublished'),
            statusDraft: tr('grades.statusDraft'),
            btnPdf: tr('grades.btnPdf'),
        }),
        [tr]
    );

    const placeholderDescSts = tr('grades.placeholderDescSts');
    const placeholderDescSas = tr('grades.placeholderDescSas');
    const selectedSubjectObj = useMemo(
        () => subjects.find((s) => s.id === selectedSubjectId),
        [subjects, selectedSubjectId]
    );

    // Tanggal resmi sekolah/kelas yang aktif saat input tanggal override kosong
    const officialSchoolReportDateLabel = useMemo(() => {
        const rawOfficialDate =
            examMode === 'STS'
                ? reportPrintContext?.stsReportDate
                : reportPrintContext?.sasReportDate;
        return formatShortReportDate(rawOfficialDate, activeLang);
    }, [examMode, reportPrintContext, activeLang]);

    return (
        <div className="p-4 sm:p-6 lg:p-7 max-w-[1600px] mx-auto space-y-5">
            {/* ==================================================================== */}
            {/* COMMAND SURFACE: IDENTITAS, SAKLAR STS/SAS & FILTER AKADEMIK         */}
            {/* ==================================================================== */}
            <section className="rounded-2xl border border-border/80 bg-card shadow-2xs overflow-hidden">
                {/* Baris Atas: Judul + Saklar Dokumen STS/SAS Simetris */}
                <div className="p-5 sm:px-6 sm:py-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
                    <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70 font-semibold">
                                <GraduationCap className="w-3.5 h-3.5" />
                                {activeLang === 'en'
                                    ? 'Academic Assessment & Report'
                                    : 'Penilaian & Rapor Kurikulum Merdeka'}
                            </span>

                            {currentClassContext && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-muted/70 text-muted-foreground font-medium">
                                    <span className="font-semibold text-foreground">
                                        {currentClassContext.className}
                                    </span>
                                    <span className="opacity-50">•</span>
                                    <span>
                                        {tr('grades.homeroomPrefix')}:{' '}
                                        <span className="text-foreground font-medium">
                                            {currentClassContext.homeroomTeacherName}
                                        </span>
                                    </span>
                                </span>
                            )}
                        </div>

                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                            {tr('grades.pageTitle')}
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl leading-relaxed">
                            {tr('grades.pageSubtitle')}
                        </p>
                    </div>

                    {/* Saklar Mode Dokumen STS vs SAS (Lebar Simetris, Hierarki Tegas) */}
                    <div className="flex flex-col sm:items-end gap-2 shrink-0">
                        <div
                            role="group"
                            aria-label="Report Document Mode"
                            className="grid grid-cols-2 p-1 rounded-xl border border-border bg-muted/60 w-full sm:w-107.5"
                        >
                            <button
                                type="button"
                                onClick={() => setExamMode('STS')}
                                className={cn(
                                    'flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                                    examMode === 'STS'
                                        ? 'bg-background text-foreground shadow-xs ring-1 ring-amber-400/70'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                <span
                                    className={cn(
                                        'px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider',
                                        examMode === 'STS'
                                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                            : 'bg-muted text-muted-foreground'
                                    )}
                                >
                                    STS
                                </span>
                                <span className="truncate">
                                    {activeLang === 'en'
                                        ? 'Mid-Semester'
                                        : 'Tengah Semester'}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setExamMode('SAS')}
                                className={cn(
                                    'flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                                    examMode === 'SAS'
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                <span
                                    className={cn(
                                        'px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider',
                                        examMode === 'SAS'
                                            ? 'bg-white/20 text-white'
                                            : 'bg-muted text-muted-foreground'
                                    )}
                                >
                                    SAS
                                </span>
                                <span className="truncate">
                                    {activeLang === 'en'
                                        ? 'Semester Report'
                                        : 'Hasil Belajar'}
                                </span>
                            </button>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground px-1">
                            <FileCheck2
                                className={cn(
                                    'w-3.5 h-3.5 shrink-0',
                                    examMode === 'SAS'
                                        ? 'text-emerald-600'
                                        : 'text-amber-600'
                                )}
                            />
                            <span>
                                {examMode === 'SAS'
                                    ? activeLang === 'en'
                                        ? `${reportHeader.title} • Includes Extracurricular, P5 & Principal Stamp`
                                        : `${reportHeader.title} • Termasuk Ekskul, P5, TTD Kepsek & Stempel`
                                    : activeLang === 'en'
                                        ? `${reportHeader.title} • Mid-Semester Progress Format`
                                        : `${reportHeader.title} • Format Capaian Tengah Semester`}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Baris Filter Akademik Terpadu (4 Kolom dengan Pembatas Halus) */}
                <div className="border-t border-border/70 bg-muted/20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/70">
                    <div className="px-4 py-3 sm:px-5 space-y-1">
                        <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            <Calendar className="w-3 h-3 text-emerald-600" />
                            <span>{tr('grades.filterYear')}</span>
                        </label>
                        <select
                            value={selectedYearId}
                            onChange={(e) => setSelectedYearId(e.target.value)}
                            className="w-full h-9 px-2.5 text-xs sm:text-sm rounded-lg border border-input bg-background font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 transition-all"
                        >
                            {academicYears.map((ay) => (
                                <option key={ay.id} value={ay.id}>
                                    {ay.name} {ay.isActive ? tr('grades.activeTag') : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="px-4 py-3 sm:px-5 space-y-1">
                        <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            <Layers className="w-3 h-3 text-emerald-600" />
                            <span>{tr('grades.filterSemester')}</span>
                        </label>
                        <select
                            value={selectedSemesterId}
                            onChange={(e) => setSelectedSemesterId(e.target.value)}
                            className="w-full h-9 px-2.5 text-xs sm:text-sm rounded-lg border border-input bg-background font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 transition-all"
                        >
                            {filteredSemesters.map((sem) => (
                                <option key={sem.id} value={sem.id}>
                                    {tr('grades.semesterPrefix')} {sem.type}{' '}
                                    {sem.isActive ? tr('grades.activeTag') : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="px-4 py-3 sm:px-5 space-y-1">
                        <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            <Users className="w-3 h-3 text-emerald-600" />
                            <span>{tr('grades.filterClass')}</span>
                        </label>
                        <select
                            value={selectedClassId}
                            onChange={(e) => setSelectedClassId(e.target.value)}
                            className="w-full h-9 px-2.5 text-xs sm:text-sm rounded-lg border border-input bg-background font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 transition-all"
                        >
                            {classes.length === 0 ? (
                                <option value="">{tr('grades.noClasses')}</option>
                            ) : (
                                classes.map((cls) => (
                                    <option key={cls.id} value={cls.id}>
                                        {cls.name} ({tr('grades.homeroomPrefix')}:{' '}
                                        {cls.homeroomTeacherName})
                                    </option>
                                ))
                            )}
                        </select>
                    </div>

                    <div className="px-4 py-3 sm:px-5 space-y-1">
                        <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            <BookOpen className="w-3 h-3 text-emerald-600" />
                            <span>{tr('grades.filterSubject')}</span>
                        </label>
                        <select
                            value={selectedSubjectId}
                            onChange={(e) => setSelectedSubjectId(e.target.value)}
                            className="w-full h-9 px-2.5 text-xs sm:text-sm rounded-lg border border-input bg-background font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 transition-all"
                        >
                            {subjects.length === 0 ? (
                                <option value="">{tr('grades.noSubjects')}</option>
                            ) : (
                                subjects.map((subj) => (
                                    <option key={subj.id} value={subj.id}>
                                        {subj.code ? `[${subj.code}] ` : ''}
                                        {subj.name}
                                    </option>
                                ))
                            )}
                        </select>
                    </div>
                </div>

                {/* Strip Metrik Ringkas (Compact Telemetry Bar — Anti Card-itis) */}
                <div className="border-t border-border/70 bg-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/60">
                    <div className="px-4 py-3 sm:px-5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <span className="text-[11px] font-medium text-muted-foreground block">
                                {activeLang === 'en'
                                    ? 'Total Students'
                                    : 'Peserta Didik'}
                            </span>
                            <div className="flex items-baseline gap-2 mt-0.5">
                                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-foreground">
                                    {summaryMetrics.totalStudents}
                                </span>
                                <span className="text-[11px] text-muted-foreground truncate">
                                    {currentClassContext?.className || '-'}
                                </span>
                            </div>
                        </div>
                        <Users className="w-4 h-4 text-emerald-600/80 shrink-0" />
                    </div>

                    <div className="px-4 py-3 sm:px-5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <span className="text-[11px] font-medium text-muted-foreground block">
                                {activeLang === 'en'
                                    ? 'Subject Average'
                                    : 'Rata-Rata Mapel'}
                            </span>
                            <div className="flex items-baseline gap-2 mt-0.5">
                                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-foreground">
                                    {summaryMetrics.subjectAvg !== null
                                        ? summaryMetrics.subjectAvg.toFixed(1)
                                        : '-'}
                                </span>
                                <span className="text-[11px] text-muted-foreground truncate max-w-32">
                                    {selectedSubjectObj?.code ||
                                        selectedSubjectObj?.name ||
                                        '-'}
                                </span>
                            </div>
                        </div>
                        <TrendingUp className="w-4 h-4 text-sky-600/80 shrink-0" />
                    </div>

                    <div className="px-4 py-3 sm:px-5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-muted-foreground">
                                {activeLang === 'en'
                                    ? 'Grades Entered'
                                    : 'Nilai Terinput'}
                            </span>
                            <span className="text-xs font-bold font-mono tabular-nums text-foreground">
                                {summaryMetrics.gradedCount}/
                                {summaryMetrics.totalStudents}{' '}
                                <span className="text-muted-foreground font-normal">
                                    ({summaryMetrics.gradedPct}%)
                                </span>
                            </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                                className="h-full rounded-full bg-amber-500 transition-all duration-300"
                                style={{ width: `${summaryMetrics.gradedPct}%` }}
                            />
                        </div>
                    </div>

                    <div className="px-4 py-3 sm:px-5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-muted-foreground">
                                {activeLang === 'en'
                                    ? 'Published Reports'
                                    : 'Rapor Terbit'}
                            </span>
                            <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                {summaryMetrics.publishedCount}/
                                {summaryMetrics.totalStudents}{' '}
                                <span className="text-muted-foreground font-normal">
                                    ({summaryMetrics.notedCount}{' '}
                                    {activeLang === 'en' ? 'notes' : 'catatan'})
                                </span>
                            </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                                style={{ width: `${summaryMetrics.publishedPct}%` }}
                            />
                        </div>
                    </div>
                </div>
            </section>

            {/* ==================================================================== */}
            {/* NAVIGASI WORKSPACE: EDITORIAL UNDERLINE TABS                         */}
            {/* ==================================================================== */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
                <nav
                    aria-label="Grades and Report Sections"
                    className="flex items-center gap-1 sm:gap-2 overflow-x-auto -mb-px"
                >
                    <button
                        type="button"
                        onClick={() => setActiveTab('GRADES')}
                        className={cn(
                            'inline-flex items-center gap-2 px-3.5 py-3 border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer',
                            activeTab === 'GRADES'
                                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                                : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                        )}
                    >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>{tr('grades.tabGrades')}</span>
                        <span
                            className={cn(
                                'px-1.5 py-0.5 rounded-md text-[11px] font-mono tabular-nums',
                                activeTab === 'GRADES'
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-muted text-muted-foreground'
                            )}
                        >
                            {gradeRows.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('NOTES')}
                        className={cn(
                            'inline-flex items-center gap-2 px-3.5 py-3 border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer',
                            activeTab === 'NOTES'
                                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                                : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                        )}
                    >
                        <ClipboardCheck className="w-4 h-4" />
                        <span>{tr('grades.tabNotes')}</span>
                        {hasUnsavedNotes && (
                            <span
                                title={tr('grades.unsavedBadge')}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 text-[10px] font-semibold"
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                {activeLang === 'en' ? 'Draft' : 'Belum Simpan'}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('RANKING')}
                        className={cn(
                            'inline-flex items-center gap-2 px-3.5 py-3 border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer',
                            activeTab === 'RANKING'
                                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                                : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                        )}
                    >
                        <Trophy className="w-4 h-4" />
                        <span>{tr('grades.tabRanking')}</span>
                    </button>
                </nav>
            </div>

            {/* ==================================================================== */}
            {/* TAB 1: LEMBAR INPUT NILAI MATA PELAJARAN                            */}
            {/* ==================================================================== */}
            {activeTab === 'GRADES' && (
                <section className="rounded-2xl border border-border/80 bg-card shadow-2xs overflow-hidden">
                    {/* Header Lembar Nilai + Hierarki Tombol Jelas */}
                    <div className="p-4 sm:px-6 sm:py-4 border-b border-border/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div>
                            <h2 className="text-base sm:text-lg font-bold text-foreground">
                                {tr('grades.sheetTitle')}
                            </h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {tr('grades.sheetSubtitle')}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={gradeSearchQuery}
                                    onChange={(e) => setGradeSearchQuery(e.target.value)}
                                    placeholder={tr('grades.searchStudentPlaceholder')}
                                    className="h-9 pl-8 pr-3 text-xs rounded-lg border border-input bg-background w-48 sm:w-56 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                />
                            </div>

                            {/* Tombol Tonal: Generator Deskripsi Otomatis */}
                            <button
                                type="button"
                                onClick={handleAutoFillDescriptions}
                                disabled={gradeRows.length === 0}
                                className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg border border-amber-300/80 bg-amber-50/80 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100/80 disabled:opacity-50 transition-colors"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                <span>{tr('grades.btnAutoDesc')}</span>
                            </button>

                            {/* Primary CTA: Simpan Semua Nilai */}
                            <button
                                type="button"
                                onClick={handleSaveAllGrades}
                                disabled={isSavingGrades || gradeRows.length === 0}
                                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 shadow-2xs transition-colors"
                            >
                                {isSavingGrades ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <Save className="w-3.5 h-3.5" />
                                )}
                                <span>{tr('grades.btnSaveGrades')}</span>
                            </button>
                        </div>
                    </div>

                    {/* Control Bar Bobot Penilaian & Jumlah Kolom TP */}
                    <div className="px-4 py-2.5 sm:px-6 bg-muted/30 border-b border-border/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
                                {tr('grades.weightsLabel')}
                            </span>

                            <div className="inline-flex items-center rounded-lg border border-input bg-background divide-x divide-input overflow-hidden">
                                <label className="inline-flex items-center gap-1.5 px-2.5 py-1">
                                    <span className="text-muted-foreground">
                                        {tr('grades.weightFormative')}
                                    </span>
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={weights.formative}
                                        onChange={(e) =>
                                            setWeights({
                                                ...weights,
                                                formative: Number(e.target.value) || 0,
                                            })
                                        }
                                        className="w-11 text-center font-bold tabular-nums bg-transparent focus:outline-none"
                                    />
                                    <span className="text-[10px] text-muted-foreground">%</span>
                                </label>

                                <label className="inline-flex items-center gap-1.5 px-2.5 py-1">
                                    <span className="text-muted-foreground">
                                        {tr('grades.weightSts')}
                                    </span>
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={weights.sts}
                                        onChange={(e) =>
                                            setWeights({
                                                ...weights,
                                                sts: Number(e.target.value) || 0,
                                            })
                                        }
                                        className="w-11 text-center font-bold tabular-nums bg-transparent focus:outline-none"
                                    />
                                    <span className="text-[10px] text-muted-foreground">%</span>
                                </label>

                                <label className="inline-flex items-center gap-1.5 px-2.5 py-1">
                                    <span className="text-muted-foreground">
                                        {tr('grades.weightSas')}
                                    </span>
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={weights.sas}
                                        onChange={(e) =>
                                            setWeights({
                                                ...weights,
                                                sas: Number(e.target.value) || 0,
                                            })
                                        }
                                        className="w-11 text-center font-bold tabular-nums bg-transparent focus:outline-none"
                                    />
                                    <span className="text-[10px] text-muted-foreground">%</span>
                                </label>
                            </div>

                            <span
                                className={cn(
                                    'inline-flex items-center gap-1 px-2 py-1 rounded-md font-mono font-semibold tabular-nums',
                                    totalWeight === 100
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                )}
                            >
                                {totalWeight !== 100 && (
                                    <AlertCircle className="w-3 h-3" />
                                )}
                                Total {totalWeight}%
                            </span>

                            <button
                                type="button"
                                onClick={handleRecalculateAll}
                                className="h-7 px-2.5 rounded-lg border border-input bg-background hover:bg-muted font-semibold text-foreground transition-colors"
                            >
                                {tr('grades.btnRecalculate')}
                            </button>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="font-semibold text-muted-foreground">
                                {tr('grades.tpColumnsLabel')}
                            </span>
                            <div className="inline-flex items-center rounded-lg border border-input bg-background overflow-hidden">
                                <button
                                    type="button"
                                    onClick={() => setTpCount((c) => Math.max(1, c - 1))}
                                    className="w-7 h-7 flex items-center justify-center hover:bg-muted font-bold transition-colors"
                                >
                                    -
                                </button>
                                <span className="font-mono font-bold px-2.5 h-7 flex items-center border-x border-input tabular-nums">
                                    {tpCount} TP
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setTpCount((c) => Math.min(10, c + 1))}
                                    className="w-7 h-7 flex items-center justify-center hover:bg-muted font-bold transition-colors"
                                >
                                    +
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Isi Tabel Nilai */}
                    {isLoadingSheet ? (
                        <div className="p-14 flex flex-col items-center justify-center gap-3 text-muted-foreground">
                            <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
                            <p className="text-sm font-medium">
                                {tr('grades.loadingSheet')}
                            </p>
                        </div>
                    ) : gradeRows.length === 0 ? (
                        <div className="p-14 text-center space-y-2 text-muted-foreground">
                            <div className="w-12 h-12 rounded-2xl bg-muted/70 flex items-center justify-center mx-auto mb-3">
                                <Users className="w-6 h-6 opacity-60" />
                            </div>
                            <p className="font-semibold text-foreground">
                                {tr('grades.emptyStudentsTitle')}
                            </p>
                            <p className="text-xs max-w-md mx-auto">
                                {tr('grades.emptyStudentsDesc')}
                            </p>
                        </div>
                    ) : filteredGradeRows.length === 0 ? (
                        <div className="p-12 text-center text-sm text-muted-foreground">
                            {tr('grades.noFilteredStudents')}
                        </div>
                    ) : (
                        <div className="overflow-x-auto max-h-[68vh]">
                            <table className="w-full text-xs text-left border-collapse">
                                <thead className="sticky top-0 z-20 bg-muted/95 backdrop-blur-xs text-muted-foreground uppercase border-b border-border">
                                    <tr>
                                        <th className="sticky left-0 z-30 bg-muted/95 px-2.5 py-3 w-10 text-center border-r border-border/50">
                                            {tr('grades.colNo')}
                                        </th>
                                        <th className="sticky left-10 z-30 bg-muted/95 px-3 py-3 min-w-48 border-r border-border/70 shadow-[2px_0_8px_-3px_rgba(15,23,42,0.08)]">
                                            <button
                                                type="button"
                                                onClick={handleToggleNameSort}
                                                title={
                                                    nameSortOrder === 'asc'
                                                        ? 'Urut Abjad A-Z (Klik untuk Z-A)'
                                                        : 'Urut Abjad Z-A (Klik untuk A-Z)'
                                                }
                                                className="inline-flex items-center gap-1.5 uppercase font-semibold hover:text-foreground transition-colors cursor-pointer select-none"
                                            >
                                                <span>{tr('grades.colStudentName')}</span>
                                                {nameSortOrder === 'asc' ? (
                                                    <ArrowUp className="w-3.5 h-3.5 text-emerald-600" />
                                                ) : (
                                                    <ArrowDown className="w-3.5 h-3.5 text-emerald-600" />
                                                )}
                                            </button>
                                        </th>
                                        {Array.from({ length: tpCount }).map((_, idx) => (
                                            <th
                                                key={idx}
                                                className="px-2 py-3 w-16 text-center border-t-2 border-t-sky-500 text-sky-900 dark:text-sky-200"
                                            >
                                                TP {idx + 1}
                                            </th>
                                        ))}
                                        <th className="px-2.5 py-3 w-18 text-center font-bold border-x border-border/40">
                                            {tr('grades.colTpAvg')}
                                        </th>
                                        <th className="px-2 py-3 w-20 text-center border-t-2 border-t-amber-500 text-amber-900 dark:text-amber-200">
                                            STS
                                        </th>
                                        <th className="px-2 py-3 w-20 text-center border-t-2 border-t-emerald-500 text-emerald-900 dark:text-emerald-200">
                                            SAS
                                        </th>
                                        <th className="px-2 py-3 w-20 text-center font-bold border-t-2 border-t-emerald-600 text-emerald-800 dark:text-emerald-300">
                                            {tr('grades.colFinalScore')}
                                        </th>
                                        <th className="px-2 py-3 w-14 text-center">
                                            {tr('grades.colPred')}
                                        </th>
                                        <th className="px-3 py-3 min-w-60">
                                            {tr('grades.colDescSts')}
                                        </th>
                                        <th className="px-3 py-3 min-w-60">
                                            {tr('grades.colDescSas')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredGradeRows.map((row, idx) => (
                                        <GradeSheetTableRow
                                            key={row.student.id}
                                            row={row}
                                            index={idx}
                                            tpCount={tpCount}
                                            placeholderDescSts={placeholderDescSts}
                                            placeholderDescSas={placeholderDescSas}
                                            onTpChange={handleFormativeTpChange}
                                            onExamChange={handleExamScoreChange}
                                            onDescChange={handleDescriptionChange}
                                        />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {/* ==================================================================== */}
            {/* TAB 2: KOKURIKULER P5, CATATAN WALI KELAS, PUBLIKASI & CETAK PDF     */}
            {/* ==================================================================== */}
            {activeTab === 'NOTES' && (
                <div className="space-y-4">
                    <section className="rounded-2xl border border-border/80 bg-card shadow-2xs overflow-hidden">
                        {/* Header Pengaturan Rapor & Aksi Utama */}
                        <div className="p-4 sm:px-6 sm:py-4 border-b border-border/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-base sm:text-lg font-bold text-foreground">
                                        {activeLang === 'en'
                                            ? `Class Report Settings — ${reportHeader.title}`
                                            : `Pengaturan Rapor Kelas — ${reportHeader.title}`}
                                    </h2>
                                    {hasUnsavedNotes && (
                                        <Badge className="bg-amber-500 hover:bg-amber-500 text-white text-[11px]">
                                            {tr('grades.unsavedBadge')}
                                        </Badge>
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    {tr('grades.classSettingsSubtitle')}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {/* Primary CTA: Simpan Semua Catatan */}
                                <button
                                    type="button"
                                    onClick={handleSaveAllNotesBatch}
                                    disabled={isSavingAllNotes || gradeRows.length === 0}
                                    className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 shadow-2xs transition-colors"
                                >
                                    {isSavingAllNotes ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Save className="w-3.5 h-3.5" />
                                    )}
                                    <span>
                                        {tr('grades.btnSaveAllNotes', {
                                            count: gradeRows.length,
                                        })}
                                    </span>
                                </button>

                                {/* Document Export CTA: Kontras Gelap */}
                                <button
                                    type="button"
                                    onClick={handlePrintEntireClassPdf}
                                    disabled={isPrintingBatch || gradeRows.length === 0}
                                    className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 shadow-2xs transition-opacity"
                                >
                                    {isPrintingBatch ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Download className="w-3.5 h-3.5" />
                                    )}
                                    <span>
                                        {activeLang === 'en'
                                            ? `Download Class PDF (${gradeRows.length})`
                                            : `Unduh PDF Satu Kelas (${gradeRows.length})`}
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Konfigurasi Kokurikuler P5 (Khusus Mode SAS) */}
                        {examMode === 'SAS' && (
                            <div className="p-4 sm:px-6 bg-emerald-50/40 dark:bg-emerald-950/20 border-b border-border/70 space-y-3.5">
                                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                                    <Award className="w-4 h-4 text-emerald-600" />
                                    <span>{tr('grades.p5MasterTitle')}</span>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                                    <div>
                                        <label className="block font-semibold mb-1 text-foreground">
                                            {tr('grades.p5ThemeLabel')}
                                        </label>
                                        <select
                                            value={p5Theme}
                                            onChange={(e) => setP5Theme(e.target.value)}
                                            className="w-full h-9 px-3 rounded-lg border border-input bg-background font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                        >
                                            {P5_THEMES.map((theme) => (
                                                <option key={theme.id} value={theme.idLabel}>
                                                    {activeLang === 'en'
                                                        ? theme.enLabel
                                                        : theme.idLabel}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block font-semibold mb-1 text-foreground">
                                            {tr('grades.p5ActivityLabel')}{' '}
                                            <span className="text-muted-foreground font-normal">
                                                {tr('grades.p5Optional')}
                                            </span>
                                        </label>
                                        <input
                                            type="text"
                                            value={p5ActivityTitle}
                                            onChange={(e) => setP5ActivityTitle(e.target.value)}
                                            placeholder={tr('grades.p5ActivityPlaceholder')}
                                            className="w-full h-9 px-3 rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                        />
                                    </div>
                                </div>

                                <div className="text-xs space-y-1.5">
                                    <label className="block font-semibold text-foreground">
                                        {tr('grades.p5DimensionsLabel')}
                                    </label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {P5_DIMENSION_KEYS.map((dim) => {
                                            const active = p5Dimensions.includes(dim.idText);
                                            return (
                                                <button
                                                    key={dim.id}
                                                    type="button"
                                                    onClick={() => toggleP5Dimension(dim.idText)}
                                                    className={cn(
                                                        'px-3 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                                                        active
                                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                                            : 'bg-background text-muted-foreground border-input hover:bg-muted'
                                                    )}
                                                >
                                                    {active ? '✓ ' : '+ '}
                                                    {tr(dim.key)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Control Bar Parameter Dokumen & Otomasi Massal */}
                        <div className="px-4 py-3 sm:px-6 bg-muted/25 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-input bg-background">
                                    <IdCard className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span className="font-semibold text-muted-foreground">
                                        {activeLang === 'en' ? 'ID Label:' : 'Identitas:'}
                                    </span>
                                    <select
                                        value={teacherIdLabelType}
                                        onChange={(e) =>
                                            handleTeacherIdLabelTypeChange(
                                                e.target.value as SignerDropdownOption
                                            )
                                        }
                                        className="text-xs bg-transparent font-semibold text-foreground focus:outline-none"
                                    >
                                        <option value="AUTO">
                                            {activeLang === 'en'
                                                ? 'Automatic (School Profile)'
                                                : 'Otomatis (Profil Sekolah)'}
                                        </option>
                                        <option value="NIP">
                                            {activeLang === 'en'
                                                ? 'Public School (NIP)'
                                                : 'Sekolah Negeri (NIP)'}
                                        </option>
                                        <option value="NUPTK">
                                            {activeLang === 'en'
                                                ? 'Private School (NUPTK)'
                                                : 'Sekolah Swasta (NUPTK)'}
                                        </option>
                                        <option value="NIY">
                                            {activeLang === 'en'
                                                ? 'Foundation ID (NIY)'
                                                : 'Yayasan / Swasta (NIY)'}
                                        </option>
                                        <option value="NBM">Muhammadiyah (NBM)</option>
                                        <option value="NONE">
                                            {activeLang === 'en'
                                                ? 'Hide ID Number'
                                                : 'Sembunyikan Nomor'}
                                        </option>
                                    </select>
                                </div>

                                <div
                                    title={
                                        activeLang === 'en'
                                            ? 'Optional — leave empty to use the official school/class report date'
                                            : 'Opsional — kosongkan untuk memakai tanggal resmi sekolah/kelas'
                                    }
                                    className="inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-input bg-background"
                                >
                                    <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span className="font-semibold text-muted-foreground">
                                        {activeLang === 'en'
                                            ? 'Report Date:'
                                            : 'Tanggal Rapor:'}
                                    </span>
                                    <input
                                        type="date"
                                        value={classReportDate}
                                        onChange={(e) =>
                                            handleClassReportDateChange(e.target.value)
                                        }
                                        className="text-xs bg-transparent font-semibold text-foreground focus:outline-none"
                                    />
                                    {classReportDate ? (
                                        <button
                                            type="button"
                                            onClick={() => handleClassReportDateChange('')}
                                            title={
                                                activeLang === 'en'
                                                    ? 'Reset to official school date'
                                                    : 'Kembalikan ke tanggal resmi sekolah'
                                            }
                                            className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                        >
                                            <RotateCcw className="w-3 h-3" />
                                        </button>
                                    ) : (
                                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                            {officialSchoolReportDateLabel
                                                ? activeLang === 'en'
                                                    ? `Official: ${officialSchoolReportDateLabel}`
                                                    : `Resmi: ${officialSchoolReportDateLabel}`
                                                : activeLang === 'en'
                                                    ? 'Auto (School)'
                                                    : 'Otomatis'}
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleGenerateAllClassNotes(true)}
                                    disabled={gradeRows.length === 0}
                                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-amber-300/80 bg-amber-50/80 text-amber-800 text-xs font-semibold hover:bg-amber-100 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300 disabled:opacity-50 transition-colors"
                                >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                    <span>{tr('grades.btnAutoAllNotes')}</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleSyncDailyAttendance}
                                    disabled={isSyncingAttendance || !selectedClassId}
                                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-input bg-background text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 transition-colors"
                                >
                                    {isSyncingAttendance ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                                    ) : (
                                        <RefreshCw className="w-3.5 h-3.5 text-sky-600" />
                                    )}
                                    <span>{tr('grades.btnSyncAttendance')}</span>
                                </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {examMode === 'SAS' && (
                                    <select
                                        defaultValue=""
                                        onChange={(e) => {
                                            if (!e.target.value) return;
                                            handleBulkPromotionStatus(
                                                e.target.value as PromotionStatus
                                            );
                                            e.target.value = '';
                                        }}
                                        className="h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-semibold focus:outline-none"
                                    >
                                        <option value="" disabled>
                                            {tr('grades.bulkPromotionPlaceholder')}
                                        </option>
                                        <option value="NAIK_KELAS">
                                            {tr('grades.promoAllNaik')}
                                        </option>
                                        <option value="LULUS">
                                            {tr('grades.promoAllLulus')}
                                        </option>
                                        <option value="PROSES">
                                            {tr('grades.promoAllProses')}
                                        </option>
                                    </select>
                                )}

                                <button
                                    type="button"
                                    onClick={() =>
                                        handlePublishAllClassReports(examMode, true)
                                    }
                                    disabled={isPublishingBatch || gradeRows.length === 0}
                                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-emerald-300/80 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300 disabled:opacity-50 transition-colors"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>
                                        {activeLang === 'en'
                                            ? `Publish All (${gradeRows.length})`
                                            : `Publikasikan Semua (${gradeRows.length})`}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* Tabel Catatan Wali Kelas & Cetak PDF */}
                    <section className="rounded-2xl border border-border/80 bg-card shadow-2xs overflow-hidden">
                        <div className="py-3 px-4 sm:px-6 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="text-xs font-medium text-muted-foreground">
                                {tr('grades.showingCount', {
                                    shown: filteredNoteRows.length,
                                    total: gradeRows.length,
                                })}
                            </div>

                            <div className="relative">
                                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={noteSearchQuery}
                                    onChange={(e) => setNoteSearchQuery(e.target.value)}
                                    placeholder={tr('grades.searchStudentPlaceholder')}
                                    className="h-8 pl-8 pr-3 text-xs rounded-lg border border-input bg-background w-full sm:w-60 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                />
                            </div>
                        </div>

                        {filteredNoteRows.length === 0 ? (
                            <div className="p-12 text-center text-sm text-muted-foreground">
                                {tr('grades.noFilteredStudents')}
                            </div>
                        ) : (
                            <div className="overflow-x-auto max-h-[68vh]">
                                <table className="w-full text-xs text-left border-collapse">
                                    <thead className="sticky top-0 z-20 bg-muted/95 backdrop-blur-xs text-muted-foreground uppercase border-b border-border">
                                        <tr>
                                            <th className="sticky left-0 z-30 bg-muted/95 px-2.5 py-3 w-10 text-center border-r border-border/50">
                                                {tr('grades.colNo')}
                                            </th>
                                            <th className="sticky left-10 z-30 bg-muted/95 px-3 py-3 min-w-46 border-r border-border/70 shadow-[2px_0_8px_-3px_rgba(15,23,42,0.08)]">
                                                <button
                                                    type="button"
                                                    onClick={handleToggleNameSort}
                                                    title={
                                                        nameSortOrder === 'asc'
                                                            ? 'Urut Abjad A-Z (Klik untuk Z-A)'
                                                            : 'Urut Abjad Z-A (Klik untuk A-Z)'
                                                    }
                                                    className="inline-flex items-center gap-1.5 uppercase font-semibold hover:text-foreground transition-colors cursor-pointer select-none"
                                                >
                                                    <span>{tr('grades.colStudentName')}</span>
                                                    {nameSortOrder === 'asc' ? (
                                                        <ArrowUp className="w-3.5 h-3.5 text-emerald-600" />
                                                    ) : (
                                                        <ArrowDown className="w-3.5 h-3.5 text-emerald-600" />
                                                    )}
                                                </button>
                                            </th>
                                            <th className="px-2.5 py-3 w-40 text-center">
                                                {tr('grades.colAttendance')}
                                            </th>
                                            {examMode === 'SAS' && (
                                                <th className="px-3 py-3 min-w-52">
                                                    {tr('grades.colP5Achievement')}
                                                </th>
                                            )}
                                            <th className="px-3 py-3 min-w-68">
                                                {activeLang === 'en'
                                                    ? 'Homeroom Teacher Notes'
                                                    : 'Catatan Wali Kelas'}
                                            </th>
                                            <th className="px-3 py-3 min-w-44">
                                                {tr('grades.colEkskulStatus')}
                                            </th>
                                            <th className="px-3 py-3 w-28 text-center">
                                                {tr('grades.colPublish')}
                                            </th>
                                            <th className="px-3 py-3 w-24 text-right">
                                                {tr('grades.colAction')}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredNoteRows.map((row, idx) => {
                                            const note =
                                                notesMap.get(row.student.id) ??
                                                createDefaultNoteRecord({
                                                    schoolId: resolvedSchoolId,
                                                    academicYearId: selectedYearId,
                                                    semesterId: selectedSemesterId,
                                                    classId: selectedClassId,
                                                    studentId: row.student.id,
                                                });

                                            return (
                                                <StudentNoteTableRow
                                                    key={row.student.id}
                                                    row={row}
                                                    index={idx}
                                                    note={note}
                                                    examMode={examMode}
                                                    p5Code={p5LevelByStudent[row.student.id] ?? 'BSH'}
                                                    isPrintingThis={
                                                        printingStudentId === row.student.id
                                                    }
                                                    p5LevelOptions={p5LevelOptions}
                                                    labels={{
                                                        ...staticNoteRowLabels,
                                                        ekskulBtnText: tr(
                                                            'grades.ekskulAndNarrativeBtn',
                                                            {
                                                                count: note.extracurriculars.length,
                                                            }
                                                        ),
                                                    }}
                                                    onUpdateNote={updateStudentNoteState}
                                                    onP5LevelChange={handleStudentP5LevelChange}
                                                    onGenerateSingle={
                                                        handleGenerateSingleStudentNotes
                                                    }
                                                    onOpenDetail={setDetailStudentRow}
                                                    onPrintSingle={handlePrintSingleStudentPdf}
                                                />
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {/* ==================================================================== */}
            {/* MODAL DETAIL SISWA: EKSTRAKURIKULER & SUNTING NARASI LENGKAP P5      */}
            {/* ==================================================================== */}
            {detailStudentRow && (
                <div
                    className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setDetailStudentRow(null)}
                >
                    <div
                        className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {(() => {
                            const note =
                                notesMap.get(detailStudentRow.student.id) ??
                                createDefaultNoteRecord({
                                    schoolId: resolvedSchoolId,
                                    academicYearId: selectedYearId,
                                    semesterId: selectedSemesterId,
                                    classId: selectedClassId,
                                    studentId: detailStudentRow.student.id,
                                });
                            return (
                                <>
                                    <div className="px-6 py-4 border-b border-border flex items-center justify-between sticky top-0 bg-card/95 backdrop-blur-xs z-10">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 font-bold text-sm flex items-center justify-center shrink-0">
                                                {getStudentInitials(
                                                    detailStudentRow.student.fullName
                                                )}
                                            </div>
                                            <div>
                                                <h3 className="text-base sm:text-lg font-bold text-foreground">
                                                    {detailStudentRow.student.fullName}
                                                </h3>
                                                <p className="text-xs text-muted-foreground font-mono">
                                                    NIS: {detailStudentRow.student.nis || '-'} | NISN:{' '}
                                                    {detailStudentRow.student.nisn}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setDetailStudentRow(null)}
                                            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <div className="p-6 space-y-5 text-xs">
                                        <div className="space-y-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <label className="font-bold text-sm text-foreground">
                                                    {tr('grades.modalP5Label')}
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleStudentP5LevelChange(
                                                            detailStudentRow,
                                                            p5LevelByStudent[
                                                            detailStudentRow.student.id
                                                            ] ?? 'BSH'
                                                        )
                                                    }
                                                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-100 transition-colors"
                                                >
                                                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span>{tr('grades.btnRebuildP5')}</span>
                                                </button>
                                            </div>
                                            <textarea
                                                rows={4}
                                                value={note.cocurricularNote ?? ''}
                                                onChange={(e) =>
                                                    updateStudentNoteState(
                                                        detailStudentRow.student.id,
                                                        (prev) => ({
                                                            ...prev,
                                                            cocurricularNote: e.target.value,
                                                        })
                                                    )
                                                }
                                                placeholder={tr('grades.modalP5Placeholder')}
                                                className="w-full p-3 rounded-xl border border-input bg-background text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                            />
                                        </div>

                                        <div className="space-y-3 pt-4 border-t border-border">
                                            <div className="flex items-center justify-between">
                                                <span className="font-bold text-sm flex items-center gap-2 text-foreground">
                                                    <BookOpen className="w-4 h-4 text-emerald-600" />
                                                    {tr('grades.modalEkskulTitle')}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        updateStudentNoteState(
                                                            detailStudentRow.student.id,
                                                            (prev) => ({
                                                                ...prev,
                                                                extracurriculars: [
                                                                    ...prev.extracurriculars,
                                                                    {
                                                                        name: '',
                                                                        predicate: 'Baik',
                                                                        description: '',
                                                                    },
                                                                ],
                                                            })
                                                        )
                                                    }
                                                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors"
                                                >
                                                    <Plus className="w-3.5 h-3.5" />
                                                    <span>{tr('grades.btnAddEkskul')}</span>
                                                </button>
                                            </div>

                                            {note.extracurriculars.length === 0 ? (
                                                <div className="p-4 rounded-xl border border-dashed border-border text-center text-muted-foreground">
                                                    {tr('grades.modalEkskulEmpty')}
                                                </div>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    {note.extracurriculars.map(
                                                        (
                                                            ex: ExtracurricularItem,
                                                            exIdx: number
                                                        ) => (
                                                            <div
                                                                key={exIdx}
                                                                className="p-3 rounded-xl border border-border/80 bg-muted/20 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                                                            >
                                                                <input
                                                                    type="text"
                                                                    value={ex.name}
                                                                    onChange={(e) =>
                                                                        updateStudentNoteState(
                                                                            detailStudentRow.student.id,
                                                                            (prev) => {
                                                                                const list = [
                                                                                    ...prev.extracurriculars,
                                                                                ];
                                                                                list[exIdx] = {
                                                                                    ...list[exIdx],
                                                                                    name: e.target.value,
                                                                                };
                                                                                return {
                                                                                    ...prev,
                                                                                    extracurriculars: list,
                                                                                };
                                                                            }
                                                                        )
                                                                    }
                                                                    placeholder={tr(
                                                                        'grades.ekskulNamePlaceholder'
                                                                    )}
                                                                    className="sm:col-span-4 h-8 px-2.5 rounded-lg border border-input bg-background font-medium"
                                                                />
                                                                <select
                                                                    value={ex.predicate}
                                                                    onChange={(e) =>
                                                                        updateStudentNoteState(
                                                                            detailStudentRow.student.id,
                                                                            (prev) => {
                                                                                const list = [
                                                                                    ...prev.extracurriculars,
                                                                                ];
                                                                                list[exIdx] = {
                                                                                    ...list[exIdx],
                                                                                    predicate: e.target.value,
                                                                                };
                                                                                return {
                                                                                    ...prev,
                                                                                    extracurriculars: list,
                                                                                };
                                                                            }
                                                                        )
                                                                    }
                                                                    className="sm:col-span-3 h-8 px-2.5 rounded-lg border border-input bg-background font-medium"
                                                                >
                                                                    <option value="Sangat Baik">
                                                                        {tr('grades.predSangatBaik')}
                                                                    </option>
                                                                    <option value="Baik">
                                                                        {tr('grades.predBaik')}
                                                                    </option>
                                                                    <option value="Cukup">
                                                                        {tr('grades.predCukup')}
                                                                    </option>
                                                                </select>
                                                                <input
                                                                    type="text"
                                                                    value={ex.description}
                                                                    onChange={(e) =>
                                                                        updateStudentNoteState(
                                                                            detailStudentRow.student.id,
                                                                            (prev) => {
                                                                                const list = [
                                                                                    ...prev.extracurriculars,
                                                                                ];
                                                                                list[exIdx] = {
                                                                                    ...list[exIdx],
                                                                                    description: e.target.value,
                                                                                };
                                                                                return {
                                                                                    ...prev,
                                                                                    extracurriculars: list,
                                                                                };
                                                                            }
                                                                        )
                                                                    }
                                                                    placeholder={tr(
                                                                        'grades.ekskulDescPlaceholder'
                                                                    )}
                                                                    className="sm:col-span-4 h-8 px-2.5 rounded-lg border border-input bg-background"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        updateStudentNoteState(
                                                                            detailStudentRow.student.id,
                                                                            (prev) => ({
                                                                                ...prev,
                                                                                extracurriculars:
                                                                                    prev.extracurriculars.filter(
                                                                                        (_, i) => i !== exIdx
                                                                                    ),
                                                                            })
                                                                        )
                                                                    }
                                                                    className="sm:col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg justify-self-end sm:justify-self-center transition-colors"
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        )
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="px-6 py-3.5 border-t border-border bg-muted/30 flex items-center justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setDetailStudentRow(null)}
                                            className="h-9 px-5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                                        >
                                            {tr('grades.btnDone')}
                                        </button>
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                </div>
            )}

            {/* ==================================================================== */}
            {/* TAB 3: PERINGKAT KELAS (TOP 3 PODIUM + TABEL LENGKAP)                */}
            {/* ==================================================================== */}
            {activeTab === 'RANKING' && (
                <div className="space-y-4">
                    {/* Podium Top 3 Siswa */}
                    {!isLoadingRankings && topThreeRankings.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                            {topThreeRankings.map((topStudent) => {
                                const isFirst = topStudent.rank === 1;
                                const isSecond = topStudent.rank === 2;
                                return (
                                    <div
                                        key={topStudent.studentId}
                                        className={cn(
                                            'rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-4 shadow-2xs transition-all',
                                            isFirst
                                                ? 'bg-amber-50/70 border-amber-300/90 dark:bg-amber-950/25 dark:border-amber-800/80'
                                                : isSecond
                                                    ? 'bg-slate-50/90 border-slate-300/80 dark:bg-slate-900/50 dark:border-slate-700'
                                                    : 'bg-orange-50/50 border-orange-200/80 dark:bg-orange-950/20 dark:border-orange-900/70'
                                        )}
                                    >
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={cn(
                                                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold font-mono',
                                                        isFirst
                                                            ? 'bg-amber-500 text-white'
                                                            : isSecond
                                                                ? 'bg-slate-700 text-white'
                                                                : 'bg-orange-600 text-white'
                                                    )}
                                                >
                                                    <Medal className="w-3 h-3" />
                                                    #{topStudent.rank}
                                                </span>
                                                <span className="text-[11px] font-mono text-muted-foreground">
                                                    NISN {topStudent.nisn}
                                                </span>
                                            </div>
                                            <h4 className="font-bold text-sm sm:text-base text-foreground truncate">
                                                {topStudent.fullName}
                                            </h4>
                                            <p className="text-xs text-muted-foreground">
                                                {topStudent.gradedSubjects}{' '}
                                                {tr('grades.subjectsUnit')} • Total:{' '}
                                                <strong className="font-mono tabular-nums text-foreground">
                                                    {topStudent.totalScore.toFixed(1)}
                                                </strong>
                                            </p>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                                                {tr('grades.colAverage')}
                                            </div>
                                            <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                                {topStudent.averageScore.toFixed(2)}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <section className="rounded-2xl border border-border/80 bg-card shadow-2xs overflow-hidden">
                        <div className="p-4 sm:px-6 sm:py-4 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base sm:text-lg font-bold text-foreground">
                                    {activeLang === 'en'
                                        ? `Class Ranking (${examMode === 'SAS' ? 'End of Semester' : 'Mid-Semester'})`
                                        : `Peringkat Kelas (${examMode === 'SAS' ? 'Akhir Semester' : 'Tengah Semester'})`}
                                </h2>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    {tr('grades.rankingSubtitle')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={loadRankings}
                                disabled={isLoadingRankings}
                                className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-input bg-background text-xs font-semibold text-foreground hover:bg-muted transition-colors self-start sm:self-auto"
                            >
                                <RefreshCw
                                    className={cn(
                                        'w-3.5 h-3.5 text-emerald-600',
                                        isLoadingRankings && 'animate-spin'
                                    )}
                                />
                                <span>{tr('grades.btnReload')}</span>
                            </button>
                        </div>

                        {isLoadingRankings ? (
                            <div className="p-14 flex flex-col items-center justify-center gap-3 text-muted-foreground">
                                <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
                                <p className="text-sm font-medium">
                                    {tr('grades.loadingRanking')}
                                </p>
                            </div>
                        ) : displayedRankings.length === 0 ? (
                            <div className="p-14 text-center text-sm text-muted-foreground">
                                {tr('grades.emptyRanking')}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left border-collapse">
                                    <thead className="bg-muted/70 text-xs uppercase text-muted-foreground border-b border-border">
                                        <tr>
                                            <th className="px-6 py-3 w-24 text-center">
                                                {tr('grades.colRank')}
                                            </th>
                                            <th className="px-6 py-3">
                                                <button
                                                    type="button"
                                                    onClick={handleToggleRankingNameSort}
                                                    title={
                                                        rankingNameSort === null
                                                            ? 'Klik untuk urut abjad A-Z'
                                                            : rankingNameSort === 'asc'
                                                                ? 'Urut A-Z (Klik untuk Z-A)'
                                                                : 'Urut Z-A (Klik untuk kembali ke Peringkat)'
                                                    }
                                                    className="inline-flex items-center gap-1.5 uppercase font-semibold hover:text-foreground transition-colors cursor-pointer select-none"
                                                >
                                                    <span>{tr('grades.colStudentName')}</span>
                                                    {rankingNameSort === 'asc' ? (
                                                        <ArrowUp className="w-3.5 h-3.5 text-emerald-600" />
                                                    ) : rankingNameSort === 'desc' ? (
                                                        <ArrowDown className="w-3.5 h-3.5 text-emerald-600" />
                                                    ) : (
                                                        <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
                                                    )}
                                                </button>
                                            </th>
                                            <th className="px-6 py-3 text-center">
                                                {tr('grades.colGradedSubjects')}
                                            </th>
                                            <th className="px-6 py-3 text-right">
                                                {tr('grades.colTotalScore')}
                                            </th>
                                            <th className="px-6 py-3 text-right min-w-44">
                                                {tr('grades.colAverage')}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {displayedRankings.map((r) => {
                                            const clampedPct = Math.max(
                                                0,
                                                Math.min(100, r.averageScore)
                                            );
                                            return (
                                                <tr
                                                    key={r.studentId}
                                                    className="border-b border-border/60 last:border-0 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/15 transition-colors"
                                                >
                                                    <td className="px-6 py-3 text-center">
                                                        {r.rank !== null ? (
                                                            <span
                                                                className={cn(
                                                                    'inline-flex items-center justify-center w-8 h-8 rounded-lg font-bold text-xs font-mono tabular-nums',
                                                                    r.rank === 1
                                                                        ? 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700'
                                                                        : r.rank === 2
                                                                            ? 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                                                                            : r.rank === 3
                                                                                ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300'
                                                                                : 'bg-muted text-foreground'
                                                                )}
                                                            >
                                                                #{r.rank}
                                                            </span>
                                                        ) : (
                                                            '-'
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-3">
                                                        <div className="font-semibold text-foreground">
                                                            {r.fullName}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground font-mono tabular-nums">
                                                            NISN {r.nisn}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-3 text-center font-mono tabular-nums">
                                                        {r.gradedSubjects}{' '}
                                                        {tr('grades.subjectsUnit')}
                                                    </td>
                                                    <td className="px-6 py-3 text-right font-mono tabular-nums text-muted-foreground">
                                                        {r.totalScore.toFixed(2)}
                                                    </td>
                                                    <td className="px-6 py-3 text-right">
                                                        <div className="inline-flex flex-col items-end gap-1">
                                                            <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                                                                {r.averageScore.toFixed(2)}
                                                            </span>
                                                            <div className="w-24 h-1.5 rounded-full bg-muted overflow-hidden">
                                                                <div
                                                                    className="h-full rounded-full bg-emerald-600 transition-all"
                                                                    style={{
                                                                        width: `${clampedPct}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}