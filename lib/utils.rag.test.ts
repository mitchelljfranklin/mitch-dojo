import { describe, expect, it } from "vitest";

import {
  attendanceStatusTintClass,
  incidentSeverityTintClass,
  ragIndicatorClass,
  ragProgressClass,
  ragTextClass,
  ragTintClass,
  ScoreThresholds,
  trialStageTintClass,
} from "./utils";

describe("RAG score helpers", () => {
  it("maps score bands to the fixed green/amber/red palette", () => {
    expect(ragTextClass(0.9)).toBe("text-[var(--rag-green-text)]");
    expect(ragTextClass(0.7)).toBe("text-[var(--rag-amber-text)]");
    expect(ragTextClass(0.4)).toBe("text-[var(--rag-red-text)]");
    expect(ragTextClass(null)).toBe("text-muted-foreground");
    expect(ragTextClass(undefined)).toBe("text-muted-foreground");
  });

  it("tint uses a light fill plus the contrast text token", () => {
    expect(ragTintClass(0.9)).toBe(
      "bg-[var(--rag-green)]/10 text-[var(--rag-green-text)]",
    );
    expect(ragTintClass(null)).toBe("bg-muted text-muted-foreground");
  });

  it("progress and indicator share the solid RAG fill", () => {
    expect(ragProgressClass(0.3)).toBe("bg-[var(--rag-red)]");
    expect(ragIndicatorClass(0.3)).toBe("bg-[var(--rag-red)]");
    expect(ragProgressClass(undefined)).toBe("bg-muted");
  });

  it("exposes the dojo thresholds", () => {
    expect(ScoreThresholds.green).toBe(0.85);
    expect(ScoreThresholds.amber).toBe(0.6);
  });

  it("honours custom score thresholds", () => {
    const thresholds = { green: 0.7, amber: 0.4 };
    expect(ragTextClass(0.75, thresholds)).toBe("text-[var(--rag-green-text)]");
    expect(ragTextClass(0.5, thresholds)).toBe("text-[var(--rag-amber-text)]");
    expect(ragTextClass(0.3, thresholds)).toBe("text-[var(--rag-red-text)]");
    expect(ragTintClass(0.75, thresholds)).toBe(
      "bg-[var(--rag-green)]/10 text-[var(--rag-green-text)]",
    );
  });

  it("maps attendance statuses to semantic tints", () => {
    expect(attendanceStatusTintClass("PRESENT")).toBe(
      "border-success/30 bg-success/10 text-success-text",
    );
    expect(attendanceStatusTintClass("LATE")).toBe(
      "border-warning/30 bg-warning/10 text-warning-text",
    );
    expect(attendanceStatusTintClass("EXCUSED")).toBe(
      "border-border bg-muted text-muted-foreground",
    );
    expect(attendanceStatusTintClass("ABSENT")).toBe(
      "border-destructive/30 bg-destructive/10 text-destructive-text",
    );
  });

  it("maps trial stages to semantic workflow tints", () => {
    expect(trialStageTintClass("NEW")).toBe(
      "bg-[var(--info)]/10 text-info-text",
    );
    expect(trialStageTintClass("FIRST_CLASS")).toBe(
      "bg-primary/10 text-primary-text",
    );
    expect(trialStageTintClass("CONVERTED")).toBe(
      "bg-success/10 text-success-text",
    );
    expect(trialStageTintClass("LOST")).toBe("bg-muted text-muted-foreground");
  });

  it("maps incident severity to the RAG tint palette (higher is worse)", () => {
    expect(incidentSeverityTintClass("SERIOUS")).toBe(
      "bg-[var(--rag-red)]/10 text-[var(--rag-red-text)]",
    );
    expect(incidentSeverityTintClass("MODERATE")).toBe(
      "bg-[var(--rag-amber)]/10 text-[var(--rag-amber-text)]",
    );
    expect(incidentSeverityTintClass("MINOR")).toBe(
      "bg-[var(--rag-green)]/10 text-[var(--rag-green-text)]",
    );
  });
});
