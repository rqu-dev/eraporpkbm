"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function buildPageNumbers(current: number, total: number): (number | "dots")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const items: (number | "dots")[] = [1];
  if (current > 3) items.push("dots");
  const from = Math.max(2, current - 1);
  const to = Math.min(total - 1, current + 1);
  for (let i = from; i <= to; i++) items.push(i);
  if (current < total - 2) items.push("dots");
  items.push(total);
  return items;
}

export function useTablePagination<T>(items: T[], defaultPageSize = 10) {
  const [pageSize, setPageSizeState] = useState(defaultPageSize);
  const [page, setPage] = useState(1);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, total);
  const paged = items.slice(startIdx, endIdx);

  function setPageSize(nextSize: number) {
    setPageSizeState(nextSize);
    setPage(1);
  }

  return {
    paged,
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    total,
    totalPages,
    startIdx,
    endIdx
  };
}

export function TablePaginationBar({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  label = "data"
}: {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: number[];
  label?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, total);
  const pageItems = buildPageNumbers(safePage, totalPages);

  return (
    <div className="ta-pagination-bar">
      <div className="ta-pagination-left">
        {onPageSizeChange && (
          <div className="ta-entries">
            <span>Tampilkan</span>
            <select
              aria-label="Jumlah baris per halaman"
              value={pageSize}
              onChange={e => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map(size => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
        )}
        <div className="ta-pagination-info">
          {total > 0 ? (
            <>
              Menampilkan <strong>{startIdx}</strong> sampai <strong>{endIdx}</strong> dari <strong>{total}</strong> {label}
            </>
          ) : (
            `Menampilkan 0 ${label}`
          )}
        </div>
      </div>

      <div className="ta-pagination-controls" role="navigation" aria-label="Navigasi halaman tabel">
        <button
          type="button"
          className="ta-page-btn nav"
          aria-label="Halaman sebelumnya"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
        >
          <ChevronLeft size={16} />
        </button>
        {pageItems.map((item, i) =>
          item === "dots" ? (
            <span key={`dots-${i}`} className="ta-page-dots">…</span>
          ) : (
            <button
              key={item}
              type="button"
              className={`ta-page-btn ${safePage === item ? "active" : ""}`}
              aria-current={safePage === item ? "page" : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          )
        )}
        <button
          type="button"
          className="ta-page-btn nav"
          aria-label="Halaman berikutnya"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
