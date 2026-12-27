export type UrlFilterSyncState<T extends Record<string, string>> = {
  values: T;
  lastUrlKey: string;
  pendingKeys: string[];
};

export function filterValuesKey(values: Record<string, string>): string {
  return JSON.stringify(
    Object.keys(values)
      .sort()
      .map((key) => [key, values[key]]),
  );
}

export function createUrlFilterSyncState<T extends Record<string, string>>(
  values: T,
): UrlFilterSyncState<T> {
  return {
    values,
    lastUrlKey: filterValuesKey(values),
    pendingKeys: [],
  };
}

export function syncUrlFilterState<T extends Record<string, string>>(
  state: UrlFilterSyncState<T>,
  current: T,
  currentKey: string,
): UrlFilterSyncState<T> {
  if (currentKey === state.lastUrlKey) return state;
  if (state.pendingKeys.includes(currentKey)) {
    return {
      ...state,
      lastUrlKey: currentKey,
      pendingKeys: state.pendingKeys.filter((key) => key !== currentKey),
    };
  }
  return {
    values: current,
    lastUrlKey: currentKey,
    pendingKeys: state.pendingKeys,
  };
}

const MAX_PENDING_KEYS = 20;
export const URL_FILTER_PENDING_TTL_MS = 60_000;

export function markUrlFilterPending<T extends Record<string, string>>(
  state: UrlFilterSyncState<T>,
  key: string,
): UrlFilterSyncState<T> {
  if (state.pendingKeys.includes(key)) return state;
  return {
    ...state,
    pendingKeys: [...state.pendingKeys, key].slice(-MAX_PENDING_KEYS),
  };
}

export function clearUrlFilterPending<T extends Record<string, string>>(
  state: UrlFilterSyncState<T>,
): UrlFilterSyncState<T> {
  if (state.pendingKeys.length === 0) return state;
  return { ...state, pendingKeys: [] };
}

export function normalizeUrlFilterState<T extends Record<string, string>>(
  state: UrlFilterSyncState<T>,
  normalize: (values: T) => T,
): UrlFilterSyncState<T> {
  const normalized = normalize(state.values);
  if (filterValuesKey(normalized) === filterValuesKey(state.values)) {
    return state;
  }
  return { ...state, values: normalized };
}

export function setUrlFilterValues<T extends Record<string, string>>(
  state: UrlFilterSyncState<T>,
  values: T,
): UrlFilterSyncState<T> {
  return { ...state, values };
}
