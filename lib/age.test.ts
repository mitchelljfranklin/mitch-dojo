import { describe, expect, it } from "vitest";

import { calculateAge, isAdult } from "./age";

describe("age helpers", () => {
  const now = new Date(2026, 11, 27, 12, 0);

  it("counts whole years and does not advance before the birthday", () => {
    expect(calculateAge(new Date(Date.UTC(1992, 6, 9)), now)).toBe(34);
    expect(calculateAge(new Date(Date.UTC(1992, 11, 28)), now)).toBe(33);
    expect(calculateAge(new Date(Date.UTC(1992, 11, 27)), now)).toBe(34);
  });

  it("classifies adults at 18 and juniors below 18", () => {
    expect(isAdult(new Date(Date.UTC(2008, 11, 27)), now)).toBe(true);
    expect(isAdult(new Date(Date.UTC(2008, 11, 28)), now)).toBe(false);
    expect(isAdult(new Date(Date.UTC(2014, 4, 2)), now)).toBe(false);
  });
});
