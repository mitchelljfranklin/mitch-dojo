"use client";

import { useRef } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AUTO_SUBMIT_EMPTY_OPTION_VALUE,
  getAutoSubmitDisplayValue,
  getAutoSubmitSubmittedValue,
} from "@/lib/auto-submit-select";

type Option = { value: string; label: string };

type AutoSubmitSelectProps = {
  name: string;
  defaultValue?: string;
  options: Option[];
  /**
   * When provided, an extra first item is rendered so the selection can be
   * cleared back to "no filter" after picking a value. Radix Select cannot use
   * an empty string as an item value, so a sentinel is used for display only:
   * the submitted field always carries "" for "no filter", never the sentinel.
   */
  emptyOptionLabel?: string;
  id?: string;
  className?: string;
  ariaLabel?: string;
};

/**
 * A Select that submits its enclosing <form> on change. Use inside a GET form
 * so changing sort/page-size/filters re-runs the server query while preserving
 * the other form fields.
 */
export function AutoSubmitSelect({
  name,
  defaultValue = "",
  options,
  emptyOptionLabel,
  id,
  className,
  ariaLabel,
}: AutoSubmitSelectProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const displayValue = getAutoSubmitDisplayValue(
    defaultValue,
    Boolean(emptyOptionLabel),
  );
  const submittedDefaultValue = getAutoSubmitSubmittedValue(defaultValue);

  return (
    <>
      <input
        ref={inputRef}
        key={`${name}-default-${submittedDefaultValue}`}
        type="hidden"
        name={name}
        defaultValue={submittedDefaultValue}
      />
      <Select
        key={`${name}-display-${displayValue}`}
        defaultValue={displayValue}
        onValueChange={(value) => {
          const input = inputRef.current;
          if (!input) return;
          input.value = getAutoSubmitSubmittedValue(value);
          input.form?.requestSubmit();
        }}
      >
        <SelectTrigger id={id} className={className} aria-label={ariaLabel}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {emptyOptionLabel ? (
            <SelectItem value={AUTO_SUBMIT_EMPTY_OPTION_VALUE}>
              {emptyOptionLabel}
            </SelectItem>
          ) : null}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
