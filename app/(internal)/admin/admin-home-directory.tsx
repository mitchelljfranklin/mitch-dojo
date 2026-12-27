"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, RotateCcw, Search } from "lucide-react";

import { SectionCard } from "@/components/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { cn } from "@/lib/utils";

export type AdminHomeDirectorySection = {
  label: string;
  href: string;
  hint?: string;
  hintTone?: "ok" | "warn" | "muted";
  keywords?: string[];
};

export type AdminHomeDirectoryGroup = {
  label: string;
  sections: AdminHomeDirectorySection[];
};

const HINT_TONE_CLASS = {
  ok: "text-success-text",
  warn: "text-warning-text",
  muted: "text-muted-foreground",
} as const;

export function AdminHomeDirectory({
  groups,
}: {
  groups: AdminHomeDirectoryGroup[];
}) {
  const translate = useTranslations("Admin.home.directory");
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const visibleCount = useMemo(
    () =>
      groups.reduce((total, group) => total + group.sections.length, 0),
    [groups],
  );

  const filteredGroups = useMemo(() => {
    if (!normalized) return groups;
    return groups
      .map((group) => ({
        ...group,
        sections: group.sections.filter((section) =>
          [
            section.label,
            section.hint ?? "",
            section.keywords?.join(" ") ?? "",
            group.label,
          ].some((value) => value.toLowerCase().includes(normalized)),
        ),
      }))
      .filter((group) => group.sections.length > 0);
  }, [groups, normalized]);
  const resultCount = filteredGroups.reduce(
    (total, group) => total + group.sections.length,
    0,
  );

  return (
    <SectionCard
      title={translate("title")}
      description={translate("restricted")}
    >
      <div className="flex flex-col gap-4">
        <div className="relative max-w-xl">
          <Search
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={translate("searchPlaceholder")}
            aria-label={translate("searchLabel")}
            className="ps-9"
          />
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {translate("resultCount", {
            count: normalized ? resultCount : visibleCount,
          })}
        </p>

        {filteredGroups.length === 0 ? (
          <EmptyState
            compact
            icon="memberships"
            title={translate("empty")}
            description=""
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuery("")}
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                {translate("clear")}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredGroups.map((group) => (
              <section
                key={group.label}
                className="border-border/60 bg-muted/20 min-w-0 rounded-xl border p-4"
              >
                <h3 className="mb-1 text-sm font-semibold" dir="auto">
                  {group.label}
                </h3>
                <ul className="divide-border/60 divide-y">
                  {group.sections.map((section) => (
                    <li key={section.href}>
                      <NextLink
                        href={section.href}
                        className="focus-visible:ring-ring/50 group flex items-start justify-between gap-2 rounded-md py-2 outline-none focus-visible:ring-2"
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {section.label}
                          </span>
                          {section.hint ? (
                            <span
                              className={cn(
                                "block text-xs",
                                HINT_TONE_CLASS[section.hintTone ?? "muted"],
                              )}
                              dir="auto"
                            >
                              {section.hint}
                            </span>
                          ) : null}
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="text-muted-foreground mt-0.5 size-4 shrink-0 rtl:rotate-180"
                        />
                      </NextLink>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </SectionCard>
  );
}
