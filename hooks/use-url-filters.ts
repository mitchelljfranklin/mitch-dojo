"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { updateQueryString } from "@/lib/query-string";
import {
  clearUrlFilterPending,
  createUrlFilterSyncState,
  filterValuesKey,
  markUrlFilterPending,
  normalizeUrlFilterState,
  setUrlFilterValues,
  syncUrlFilterState,
  URL_FILTER_PENDING_TTL_MS,
  type UrlFilterSyncState,
} from "@/lib/url-filter-state";

export function useUrlFilters<T extends Record<string, string>>(
  defaults: T,
  options?: {
    debounceMs?: number;
    normalize?: (values: T) => T;
  },
) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentQuery = searchParams.toString();
  const rawCurrent = Object.fromEntries(
    Object.keys(defaults).map((key) => [
      key,
      searchParams.get(key) ?? defaults[key],
    ]),
  ) as T;
  const normalize = options?.normalize;
  const current = normalize ? normalize(rawCurrent) : rawCurrent;
  const currentKey = filterValuesKey(rawCurrent);
  const [sync, setSync] = useState<UrlFilterSyncState<T>>(() =>
    createUrlFilterSyncState(current),
  );

  const synced = syncUrlFilterState(sync, current, currentKey);
  const effective = normalize
    ? normalizeUrlFilterState(synced, normalize)
    : synced;
  if (effective !== sync) setSync(effective);

  const values = effective.values;
  const valueKey = filterValuesKey(values);
  const debounceMs = options?.debounceMs ?? 0;

  useEffect(() => {
    if (valueKey === currentKey) return;

    const timeout = setTimeout(() => {
      setSync((previous) => markUrlFilterPending(previous, valueKey));
      const changes: Record<string, string | null> = { page: null };
      for (const name of Object.keys(defaults)) {
        changes[name] = values[name] === defaults[name] ? null : values[name];
      }
      const queryString = updateQueryString(currentQuery, changes);
      router.replace(queryString ? `${pathname}?${queryString}` : pathname);
    }, debounceMs);

    return () => clearTimeout(timeout);
  }, [
    values,
    valueKey,
    currentKey,
    currentQuery,
    defaults,
    debounceMs,
    pathname,
    router,
  ]);

  useEffect(() => {
    if (effective.pendingKeys.length === 0) return;
    const timeout = setTimeout(() => {
      setSync((previous) => clearUrlFilterPending(previous));
    }, URL_FILTER_PENDING_TTL_MS);
    return () => clearTimeout(timeout);
  }, [effective.pendingKeys]);

  const setFilter = useCallback(
    <K extends keyof T>(name: K, value: T[K]) => {
      setSync((previous) => {
        const next = { ...previous.values, [name]: value };
        return setUrlFilterValues(previous, normalize ? normalize(next) : next);
      });
    },
    [normalize, setSync],
  );

  const clearFilters = useCallback(() => {
    setSync((previous) => setUrlFilterValues(previous, { ...defaults }));
  }, [defaults, setSync]);

  return { values, setFilter, clearFilters };
}
