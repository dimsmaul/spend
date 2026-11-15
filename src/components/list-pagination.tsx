import React from "react";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { useI18n } from "@/i18n/useI18n";

interface ListPaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}

/** 1 … 4 5 6 … 20: first, last, and a window around the current page. */
function pageWindow(page: number, pageCount: number): Array<number | "gap"> {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

/** Shared pager for every list. Renders nothing when everything fits on one page. */
export const ListPagination: React.FC<ListPaginationProps> = ({ page, pageCount, onPageChange }) => {
  const { t } = useI18n();
  if (pageCount <= 1) return null;

  const go = (target: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    if (target >= 1 && target <= pageCount && target !== page) onPageChange(target);
  };
  const disabled = "pointer-events-none opacity-50";

  return (
    <Pagination className="pt-2">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            href="#"
            text={t("common.previous")}
            onClick={go(page - 1)}
            aria-disabled={page === 1}
            className={page === 1 ? disabled : undefined}
          />
        </PaginationItem>
        {pageWindow(page, pageCount).map((p, i) => (
          <PaginationItem key={`${p}-${i}`}>
            {p === "gap" ? (
              <PaginationEllipsis />
            ) : (
              <PaginationLink href="#" isActive={p === page} onClick={go(p)}>
                {p}
              </PaginationLink>
            )}
          </PaginationItem>
        ))}
        <PaginationItem>
          <PaginationNext
            href="#"
            text={t("common.next")}
            onClick={go(page + 1)}
            aria-disabled={page === pageCount}
            className={page === pageCount ? disabled : undefined}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
};
