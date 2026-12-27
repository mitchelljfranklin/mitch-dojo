export function incidentStatusTintClass(status: "OPEN" | "CLOSED"): string {
  return status === "OPEN"
    ? "bg-warning/10 text-warning-text"
    : "bg-muted text-muted-foreground";
}
