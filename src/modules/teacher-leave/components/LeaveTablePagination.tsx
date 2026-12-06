// src/modules/teacher-leave/components/LeaveTablePagination.tsx
import { useState, useEffect, useMemo } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    CornerDownLeft,
} from 'lucide-react';

import { useTranslation } from '@/hooks/useTranslation';
import { Button } from '@/components/ui/button';

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

interface LeaveTablePaginationProps {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    startIndex: number;
    endIndex: number;
    itemLabelId?: string;
    itemLabelEn?: string;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (size: number) => void;
    pageSizeOptions?: readonly number[];
}

export function LeaveTablePagination({
    currentPage,
    totalPages,
    totalItems,
    pageSize,
    startIndex,
    endIndex,
    itemLabelId = 'data',
    itemLabelEn = 'items',
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
}: LeaveTablePaginationProps) {
    const { locale } = useTranslation();
    const isId = locale === 'id';

    const safeTotalPages = Math.max(1, totalPages);
    const safeCurrentPage = Math.min(Math.max(1, currentPage), safeTotalPages);

    const [pageInput, setPageInput] = useState<string>(String(safeCurrentPage));

    useEffect(() => {
        setPageInput(String(safeCurrentPage));
    }, [safeCurrentPage]);

    const visiblePageNumbers = useMemo(() => {
        const pages: (number | 'ellipsis')[] = [];
        if (safeTotalPages <= 7) {
            for (let i = 1; i <= safeTotalPages; i += 1) pages.push(i);
            return pages;
        }

        pages.push(1);
        if (safeCurrentPage > 3) pages.push('ellipsis');

        const start = Math.max(2, safeCurrentPage - 1);
        const end = Math.min(safeTotalPages - 1, safeCurrentPage + 1);
        for (let i = start; i <= end; i += 1) {
            pages.push(i);
        }

        if (safeCurrentPage < safeTotalPages - 2) pages.push('ellipsis');
        pages.push(safeTotalPages);
        return pages;
    }, [safeTotalPages, safeCurrentPage]);

    const commitManualPage = (): void => {
        const trimmed = pageInput.trim();
        if (!trimmed) {
            setPageInput(String(safeCurrentPage));
            return;
        }

        const parsed = Number.parseInt(trimmed, 10);
        if (Number.isNaN(parsed)) {
            setPageInput(String(safeCurrentPage));
            return;
        }

        const clamped = Math.min(Math.max(1, parsed), safeTotalPages);
        setPageInput(String(clamped));
        if (clamped !== safeCurrentPage) {
            onPageChange(clamped);
        }
    };

    const handleManualSubmit = (e: React.FormEvent): void => {
        e.preventDefault();
        commitManualPage();
    };

    if (totalItems === 0) return null;

    return (
        <div className="flex flex-col justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3 text-xs lg:flex-row lg:items-center">
            {/* Informasi Rentang Data & Selector Baris */}
            <div className="flex flex-wrap items-center gap-3">
                <p className="tabular-nums text-muted-foreground">
                    {isId ? (
                        <>
                            Menampilkan{' '}
                            <span className="font-semibold text-foreground">
                                {startIndex + 1}–{endIndex}
                            </span>{' '}
                            dari{' '}
                            <span className="font-semibold text-foreground">
                                {totalItems}
                            </span>{' '}
                            {itemLabelId}
                        </>
                    ) : (
                        <>
                            Showing{' '}
                            <span className="font-semibold text-foreground">
                                {startIndex + 1}–{endIndex}
                            </span>{' '}
                            of{' '}
                            <span className="font-semibold text-foreground">
                                {totalItems}
                            </span>{' '}
                            {itemLabelEn}
                        </>
                    )}
                </p>

                {onPageSizeChange && (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                        <span>•</span>
                        <label htmlFor="table-page-size-select">
                            {isId ? 'Per halaman:' : 'Per page:'}
                        </label>
                        <select
                            id="table-page-size-select"
                            value={pageSize}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                            className="h-7 rounded-lg border border-border bg-background px-2 text-xs font-semibold tabular-nums text-foreground focus:border-emerald-500 focus:outline-none"
                        >
                            {pageSizeOptions.map((size) => (
                                <option key={size} value={size}>
                                    {size}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* Navigasi Halaman & Input Lompat Halaman Manual */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        disabled={safeCurrentPage <= 1}
                        aria-label={isId ? 'Halaman pertama' : 'First page'}
                        onClick={() => onPageChange(1)}
                    >
                        <ChevronsLeft size={14} />
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        disabled={safeCurrentPage <= 1}
                        aria-label={isId ? 'Halaman sebelumnya' : 'Previous page'}
                        onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
                    >
                        <ChevronLeft size={14} />
                    </Button>

                    {visiblePageNumbers.map((pageItem, index) =>
                        pageItem === 'ellipsis' ? (
                            <span
                                key={`ellipsis-${index}`}
                                className="px-1.5 text-muted-foreground"
                            >
                                ...
                            </span>
                        ) : (
                            <button
                                key={pageItem}
                                type="button"
                                onClick={() => onPageChange(pageItem)}
                                aria-current={
                                    pageItem === safeCurrentPage ? 'page' : undefined
                                }
                                className={`h-8 min-w-8 rounded-lg px-2.5 text-xs font-semibold tabular-nums transition-colors ${pageItem === safeCurrentPage
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'border border-border bg-background text-foreground hover:bg-muted'
                                    }`}
                            >
                                {pageItem}
                            </button>
                        )
                    )}

                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        disabled={safeCurrentPage >= safeTotalPages}
                        aria-label={isId ? 'Halaman berikutnya' : 'Next page'}
                        onClick={() =>
                            onPageChange(Math.min(safeTotalPages, safeCurrentPage + 1))
                        }
                    >
                        <ChevronRight size={14} />
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        disabled={safeCurrentPage >= safeTotalPages}
                        aria-label={isId ? 'Halaman terakhir' : 'Last page'}
                        onClick={() => onPageChange(safeTotalPages)}
                    >
                        <ChevronsRight size={14} />
                    </Button>
                </div>

                {/* Form Input Nomor Halaman Manual */}
                <form
                    onSubmit={handleManualSubmit}
                    className="flex items-center gap-1.5 border-l border-border pl-2"
                >
                    <label
                        htmlFor="manual-page-number-input"
                        className="whitespace-nowrap text-muted-foreground"
                    >
                        {isId ? 'Ke hal.' : 'Go to'}
                    </label>
                    <input
                        id="manual-page-number-input"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={safeTotalPages}
                        value={pageInput}
                        onChange={(e) => setPageInput(e.target.value)}
                        onBlur={commitManualPage}
                        aria-label={
                            isId ? 'Masukkan nomor halaman' : 'Enter page number'
                        }
                        className="h-8 w-14 rounded-lg border border-border bg-background px-2 text-center text-xs font-semibold tabular-nums text-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <span className="whitespace-nowrap tabular-nums text-muted-foreground">
                        / {safeTotalPages}
                    </span>
                    <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2.5 text-xs"
                        title={
                            isId
                                ? 'Lompat ke halaman yang diketik'
                                : 'Jump to entered page'
                        }
                    >
                        <CornerDownLeft size={12} className="mr-1" />
                        {isId ? 'Buka' : 'Go'}
                    </Button>
                </form>
            </div>
        </div>
    );
}