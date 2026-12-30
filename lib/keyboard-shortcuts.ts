export type ShortcutTargetState = {
  editableTarget: boolean;
  richTextTarget: boolean;
  dialogOpen: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  isComposing: boolean;
};

// Single-key global shortcuts (S/C/P/I) and the "?" help shortcut must never
// steal keystrokes from editable surfaces, open dialogs/sheets, or modified /
// repeated key presses.
export function isShortcutBlocked(state: ShortcutTargetState): boolean {
  if (
    state.editableTarget ||
    state.dialogOpen ||
    state.ctrlKey ||
    state.metaKey ||
    state.altKey ||
    state.shiftKey ||
    state.repeat ||
    state.isComposing
  ) {
    return true;
  }
  return false;
}

export function isSidebarToggleBlocked(
  state: Pick<
    ShortcutTargetState,
    | "editableTarget"
    | "richTextTarget"
    | "dialogOpen"
    | "altKey"
    | "shiftKey"
    | "repeat"
    | "isComposing"
  >,
): boolean {
  return (
    state.editableTarget ||
    state.richTextTarget ||
    state.dialogOpen ||
    state.altKey ||
    state.shiftKey ||
    state.repeat ||
    state.isComposing
  );
}

export function isRichTextTarget(target: EventTarget | null): boolean {
  if (typeof document !== "undefined" && document.designMode === "on") {
    return true;
  }
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(
    target.closest(
      '[contenteditable="true"], [contenteditable=""], [role="textbox"]',
    ),
  );
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (typeof document !== "undefined" && document.designMode === "on") {
    return true;
  }
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="combobox"], [role="searchbox"]',
    ),
  );
}

export function hasOpenModal(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.querySelector('[role="dialog"], [role="alertdialog"]'),
  );
}
