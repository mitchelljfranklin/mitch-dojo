"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  Plus,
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
              <Link href={action.href}>
                <Icon aria-hidden="true" className="size-4" />
                {translate(action.key)}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
