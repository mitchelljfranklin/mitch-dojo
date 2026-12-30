export type MissingContactField = "email" | "phone";

export type PortalChecklistItem =
  | {
      kind: "agreements";
      pendingCount: number;
      updatedCount: number;
    }
  | {
      kind: "balance";
      outstandingCents: number;
      overdueCount: number;
    }
  | {
      kind: "contact";
      missing: MissingContactField[];
    };

function isBlank(value: string | null | undefined): boolean {
  return !value || value.trim().length === 0;
}

// The portal keeps members reachable: a missing email or phone is flagged on
// the home checklist and links to the contact details form. Guardian contact
// details count for guardian-only minors.
export function getMissingContactFields(contact: {
  email: string | null;
  phone: string | null;
  guardianEmail?: string | null;
  guardianPhone?: string | null;
}): MissingContactField[] {
  const missing: MissingContactField[] = [];
  if (isBlank(contact.email) && isBlank(contact.guardianEmail)) {
    missing.push("email");
  }
  if (isBlank(contact.phone) && isBlank(contact.guardianPhone)) {
    missing.push("phone");
  }
  return missing;
}

export function buildPortalChecklist(input: {
  agreementStatuses: Array<{ signed: boolean; reSignRequired: boolean }>;
  outstandingCents: number;
  overdueCount: number;
  contact: {
    email: string | null;
    phone: string | null;
    guardianEmail?: string | null;
    guardianPhone?: string | null;
  };
}): PortalChecklistItem[] {
  const items: PortalChecklistItem[] = [];
  const pendingCount = input.agreementStatuses.filter(
    (status) => !status.signed,
  ).length;
  if (pendingCount > 0) {
    const updatedCount = input.agreementStatuses.filter(
      (status) => status.reSignRequired,
    ).length;
    items.push({ kind: "agreements", pendingCount, updatedCount });
  }
  if (input.outstandingCents > 0) {
    items.push({
      kind: "balance",
      outstandingCents: input.outstandingCents,
      overdueCount: input.overdueCount,
    });
  }
  const missing = getMissingContactFields(input.contact);
  if (missing.length > 0) {
    items.push({ kind: "contact", missing });
  }
  return items;
}

export function countOverdueInvoices(
  rows: Array<{
    status: string;
    dueDate: Date;
    totalCents: number;
    paidCents: number;
  }>,
  todayUtc: Date,
): number {
  return rows.filter(
    (invoice) =>
      invoice.status === "OPEN" &&
      invoice.totalCents - invoice.paidCents > 0 &&
      invoice.dueDate.getTime() < todayUtc.getTime(),
  ).length;
}
