import type { LucideIcon } from "lucide-react";
import {
  Archive,
  Award,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  Inbox,
  Mail,
  MapPin,
  ScrollText,
  ShieldCheck,
  Target,
  UserRound,
  Users,
} from "lucide-react";

import { cn } from "@/lib/utils";

type EmptyStateIcon =
  | "students"
  | "locations"
  | "audit"
  | "email"
  | "sessions"
  | "classes"
  | "attendance"
  | "memberships"
  | "invoices"
  | "trials"
  | "trainers"
  | "incidents"
  | "reports"
  | "belts"
  | "compliance"
  | "documents"
  | "generic";

const ICONS: Record<EmptyStateIcon, LucideIcon> = {
  students: Users,
  locations: MapPin,
  audit: ClipboardList,
  email: Mail,
  sessions: CalendarDays,
  classes: GraduationCap,
  attendance: ClipboardList,
  memberships: CreditCard,
  invoices: FileText,
  trials: Target,
  trainers: UserRound,
  incidents: Archive,
  reports: FileText,
  belts: Award,
  compliance: ShieldCheck,
  documents: ScrollText,
  generic: Inbox,
};

export function EmptyState({
  icon,
  title,
  description,
  compact = false,
  action,
}: {
  icon: EmptyStateIcon;
  title: string;
  description?: string;
  compact?: boolean;
  action?: React.ReactNode;
}) {
  const Icon = ICONS[icon];
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        compact ? "gap-2 py-6" : "gap-3 py-12",
      )}
    >
      <div
        className={cn(
          "text-muted-foreground/50",
          compact ? "size-10" : "size-16",
        )}
      >
        <Icon
          className={cn("h-full w-full", compact ? "" : "stroke-[1.25]")}
          aria-hidden="true"
        />
      </div>
      <p
        className={cn("font-medium", compact ? "text-sm" : "text-sm")}
        dir="auto"
      >
        {title}
      </p>
      {description ? (
        <p
          className={cn(
            "text-muted-foreground",
            compact ? "max-w-xs text-xs" : "max-w-sm text-sm",
          )}
        >
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
