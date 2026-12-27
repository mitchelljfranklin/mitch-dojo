import { describe, expect, it } from "vitest";

import { incidentStatusTintClass } from "./incident-tone";

describe("incidentStatusTintClass", () => {
  it("uses warning for open incidents and muted for closed", () => {
    expect(incidentStatusTintClass("OPEN")).toBe(
      "bg-warning/10 text-warning-text",
    );
    expect(incidentStatusTintClass("CLOSED")).toBe(
      "bg-muted text-muted-foreground",
    );
  });
});
