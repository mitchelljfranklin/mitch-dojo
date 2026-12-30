import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AutoSubmitSelect } from "@/components/auto-submit-select";

import {
  AUTO_SUBMIT_EMPTY_OPTION_VALUE,
  getAutoSubmitDisplayValue,
  getAutoSubmitSubmittedValue,
} from "./auto-submit-select";

const OPTIONS = [{ value: "loc-1", label: "Main dojo" }];

describe("AutoSubmitSelect value conversion", () => {
  it("shows the display sentinel only when an empty option exists", () => {
    expect(getAutoSubmitDisplayValue("", true)).toBe(
      AUTO_SUBMIT_EMPTY_OPTION_VALUE,
    );
    expect(getAutoSubmitDisplayValue("", false)).toBe("");
    expect(getAutoSubmitDisplayValue("loc-1", true)).toBe("loc-1");
  });

  it("never submits the display sentinel", () => {
    expect(getAutoSubmitSubmittedValue(AUTO_SUBMIT_EMPTY_OPTION_VALUE)).toBe(
      "",
    );
    expect(getAutoSubmitSubmittedValue("loc-1")).toBe("loc-1");
    expect(getAutoSubmitSubmittedValue("")).toBe("");
  });
});

describe("AutoSubmitSelect rendering", () => {
  it("renders the submitted value for an empty filter, not the display sentinel", () => {
    const html = renderToStaticMarkup(
      createElement(AutoSubmitSelect, {
        name: "location",
        defaultValue: "",
        emptyOptionLabel: "All locations",
        options: OPTIONS,
      }),
    );

    expect(html).toContain('name="location"');
    expect(html).toContain('value=""');
    expect(html).not.toContain('value="__all__"');
  });

  it("renders the URL value as the hidden input default", () => {
    const html = renderToStaticMarkup(
      createElement(AutoSubmitSelect, {
        name: "location",
        defaultValue: "loc-1",
        emptyOptionLabel: "All locations",
        options: OPTIONS,
      }),
    );

    expect(html).toContain('value="loc-1"');
  });
});
