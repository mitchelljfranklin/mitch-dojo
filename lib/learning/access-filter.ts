export const LEARNING_ACCESS_FILTERS = [
  "all",
  "linked",
  "pending",
  "none",
  "disabled",
] as const;

export type LearningAccessFilter = (typeof LEARNING_ACCESS_FILTERS)[number];

export function parseLearningAccessFilter(
  value: string | string[] | undefined,
): LearningAccessFilter {
  const candidate = Array.isArray(value) ? value[0] : value;
  return LEARNING_ACCESS_FILTERS.includes(candidate as LearningAccessFilter)
    ? (candidate as LearningAccessFilter)
    : "all";
}

type AccessFilterRow = {
  accounts: { email: string; disabled: boolean }[];
  pendingInvite: { email: string } | null;
};

export function matchesLearningAccessFilter(
  row: AccessFilterRow,
  filter: LearningAccessFilter,
): boolean {
  if (filter === "all") return true;
  const hasAccount = row.accounts.length > 0;
  if (filter === "linked") return hasAccount;
  if (filter === "pending") return !hasAccount && Boolean(row.pendingInvite);
  if (filter === "none") return !hasAccount && !row.pendingInvite;
  return row.accounts.some((account) => account.disabled);
}

type SearchRow = AccessFilterRow & {
  firstName: string;
  lastName: string;
  email: string | null;
  guardianEmail: string | null;
  household: { name: string; contactEmail?: string | null } | null;
  pendingInvite: { email: string } | null;
};

export function matchesLearningAccessSearch(
  row: SearchRow,
  rawQuery: string,
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    row.firstName,
    row.lastName,
    `${row.firstName} ${row.lastName}`,
    row.email,
    row.guardianEmail,
    row.household?.name,
    row.household?.contactEmail,
    row.pendingInvite?.email,
    ...row.accounts.map((account) => account.email),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}
