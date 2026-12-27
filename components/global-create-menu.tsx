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
import { PERMISSIONS, hasPermission, type Permission } from "@/lib/permissions";

type CreateAction = {
  key: string;
  href: string;
  permission: Permission;
  icon: typeof Plus;
};

const CREATE_ACTIONS: CreateAction[] = [
  {
    key: "student",
    href: "/students/new",
    permission: PERMISSIONS.STUDENTS_CREATE,
    icon: Users,
  },
  {
    key: "trial",
    href: "/students/new?status=TRIAL",
    permission: PERMISSIONS.STUDENTS_CREATE,
    icon: Target,
  },
  {
    key: "class",
    href: "/classes/new",
    permission: PERMISSIONS.CLASSES_EDIT,
    icon: CalendarDays,
  },
  {
    key: "payment",
    href: "/memberships/invoices?status=OPEN",
    permission: PERMISSIONS.MEMBERSHIPS_EDIT,
    icon: Receipt,
  },
  {
    key: "incident",
    href: "/incidents?new=1",
    permission: PERMISSIONS.INCIDENTS_MANAGE,
    icon: AlertTriangle,
  },
];

export function GlobalCreateMenu({ permissions }: { permissions: string[] }) {
  const translate = useTranslations("Common.createMenu");
  const visible = CREATE_ACTIONS.filter((action) =>
    hasPermission(permissions, action.permission),
  );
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
          const Icon = action.icon;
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
