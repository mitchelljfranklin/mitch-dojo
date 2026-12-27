"use client";

import { useMemo, useState } from "react";
import { Pencil } from "lucide-react";

import { DataTableColumnHeader } from "@/components/data-table-column-header";
import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import { ProgressBar } from "@/components/progress-bar";
import { ScoreBadge } from "@/components/score-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type SampleRow = {
  id: string;
  name: string;
  dojo: string;
  status: "ACTIVE" | "TRIAL" | "INACTIVE";
  attendance: number;
  score: number;
};

const SAMPLE_ROWS: SampleRow[] = [
  {
    id: "1",
    name: "Ada Lovelace",
    dojo: "Main Dojo",
    status: "ACTIVE",
    attendance: 92,
    score: 0.93,
  },
  {
    id: "2",
    name: "Grace Hopper",
    dojo: "Main Dojo",
    status: "ACTIVE",
    attendance: 78,
    score: 0.74,
  },
  {
    id: "3",
    name: "Sam Smith",
    dojo: "Northside Dojo",
    status: "TRIAL",
    attendance: 45,
    score: 0.42,
  },
  {
    id: "4",
    name: "Jane Doe",
    dojo: "Northside Dojo",
    status: "INACTIVE",
    attendance: 18,
    score: 0.58,
  },
];

const STATUS_VARIANT: Record<
  SampleRow["status"],
  "default" | "secondary" | "outline"
> = {
  ACTIVE: "default",
  TRIAL: "secondary",
  INACTIVE: "outline",
};

const STATUS_LABEL: Record<SampleRow["status"], string> = {
  ACTIVE: "Active",
  TRIAL: "Trial",
  INACTIVE: "Inactive",
};

export function StyleGuideTable() {
  const [sortKey, setSortKey] = useState<string | null>("name");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc" | null>(
    "asc",
  );

  const rows = useMemo(() => {
    const sorted = [...SAMPLE_ROWS];
    if (!sortKey || !sortDirection) return sorted;
    sorted.sort((left, right) => {
      const direction = sortDirection === "asc" ? 1 : -1;
      if (sortKey === "name")
        return left.name.localeCompare(right.name) * direction;
      if (sortKey === "status") {
        return left.status.localeCompare(right.status) * direction;
      }
      if (sortKey === "score") return (left.score - right.score) * direction;
      return 0;
    });
    return sorted;
  }, [sortKey, sortDirection]);

  function handleSort(column: string, direction: "asc" | "desc") {
    setSortKey(column);
    setSortDirection(direction);
  }

  return (
    <DataTableShell
      title="Students"
      description="Sortable headers, status badges, progress bars and score pills."
    >
      <TableFrame embedded>
        <Table>
          <TableHeader>
            <TableRow>
              <DataTableColumnHeader
                column="name"
                label="Student"
                sortKey={sortKey}
                sortDirection={sortDirection}
                onSort={handleSort}
              />
              <TableHead className="hidden md:table-cell">Home dojo</TableHead>
              <DataTableColumnHeader
                column="status"
                label="Status"
                sortKey={sortKey}
                sortDirection={sortDirection}
                onSort={handleSort}
              />
              <TableHead className="text-end">Attendance</TableHead>
              <DataTableColumnHeader
                column="score"
                label="Score"
                sortKey={sortKey}
                sortDirection={sortDirection}
                onSort={handleSort}
              />
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-muted-foreground hidden text-sm md:table-cell">
                  {row.dojo}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[row.status]}>
                    {STATUS_LABEL[row.status]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex min-w-28 items-center gap-2">
                    <div className="flex-1">
                      <ProgressBar
                        value={row.attendance}
                        label={`${row.name} attendance`}
                        tone="accent"
                      />
                    </div>
                    <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                      {row.attendance}%
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <ScoreBadge score={row.score} size="sm" />
                </TableCell>
                <TableCell className="text-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${row.name}`}
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>
    </DataTableShell>
  );
}
