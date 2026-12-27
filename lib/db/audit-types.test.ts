import { describe, expect, it } from "vitest";

import ar from "../../messages/ar.json";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import es from "../../messages/es.json";
import fr from "../../messages/fr.json";
import hi from "../../messages/hi.json";
import itMessages from "../../messages/it.json";
import ja from "../../messages/ja.json";
import ko from "../../messages/ko.json";
import pt from "../../messages/pt.json";
import ru from "../../messages/ru.json";
import zh from "../../messages/zh.json";
import { AUDIT_ACTION_LABELS, AUDIT_ACTIONS } from "./audit-types";

const CATALOGS: Record<string, unknown> = {
  en,
  es,
  pt,
  fr,
  de,
  it: itMessages,
  ja,
  ko,
  zh,
  ar,
  hi,
  ru,
};

function catalogActions(catalog: unknown): Record<string, string> {
  return (
    catalog as {
      Admin: { audit: { actions: Record<string, string> } };
    }
  ).Admin.audit.actions;
}

describe("audit action labels", () => {
  const actionKeys = Object.keys(AUDIT_ACTIONS).sort();

  it("has a non-empty label for every AUDIT_ACTIONS key", () => {
    expect(Object.keys(AUDIT_ACTION_LABELS).sort()).toEqual(actionKeys);
    for (const action of actionKeys) {
      expect(AUDIT_ACTION_LABELS[action], action).toBeTruthy();
    }
  });

  it("keeps every catalog's audit action labels in parity", () => {
    for (const [locale, catalog] of Object.entries(CATALOGS)) {
      const actions = catalogActions(catalog);
      expect(Object.keys(actions).sort(), `${locale} audit actions`).toEqual(
        actionKeys,
      );
      for (const action of actionKeys) {
        expect(actions[action], `${locale} ${action}`).toBeTruthy();
      }
    }
  });
});
