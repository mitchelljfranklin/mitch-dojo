export function pruneInvoiceSelection(
  selected: ReadonlySet<string>,
  selectableIds: readonly string[],
): Set<string> {
  const allowed = new Set(selectableIds);
  const next = new Set<string>();
  for (const id of selected) {
    if (allowed.has(id)) next.add(id);
  }
  return next.size === selected.size ? new Set(selected) : next;
}

export function toggleInvoiceSelection(
  selected: ReadonlySet<string>,
  selectableIds: readonly string[],
  id: string,
  checked: boolean,
): Set<string> {
  const next = pruneInvoiceSelection(selected, selectableIds);
  if (checked) {
    if (selectableIds.includes(id)) next.add(id);
  } else {
    next.delete(id);
  }
  return next;
}
