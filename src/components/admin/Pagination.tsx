"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

type PaginationProps = {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  itemsOnPage: number;
  itemLabel: string;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
  className?: string;
};

export default function Pagination({
  currentPage,
  pageSize,
  totalItems,
  itemsOnPage,
  itemLabel,
  onPageChange,
  isLoading = false,
  className = "",
}: PaginationProps) {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(Math.max(0, totalItems) / safePageSize));
  const page = Math.min(Math.max(1, currentPage), totalPages);
  const startPage = Math.max(1, Math.min(page - 1, totalPages - 2));
  const pageNumbers = Array.from(
    { length: Math.min(3, totalPages) },
    (_, index) => startPage + index,
  );
  const buttonClass =
    "flex h-9 w-9 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:w-10";

  return (
    <div
      className={`flex w-full flex-col items-start justify-between gap-3 sm:flex-row sm:items-center ${className}`}
    >
      <p className="text-[10px] text-admin-text-muted">
        Menampilkan{" "}
        <b className="text-admin-text">{isLoading ? "..." : itemsOnPage}</b> dari{" "}
        <b className="text-admin-text">{totalItems}</b> {itemLabel}
      </p>

      <nav
        aria-label="Pagination"
        className="flex flex-wrap items-center gap-1"
      >
        <button
          type="button"
          disabled={isLoading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
          className={`${buttonClass} bg-admin-neutral-muted text-admin-text-muted hover:bg-admin-primary-soft`}
        >
          <ChevronLeft size={16} />
        </button>

        {pageNumbers.map((number) => (
          <button
            key={number}
            type="button"
            disabled={isLoading || page === number}
            onClick={() => onPageChange(number)}
            aria-current={page === number ? "page" : undefined}
            className={`${buttonClass} text-xs font-bold ${
              page === number
                ? "bg-admin-primary text-white"
                : "bg-admin-primary-soft text-admin-primary hover:bg-admin-tertiary-soft"
            }`}
          >
            {number}
          </button>
        ))}

        <button
          type="button"
          disabled={isLoading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman selanjutnya"
          className={`${buttonClass} bg-admin-neutral-muted text-admin-text-muted hover:bg-admin-primary-soft`}
        >
          <ChevronRight size={16} />
        </button>
      </nav>
    </div>
  );
}
