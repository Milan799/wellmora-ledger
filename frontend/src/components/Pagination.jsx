import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pagination({
  currentPage = 1,
  totalItems = 0,
  itemsPerPage = 10,
  onPageChange,
  onItemsPerPageChange
}) {
  if (totalItems <= 10 && itemsPerPage === 10) {
    return null;
  }

  const effectiveItemsPerPage = itemsPerPage === 'all' ? totalItems : Number(itemsPerPage);
  const totalPages = Math.max(1, Math.ceil(totalItems / (effectiveItemsPerPage || 1)));

  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * effectiveItemsPerPage + 1;
  const endItem = Math.min(currentPage * effectiveItemsPerPage, totalItems);

  const getPageNumbers = () => {
    const pages = [];
    const maxPagesToShow = 3;
    let startPage = Math.max(1, currentPage - Math.floor(maxPagesToShow / 2));
    let endPage = Math.min(totalPages, startPage + maxPagesToShow - 1);

    if (endPage - startPage + 1 < maxPagesToShow) {
      startPage = Math.max(1, endPage - maxPagesToShow + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }
    return pages;
  };

  return (
    <div
      className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs font-semibold transition-colors"
      style={{
        backgroundColor: 'var(--wm-surface)',
        borderColor: 'var(--wm-border)',
        color: 'var(--wm-muted)'
      }}
    >
      <div className="flex items-center gap-3">
        <span>
          Showing <span className="font-bold" style={{ color: 'var(--wm-text)' }}>{startItem}</span> to{' '}
          <span className="font-bold" style={{ color: 'var(--wm-text)' }}>{endItem}</span> of{' '}
          <span className="font-bold" style={{ color: 'var(--wm-text)' }}>{totalItems}</span> entries
        </span>

        <div className="flex items-center gap-1.5 ml-2">
          <span className="text-[11px] font-bold" style={{ color: 'var(--wm-muted)' }}>Per page:</span>
          <select
            value={itemsPerPage}
            onChange={(e) => {
              const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
              if (onItemsPerPageChange) onItemsPerPageChange(val);
            }}
            className="px-2 py-1 border rounded-lg text-xs font-bold focus:outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--wm-soft)',
              borderColor: 'var(--wm-border)',
              color: 'var(--wm-text)'
            }}
          >
            <option value={10} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">10</option>
            <option value={25} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">25</option>
            <option value={50} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">50</option>
            <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All</option>
          </select>
        </div>
      </div>

      {itemsPerPage !== 'all' && totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
            className="p-1.5 rounded-lg border hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all flex items-center gap-1"
            style={{ borderColor: 'var(--wm-border)', color: 'var(--wm-text)' }}
          >
            <ChevronLeft size={15} />
            <span className="hidden sm:inline text-[11px]">Prev</span>
          </button>

          <div className="flex items-center gap-1 px-1">
            {getPageNumbers().map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => onPageChange(pg)}
                className={`w-7 h-7 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                  currentPage === pg
                    ? 'wm-gradient-btn text-white shadow-sm'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {pg}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="p-1.5 rounded-lg border hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all flex items-center gap-1"
            style={{ borderColor: 'var(--wm-border)', color: 'var(--wm-text)' }}
          >
            <span className="hidden sm:inline text-[11px]">Next</span>
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
