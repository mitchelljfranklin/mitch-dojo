"use client";

import { useMemo } from "react";

import { Input } from "@/components/ui/input";
import { useUrlFilters } from "@/hooks/use-url-filters";

type SearchInputProps = {
  placeholder: string;
  paramName?: string;
};

const DEBOUNCE_MS = 250;

export function SearchInput({
  placeholder,
  paramName = "q",
}: SearchInputProps) {
  const defaults = useMemo(() => ({ [paramName]: "" }), [paramName]);
  const { values, setFilter } = useUrlFilters(defaults, {
    debounceMs: DEBOUNCE_MS,
  });

  return (
    <Input
      type="search"
      aria-label={placeholder}
      placeholder={placeholder}
      value={values[paramName] ?? ""}
      onChange={(event) => setFilter(paramName, event.target.value)}
      className="max-w-sm"
    />
  );
}
