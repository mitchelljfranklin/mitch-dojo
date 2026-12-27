import { describe, expect, it } from "vitest";

import { pruneInvoiceSelection } from "./invoice-selection";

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
