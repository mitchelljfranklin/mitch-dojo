"use client";

import { cloneElement, isValidElement, useId, type ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type ControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

type FormFieldProps = {
  label: ReactNode;
  htmlFor?: string;
  error?: string;
  helpText?: ReactNode;
  className?: string;
  children: ReactNode | ((props: ControlProps) => ReactNode);
};

export function FormField({
  label,
  htmlFor,
  error,
  helpText,
  className,
  children,
}: FormFieldProps) {
  const errorId = useId();
  const helpId = useId();
  const describedBy = [error ? errorId : null, helpText ? helpId : null]
    .filter(Boolean)
    .join(" ");
  const controlProps: ControlProps = {
    ...(htmlFor ? { id: htmlFor } : {}),
    "aria-describedby": describedBy || undefined,
    "aria-invalid": error ? true : undefined,
  };

  const control =
    typeof children === "function"
      ? children(controlProps)
      : isValidElement(children)
        ? cloneElement(
            children as React.ReactElement<ControlProps>,
            controlProps,
          )
        : children;

  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {control}
      {helpText ? (
        <p id={helpId} className="text-muted-foreground text-xs">
          {helpText}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-destructive-text text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
