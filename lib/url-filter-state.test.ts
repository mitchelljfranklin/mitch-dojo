import { describe, expect, it } from "vitest";

import {
  clearUrlFilterPending,
  createUrlFilterSyncState,
  filterValuesKey,
  markUrlFilterPending,
  normalizeUrlFilterState,
  setUrlFilterValues,
  syncUrlFilterState,
} from "@/lib/url-filter-state";

type Filters = { q: string };

const defaults: Filters = { q: "" };

describe("filterValuesKey", () => {
  it("is stable regardless of key order", () => {
    expect(filterValuesKey({ a: "1", b: "2" })).toBe(
      filterValuesKey({ b: "2", a: "1" }),
    );
  });
});

describe("url filter sync state", () => {
  it("adopts external URL changes such as back/forward", () => {
    let state = createUrlFilterSyncState(defaults);
    const pushed = { q: "alice" };
    const pushedKey = filterValuesKey(pushed);
    state = setUrlFilterValues(state, pushed);
    state = markUrlFilterPending(state, pushedKey);

    // Own push settles.
    state = syncUrlFilterState(state, pushed, pushedKey);
    expect(state.values).toEqual(pushed);
    expect(state.pendingKeys).toEqual([]);

    // External navigation to the unfiltered page.
    state = syncUrlFilterState(state, defaults, filterValuesKey(defaults));
    expect(state.values).toEqual(defaults);

    // Back returns to the previously pushed URL; it is no longer pending.
    state = syncUrlFilterState(state, pushed, pushedKey);
    expect(state.values).toEqual(pushed);
  });

  it("does not overwrite newer typing with an older slow push", () => {
    let state = createUrlFilterSyncState(defaults);
    const first = { q: "al" };
    const second = { q: "alx" };
    const firstKey = filterValuesKey(first);
    const secondKey = filterValuesKey(second);

    state = setUrlFilterValues(state, first);
    state = markUrlFilterPending(state, firstKey);
    state = setUrlFilterValues(state, second);
    state = markUrlFilterPending(state, secondKey);

    // The first navigation commits late; local state must keep "alx".
    state = syncUrlFilterState(state, first, firstKey);
    expect(state.values).toEqual(second);
    expect(state.pendingKeys).toEqual([secondKey]);

    state = syncUrlFilterState(state, second, secondKey);
    expect(state.values).toEqual(second);
    expect(state.pendingKeys).toEqual([]);
  });

  it("ignores duplicate pending keys", () => {
    let state = createUrlFilterSyncState(defaults);
    const key = filterValuesKey({ q: "a" });
    state = markUrlFilterPending(state, key);
    state = markUrlFilterPending(state, key);
    expect(state.pendingKeys).toEqual([key]);
  });

  it("bounds the pending key list", () => {
    let state = createUrlFilterSyncState(defaults);
    for (let index = 0; index < 25; index++) {
      state = markUrlFilterPending(state, `key-${index}`);
    }
    expect(state.pendingKeys).toHaveLength(20);
    expect(state.pendingKeys[0]).toBe("key-5");
    expect(state.pendingKeys[19]).toBe("key-24");
  });

  it("clears stale pending keys without touching current values", () => {
    let state = createUrlFilterSyncState({ q: "new" });
    state = markUrlFilterPending(state, filterValuesKey({ q: "old" }));
    expect(state.pendingKeys).toHaveLength(1);
    const cleared = clearUrlFilterPending(state);
    expect(cleared.values).toEqual({ q: "new" });
    expect(cleared.pendingKeys).toEqual([]);
    expect(clearUrlFilterPending(cleared)).toBe(cleared);
  });

  it("re-normalises existing values when the normalizer rules change", () => {
    const validBeltIds = new Set(["belt-1"]);
    const state = createUrlFilterSyncState({ q: "", belt: "belt-1" });
    const normalize = (filters: { q: string; belt: string }) => {
      if (filters.belt === "" || filters.belt === "ALL") return filters;
      return validBeltIds.has(filters.belt)
        ? filters
        : { ...filters, belt: "ALL" };
    };

    expect(normalizeUrlFilterState(state, normalize)).toBe(state);

    validBeltIds.delete("belt-1");
    const normalized = normalizeUrlFilterState(state, normalize);
    expect(normalized.values).toEqual({ q: "", belt: "ALL" });

    // Applying again with the same rules is stable (no render loop).
    expect(normalizeUrlFilterState(normalized, normalize)).toBe(normalized);
  });
});
