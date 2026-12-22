"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (p: number) => void;
}

export function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  onPageChange,
}: PaginationProps) {
  if (total === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-[#EFE6DC] px-4 py-3 text-xs text-[#6E5A49] sm:flex-row">
      <span>
        Menampilkan <strong className="text-[#1B1714]">{start}</strong>–
        <strong className="text-[#1B1714]">{end}</strong> dari{" "}
        <strong className="text-[#1B1714]">{total}</strong> data
      </span>
      <div className="flex items-center gap-1.5">
        <button
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DECBB7] bg-white px-2.5 py-1.5 font-medium text-[#3C2414] transition hover:bg-[#FAF6F2] disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          Sebelumnya
        </button>
        <span className="px-2 font-semibold text-[#1B1714]">
          Hal. {page} / {totalPages}
        </span>
        <button
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DECBB7] bg-white px-2.5 py-1.5 font-medium text-[#3C2414] transition hover:bg-[#FAF6F2] disabled:opacity-40"
        >
          Berikutnya
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
