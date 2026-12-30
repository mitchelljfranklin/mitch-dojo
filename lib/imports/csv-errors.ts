export type ImportValidationIssue = {
  path?: readonly PropertyKey[];
  code?: string;
};

export type AttendanceImportIssueKey =
  "dateRequired" | "dateInvalid" | "courseRequired" | "invalidValue";

export type BeltHistoryImportIssueKey =
  "beltRequired" | "dateRequired" | "dateInvalid" | "invalidValue";

export type StudentImportIssueKey =
  | "firstNameRequired"
  | "lastNameRequired"
  | "emailInvalid"
  | "dateInvalid"
  | "locationRequired"
  | "primaryRequired"
  | "primaryMismatch"
  | "disciplineRequired"
  | "invalid";

export function attendanceImportIssueKey(
  issue: ImportValidationIssue | undefined,
): AttendanceImportIssueKey {
  const field = issue?.path?.[0];
  if (field === "date") {
    return issue?.code === "custom" ? "dateInvalid" : "dateRequired";
  }
  if (field === "course") return "courseRequired";
  return "invalidValue";
}

export function beltHistoryImportIssueKey(
  issue: ImportValidationIssue | undefined,
): BeltHistoryImportIssueKey {
  const field = issue?.path?.[0];
  if (field === "belt") return "beltRequired";
  if (field === "awardedAt") {
    return issue?.code === "custom" ? "dateInvalid" : "dateRequired";
  }
  return "invalidValue";
}

export function studentImportIssueKey(
  issue: ImportValidationIssue | undefined,
): StudentImportIssueKey {
  switch (issue?.path?.[0]) {
    case "firstName":
      return "firstNameRequired";
    case "lastName":
      return "lastNameRequired";
    case "email":
    case "guardianEmail":
      return "emailInvalid";
    case "dateOfBirth":
      return "dateInvalid";
    case "locationIds":
      return "locationRequired";
    case "primaryLocationId":
      return issue?.code === "custom" ? "primaryMismatch" : "primaryRequired";
    case "disciplineIds":
      return "disciplineRequired";
    default:
      return "invalid";
  }
}
