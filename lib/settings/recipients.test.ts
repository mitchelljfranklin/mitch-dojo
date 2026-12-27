import { describe, expect, it } from "vitest";

import {
  getInvalidRecipients,
  isValidRecipient,
  parseRecipients,
} from "./recipients";

describe("recipient helpers", () => {
  it("parses comma-separated addresses and trims blanks", () => {
    expect(parseRecipients(" a@b.com , , c@d.org ")).toEqual([
      "a@b.com",
      "c@d.org",
    ]);
    expect(parseRecipients("")).toEqual([]);
  });

  it("flags invalid addresses per entry", () => {
    expect(isValidRecipient("office@dojo.test")).toBe(true);
    expect(isValidRecipient("not-an-email")).toBe(false);
    expect(
      getInvalidRecipients("ok@dojo.test, bad, also@fine.org, nope"),
    ).toEqual(["bad", "nope"]);
  });
});
