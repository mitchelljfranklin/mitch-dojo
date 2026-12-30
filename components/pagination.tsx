"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { clampPage, getTotalPages } from "@/lib/query-params";
import { cn } from "@/lib/utils";

type PaginationProps = {
  page: number;
  pageSize: number;
  totalCount: number;
  pageParam?: string;
  itemLabel?: string;
  summary?: React.ReactNode;
  variant?: "footer" | "inline";
  onPageChange?: (page: number) => void;
};

export function Pagination({
  page,
  pageSize,
  totalCount,
  pageParam = "page",
  itemLabel,
  summary,
  variant = "footer",
  onPageChange,
}: PaginationProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const translate = useTranslations("Common");
  const totalPages = getTotalPages(totalCount, pageSize);
  const clampedPage = clampPage(page, totalPages);

  function hrefForPage(target: number): string {
    const params = new URLSearchParams(searchParams.toString());
    params.set(pageParam, String(target));
    return `${pathname}?${params.toString()}`;
  }

  function goTo(target: number) {
    onPageChange?.(target);
  }

  if (totalCount === 0) return null;

  const previousIcon = (
    <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
  );
  const nextIcon = (
    <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
  );

  const previousButton = (disabled: boolean) =>
    onPageChange ? (
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => goTo(clampedPage - 1)}
      >
        {previousIcon}
        {translate("previous")}
      </Button>
    ) : disabled ? (
      <Button variant="outline" size="sm" disabled>
        {previousIcon}
        {translate("previous")}
      </Button>
    ) : (
      <Button asChild variant="outline" size="sm">
        <Link href={hrefForPage(clampedPage - 1)} rel="prev">
          {previousIcon}
          {translate("previous")}
        </Link>
      </Button>
    );

  const nextButton = (disabled: boolean) =>
    onPageChange ? (
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => goTo(clampedPage + 1)}
      >
        {translate("next")}
        {nextIcon}
      </Button>
    ) : disabled ? (
      <Button variant="outline" size="sm" disabled>
        {translate("next")}
        {nextIcon}
      </Button>
    ) : (
      <Button asChild variant="outline" size="sm">
        <Link href={hrefForPage(clampedPage + 1)} rel="next">
          {translate("next")}
          {nextIcon}
        </Link>
      </Button>
    );

  return (
    <div
      className={cn(
        "flex items-center gap-3",
        variant === "footer" && "justify-between",
      )}
    >
      <p className="text-muted-foreground text-xs" aria-live="polite">
        {summary ??
          translate("pageOf", {
            page: clampedPage,
            totalPages,
            totalCount,
            itemLabel: itemLabel ?? translate("items"),
          })}
      </p>
      <div className="flex items-center gap-2">
        {previousButton(clampedPage <= 1)}
        {nextButton(clampedPage >= totalPages)}
      </div>
    </div>
  );
}
