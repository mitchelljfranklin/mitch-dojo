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

const LABELABLE_ELEMENT_TYPES = new Set([
  "button",
  "input",
  "meter",
  "output",
  "progress",
  "select",
  "textarea",
]);

function canAcceptControlProps(element: React.ReactElement): boolean {
  const { type } = element;
  if (typeof type === "string") {
    return LABELABLE_ELEMENT_TYPES.has(type);
  }
  return typeof type !== "symbol";
}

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

  let control: ReactNode;
  if (typeof children === "function") {
    control = children(controlProps);
  } else if (isValidElement(children)) {
    if (!canAcceptControlProps(children)) {
      throw new Error(
        "FormField children must be a labelable form control, or use the render-prop form for wrapper elements.",
      );
    }
    control = cloneElement(
      children as React.ReactElement<ControlProps>,
      controlProps,
    );
  } else {
    control = children;
  }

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
