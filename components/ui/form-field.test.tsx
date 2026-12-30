import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Input } from "@/components/ui/input";
import { FormField } from "./form-field";

describe("FormField", () => {
  it("clones control props onto a direct labelable control", () => {
    const markup = renderToStaticMarkup(
      <FormField
        label="Name"
        htmlFor="name"
        helpText="Help text"
        error="Required"
      >
        <Input name="name" />
      </FormField>,
    );

    expect(markup).toContain('for="name"');
    expect(markup).toMatch(/<input[^>]*id="name"/);
    expect(markup).toMatch(/<input[^>]*aria-invalid="true"/);
    expect(markup).toMatch(/<input[^>]*aria-describedby="[^"]+"/);
  });

  it("clones control props onto a direct native labelable control", () => {
    const markup = renderToStaticMarkup(
      <FormField label="Role" htmlFor="role" error="Pick one">
        <select name="role">
          <option value="member">Member</option>
        </select>
      </FormField>,
    );

    expect(markup).toMatch(/<select[^>]*id="role"/);
    expect(markup).toMatch(/<select[^>]*aria-invalid="true"/);
  });

  it("rejects direct wrapper elements", () => {
    expect(() =>
      renderToStaticMarkup(
        <FormField label="Name" htmlFor="name">
          <div className="wrapper">
            <input id="name" />
          </div>
        </FormField>,
      ),
    ).toThrow("FormField children must be a labelable form control");
  });

  it("rejects direct fragments", () => {
    expect(() =>
      renderToStaticMarkup(
        <FormField label="Name" htmlFor="name">
          <>
            <input id="name" />
          </>
        </FormField>,
      ),
    ).toThrow("FormField children must be a labelable form control");
  });

  it("passes control props to render-prop wrappers", () => {
    const markup = renderToStaticMarkup(
      <FormField label="Reported by" htmlFor="reported-by" helpText="Read only">
        {(controlProps) => (
          <div className="wrapper">
            <Input {...controlProps} name="reportedBy" readOnly />
          </div>
        )}
      </FormField>,
    );

    expect(markup).not.toMatch(/<div class="wrapper"[^>]*(?:id=|aria-)/);
    expect(markup).toMatch(/<input[^>]*id="reported-by"/);
    expect(markup).toMatch(/<input[^>]*aria-describedby="[^"]+"/);
  });
});
