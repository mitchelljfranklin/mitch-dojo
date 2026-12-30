import { describe, expect, it } from "vitest";

import {
  isShortcutBlocked,
  isSidebarToggleBlocked,
} from "@/lib/keyboard-shortcuts";

function base(
  overrides: Partial<Parameters<typeof isShortcutBlocked>[0]> = {},
) {
  return {
    editableTarget: false,
    richTextTarget: false,
    dialogOpen: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    isComposing: false,
    ...overrides,
  };
}

describe("isShortcutBlocked", () => {
  it("allows an unmodified single key on a plain page", () => {
    expect(isShortcutBlocked(base())).toBe(false);
  });

  it("blocks typing in inputs, textareas, selects, contenteditable and textboxes", () => {
    expect(isShortcutBlocked(base({ editableTarget: true }))).toBe(true);
  });

  it("blocks when a dialog or sheet is open", () => {
    expect(isShortcutBlocked(base({ dialogOpen: true }))).toBe(true);
  });

  it("blocks modifier combinations, shift and repeated keys", () => {
    expect(isShortcutBlocked(base({ ctrlKey: true }))).toBe(true);
    expect(isShortcutBlocked(base({ metaKey: true }))).toBe(true);
    expect(isShortcutBlocked(base({ altKey: true }))).toBe(true);
    expect(isShortcutBlocked(base({ shiftKey: true }))).toBe(true);
    expect(isShortcutBlocked(base({ repeat: true }))).toBe(true);
    expect(isShortcutBlocked(base({ isComposing: true }))).toBe(true);
  });
});

describe("isSidebarToggleBlocked", () => {
  it("allows Ctrl/Cmd+B on a plain page", () => {
    expect(isSidebarToggleBlocked(base({ ctrlKey: true }))).toBe(false);
    expect(isSidebarToggleBlocked(base({ metaKey: true }))).toBe(false);
  });

  it("blocks Ctrl/Cmd+B in editors, modals, and with other modifiers", () => {
    expect(isSidebarToggleBlocked(base({ editableTarget: true }))).toBe(true);
    expect(isSidebarToggleBlocked(base({ richTextTarget: true }))).toBe(true);
    expect(isSidebarToggleBlocked(base({ dialogOpen: true }))).toBe(true);
    expect(isSidebarToggleBlocked(base({ altKey: true }))).toBe(true);
    expect(isSidebarToggleBlocked(base({ shiftKey: true }))).toBe(true);
    expect(isSidebarToggleBlocked(base({ repeat: true }))).toBe(true);
    expect(isSidebarToggleBlocked(base({ isComposing: true }))).toBe(true);
  });
});
