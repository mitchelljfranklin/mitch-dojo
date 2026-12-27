"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import { Link } from "@/components/ui/link";
import { cn } from "@/lib/utils";

export function LearningNavLink({
  href,
  children,
  className,
  preview = false,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  preview?: boolean;
}) {
  const pathname = usePathname();
  const active = pathname === href;
  const classes = cn(
    "block rounded-md px-2 py-1 text-sm",
    active ? "bg-muted text-foreground" : "hover:bg-muted",
    preview ? "cursor-default" : undefined,
    className,
  );
  if (preview) {
    return (
      <span className={classes} aria-disabled="true">
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      variant="unstyled"
      aria-current={active ? "page" : undefined}
      className={classes}
    >
      {children}
    </Link>
  );
}
