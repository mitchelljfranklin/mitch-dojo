"use client";

import { type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

export function SubmitButton({
  children,
  disabled,
  icon,
  pending,
  ...props
}: ComponentProps<typeof Button> & { icon?: ReactNode; pending?: boolean }) {
  const formStatus = useFormStatus();
  const isPending = pending || formStatus.pending;

  return (
    <Button {...props} disabled={disabled || isPending}>
      {isPending ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        (icon ?? null)
      )}
      {children}
    </Button>
  );
}
