import NextLink from "next/link";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type LinkVariant = "default" | "muted" | "unstyled";

const VARIANTS: Record<LinkVariant, string> = {
  default: "text-primary-text underline-offset-4 hover:underline",
  muted: "text-muted-foreground underline-offset-4 hover:underline",
  unstyled: "",
};

export function Link({
  className,
  variant = "default",
  ...props
}: ComponentProps<typeof NextLink> & { variant?: LinkVariant }) {
  return (
    <NextLink
      className={cn(
        "focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
