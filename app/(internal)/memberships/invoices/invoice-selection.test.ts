import { describe, expect, it } from "vitest";

import {
  pruneInvoiceSelection,
  toggleInvoiceSelection,
} from "./invoice-selection";

describe("pruneInvoiceSelection", () => {
  it("keeps only ids still selectable on the current page/filter", () => {
    const selected = new Set(["inv_1", "inv_2", "inv_3"]);
    const pruned = pruneInvoiceSelection(selected, ["inv_2", "inv_4"]);
    expect([...pruned]).toEqual(["inv_2"]);
  });

  it("returns an equivalent set when nothing was pruned", () => {
    const selected = new Set(["inv_1"]);
    const pruned = pruneInvoiceSelection(selected, ["inv_1", "inv_2"]);
    expect([...pruned]).toEqual(["inv_1"]);
  });

  it("clears everything when the current page has no selectable rows", () => {
    expect(pruneInvoiceSelection(new Set(["inv_1"]), []).size).toBe(0);
  });
});

describe("toggleInvoiceSelection", () => {
  it("drops hidden ids before toggling so they cannot reappear later", () => {
    const previous = new Set(["inv_1", "inv_2"]);
    const toggled = toggleInvoiceSelection(
      previous,
      ["inv_2", "inv_3"],
      "inv_3",
      true,
    );
    expect([...toggled].sort()).toEqual(["inv_2", "inv_3"]);
  });

  it("ignores ids that are not selectable on the current page", () => {
    const toggled = toggleInvoiceSelection(new Set(), ["inv_2"], "inv_1", true);
    expect([...toggled]).toEqual([]);
  });

  it("removes a visible id when unchecked", () => {
    const toggled = toggleInvoiceSelection(
      new Set(["inv_2", "inv_3"]),
      ["inv_2", "inv_3"],
      "inv_2",
      false,
    );
    expect([...toggled]).toEqual(["inv_3"]);
  });
});
