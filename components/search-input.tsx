"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { updateQueryString } from "@/lib/query-string";

type SearchInputProps = {
  placeholder: string;
  paramName?: string;
};

const DEBOUNCE_MS = 250;

export function SearchInput({
  placeholder,
  paramName = "q",
}: SearchInputProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentQuery = searchParams.toString();
  const currentValue = searchParams.get(paramName) ?? "";
  const [value, setValue] = useState(currentValue);
  const [lastUrlValue, setLastUrlValue] = useState(currentValue);
  const [lastPushed, setLastPushed] = useState(currentValue);

  // Reflect external URL changes (back/forward, clear filters) back into the
  // input. Values we pushed ourselves are ignored so a slow navigation never
  // overwrites newer typing.
  if (currentValue !== lastUrlValue) {
    setLastUrlValue(currentValue);
    if (currentValue !== lastPushed) {
      setValue(currentValue);
    }
  }

  useEffect(() => {
    // The URL already carries this value (including on first mount), so there
    // is nothing to navigate to. This is what previously wiped filters: the
    // mount-time run rebuilt the query string from the search term alone.
    if (value === currentValue) return;

    const timeout = setTimeout(() => {
      setLastPushed(value);
      const queryString = updateQueryString(currentQuery, {
        [paramName]: value,
        // A new search always starts from the first page.
        page: null,
      });
      router.replace(queryString ? `${pathname}?${queryString}` : pathname);
    }, DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [value, currentValue, currentQuery, paramName, pathname, router]);

  return (
    <Input
      type="search"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      className="max-w-sm"
    />
  );
}
