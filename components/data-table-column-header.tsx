"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type SortDirection = "asc" | "desc";

export function ariaSortForColumn(
  column: string,
  sortKey: string | null,
  sortDirection: SortDirection | null,
): "ascending" | "descending" | "none" {
  if (column !== sortKey) return "none";
  return sortDirection === "desc" ? "descending" : "ascending";
}

export function DataTableColumnHeader({
  column,
  label,
  sortKey,
  sortDirection,
  onSort,
  className,
}: {
  column: string;
  label: string;
  sortKey: string | null;
  sortDirection: SortDirection | null;
  onSort: (column: string, direction: SortDirection) => void;
  className?: string;
}) {
  const active = column === sortKey;
  const ariaSort = ariaSortForColumn(column, sortKey, sortDirection);
  const Icon = active
    ? sortDirection === "desc"
      ? ArrowDown
      : ArrowUp
    : ChevronsUpDown;

  return (
    <TableHead aria-sort={ariaSort} className={className}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn(
          "tracking-label -ms-2 h-8 text-xs font-bold uppercase",
          active ? "text-foreground" : "text-muted-foreground",
        )}
        onClick={() =>
          onSort(column, active && sortDirection === "asc" ? "desc" : "asc")
        }
      >
        {label}
        <Icon className="ms-1 size-3.5" aria-hidden="true" />
      </Button>
    </TableHead>
  );
}
