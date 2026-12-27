"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  Plus,
  House,
  Receipt,
  Target,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getVisibleCreateMenuActions,
  type CreateMenuActionKey,
} from "@/lib/create-menu-actions";

const ICONS: Record<CreateMenuActionKey, typeof Plus> = {
  student: Users,
  trial: Target,
  class: CalendarDays,
  payment: Receipt,
  incident: AlertTriangle,
  household: House,
};

export function GlobalCreateMenu({ permissions }: { permissions: string[] }) {
  const translate = useTranslations("Common.createMenu");
  const visible = getVisibleCreateMenuActions(permissions);
  if (visible.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm">
          <Plus aria-hidden="true" className="size-4" />
          {translate("button")}
          <ChevronDown aria-hidden="true" className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {visible.map((action) => {
          const Icon = ICONS[action.key];
          return (
            <DropdownMenuItem key={action.key} asChild>
              <Link
                href={action.href}
                aria-keyshortcuts={action.shortcut?.toUpperCase()}
              >
                <Icon aria-hidden="true" className="size-4" />
                <span className="flex-1">{translate(action.key)}</span>
                {action.shortcut ? (
                  <kbd className="bg-muted text-muted-foreground ms-auto rounded border px-1.5 font-mono text-[10px] uppercase">
                    {action.shortcut}
                  </kbd>
                ) : null}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
