import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../utils/cn";

export type CatalogPaginationProps = {
  currentPage: number;
  totalPages: number;
  itemsPerPage: number;
  totalItems: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  className?: string;
};

function pageNumbers(currentPage: number, totalPages: number, maxVisible = 5): number[] {
  if (totalPages <= maxVisible) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (currentPage <= 3) {
    return Array.from({ length: maxVisible }, (_, index) => index + 1);
  }
  if (currentPage >= totalPages - 2) {
    return Array.from({ length: maxVisible }, (_, index) => totalPages - maxVisible + index + 1);
  }
  return Array.from({ length: maxVisible }, (_, index) => currentPage - 2 + index);
}

export function CatalogPagination({
  currentPage,
  totalPages,
  itemsPerPage,
  totalItems,
  pageSizeOptions = [10, 20, 30],
  onPageChange,
  onPageSizeChange,
  className,
}: CatalogPaginationProps) {
  if (totalItems <= pageSizeOptions[0]) {
    return null;
  }

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-between gap-4 border-t border-gray-200 pt-8 sm:flex-row",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-600">Show:</span>
        <select
          value={itemsPerPage}
          aria-label="Items per page"
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className="h-9 w-20 rounded-md border border-gray-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          {pageSizeOptions.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
        <span className="text-sm text-gray-600">per page</span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex h-9 items-center gap-1 rounded-md border border-gray-300 bg-white px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </button>
        <div className="flex gap-1">
          {pageNumbers(currentPage, totalPages).map((pageNumber) => (
            <button
              key={pageNumber}
              type="button"
              onClick={() => onPageChange(pageNumber)}
              className={cn(
                "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm",
                currentPage === pageNumber
                  ? "border-teal-600 bg-teal-600 text-white hover:bg-teal-700"
                  : "border-gray-300 bg-white hover:bg-gray-50",
              )}
            >
              {pageNumber}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex h-9 items-center gap-1 rounded-md border border-gray-300 bg-white px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="text-sm text-gray-600">
        Showing {startIndex + 1}-{endIndex} of {totalItems}
      </div>
    </div>
  );
}
