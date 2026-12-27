"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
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
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(Math.max(1, page), totalPages);

  function hrefForPage(target: number): string {
    const params = new URLSearchParams(searchParams.toString());
    params.set(pageParam, String(target));
    return `${pathname}?${params.toString()}`;
  }

  function goTo(target: number) {
    onPageChange?.(target);
  }

  if (totalCount === 0) return null;

  const previousButton = (disabled: boolean) =>
    onPageChange ? (
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => goTo(clampedPage - 1)}
      >
        {translate("previous")}
      </Button>
    ) : disabled ? (
      <Button variant="outline" size="sm" disabled>
        {translate("previous")}
      </Button>
    ) : (
      <Button asChild variant="outline" size="sm">
        <Link href={hrefForPage(clampedPage - 1)} rel="prev">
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
      </Button>
    ) : disabled ? (
      <Button variant="outline" size="sm" disabled>
        {translate("next")}
      </Button>
    ) : (
      <Button asChild variant="outline" size="sm">
        <Link href={hrefForPage(clampedPage + 1)} rel="next">
          {translate("next")}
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
