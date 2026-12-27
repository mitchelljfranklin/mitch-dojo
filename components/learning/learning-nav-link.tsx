"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import { Link } from "@/components/ui/link";
import { cn } from "@/lib/utils";

export function LearningNavLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link
      href={href}
      variant="unstyled"
      aria-current={active ? "page" : undefined}
      className={cn(
        "block rounded-md px-2 py-1 text-sm",
        active ? "bg-muted text-foreground" : "hover:bg-muted",
        className,
      )}
    >
      {children}
    </Link>
  );
}
