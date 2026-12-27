export function invoiceStatusTintClass(
  status: string,
  isOverdue: boolean,
): string {
  if (status === "OPEN" && isOverdue) {
    return "bg-warning/10 text-warning-text";
  }
  if (status === "PAID") {
    return "bg-success/10 text-success-text";
  }
  if (status === "VOID") {
    return "bg-muted text-muted-foreground";
  }
  return "bg-[var(--info)]/10 text-info-text";
}
