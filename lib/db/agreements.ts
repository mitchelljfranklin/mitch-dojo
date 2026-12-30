import {
  Prisma,
  type StudentStatus,
} from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import type {
  ComplianceCellState,
  ComplianceStatusFilter,
} from "@/lib/schemas/compliance";

import { summarizeDocumentSignatures } from "./agreement-summary";

// Compliance documents: school-managed agreements (privacy notice, informed
// consent, safety expectations — or anything else a school adds). The count
// is not fixed: documents can be added, renamed (the title IS the display
// name), enabled/disabled, and deleted. Each document carries a version;
// editing creates a new version row (immutable history), signatures bind to
// the version they signed, and the compliance surface reports "re-sign
// required" when a document's version moves past a signature.

// Fresh/seeded documents start at version 0 so the school's first edit
// reads as version 1.
const INITIAL_VERSION = 0;

export type ActiveDocument = {
  id: string;
  title: string;
  bodyMarkdown: string;
  enabled: boolean;
  version: number;
  signatureCount: number;
  currentSignatureCount: number;
  staleSignatureCount: number;
};

// All documents in display order (creation order). `enabledOnly` trims to
// the ones the portal/compliance surfaces should show.
export async function listDocuments(
  enabledOnly = false,
): Promise<ActiveDocument[]> {
  const rows = await prisma.agreementDocument.findMany({
    where: enabledOnly ? { enabled: true } : undefined,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { signatures: { select: { version: true } } },
  });
  return rows.map((row) => {
    const summary = summarizeDocumentSignatures(
      row.version,
      row.signatures.map((signature) => signature.version),
    );
    return {
      id: row.id,
      title: row.title,
      bodyMarkdown: row.bodyMarkdown,
      enabled: row.enabled,
      version: row.version,
      signatureCount: summary.total,
      currentSignatureCount: summary.current,
      staleSignatureCount: summary.stale,
    };
  });
}

export async function getAgreementDocumentById(
  documentId: string,
): Promise<ActiveDocument | null> {
  const row = await prisma.agreementDocument.findUnique({
    where: { id: documentId },
    include: { signatures: { select: { version: true } } },
  });
  if (!row) return null;
  const summary = summarizeDocumentSignatures(
    row.version,
    row.signatures.map((signature) => signature.version),
  );
  return {
    id: row.id,
    title: row.title,
    bodyMarkdown: row.bodyMarkdown,
    enabled: row.enabled,
    version: row.version,
    signatureCount: summary.total,
    currentSignatureCount: summary.current,
    staleSignatureCount: summary.stale,
  };
}

export type DocumentVersionRow = {
  id: string;
  version: number;
  title: string;
  createdAt: Date;
  createdByName: string | null;
  signatureCount: number;
};

export async function listDocumentVersions(
  documentId: string,
): Promise<DocumentVersionRow[]> {
  const [rows, signatures] = await Promise.all([
    prisma.agreementVersion.findMany({
      where: { documentId },
      orderBy: { version: "desc" },
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.studentAgreement.findMany({
      where: { documentId },
      select: { version: true },
    }),
  ]);
  const countByVersion = new Map<number, number>();
  for (const signature of signatures) {
    countByVersion.set(
      signature.version,
      (countByVersion.get(signature.version) ?? 0) + 1,
    );
  }
  return rows.map((row) => ({
    id: row.id,
    version: row.version,
    title: row.title,
    createdAt: row.createdAt,
    createdByName: row.createdBy?.name ?? null,
    signatureCount: countByVersion.get(row.version) ?? 0,
  }));
}

// Creates a new document starting at version 0 (the provided title/body).
export async function createDocument(input: {
  title: string;
  bodyMarkdown: string;
  createdById: string | null;
}): Promise<{ id: string; version: number }> {
  const last = await prisma.agreementDocument.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const document = await prisma.agreementDocument.create({
    data: {
      title: input.title,
      bodyMarkdown: input.bodyMarkdown,
      version: INITIAL_VERSION,
      sortOrder: (last?.sortOrder ?? 0) + 1,
      createdById: input.createdById,
      versions: {
        create: {
          version: INITIAL_VERSION,
          title: input.title,
          bodyMarkdown: input.bodyMarkdown,
          createdById: input.createdById,
        },
      },
    },
    select: { id: true },
  });
  return { id: document.id, version: INITIAL_VERSION };
}

// Saves an edit as a NEW version (immutable history) — version = current+1,
// and a version-history row is written for it.
export async function createDocumentVersion(input: {
  documentId: string;
  title: string;
  bodyMarkdown: string;
  createdById: string | null;
}): Promise<number> {
  const MAX_ATTEMPTS = 3;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        // Lock the document row so concurrent publishes compute distinct
        // sequential version numbers instead of colliding on version N+1.
        await tx.$queryRaw`SELECT "id" FROM "agreement_documents" WHERE "id" = ${input.documentId} FOR UPDATE`;
        const document = await tx.agreementDocument.findUnique({
          where: { id: input.documentId },
          select: { version: true },
        });
        if (!document) {
          throw new Error("Document not found.");
        }
        const version = document.version + 1;
        await tx.agreementDocument.update({
          where: { id: input.documentId },
          data: {
            title: input.title,
            bodyMarkdown: input.bodyMarkdown,
            version,
          },
        });
        await tx.agreementVersion.create({
          data: {
            documentId: input.documentId,
            version,
            title: input.title,
            bodyMarkdown: input.bodyMarkdown,
            createdById: input.createdById,
          },
        });
        return version;
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.message === "Document not found.") {
        throw error;
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        continue;
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        throw new Error("Document not found.");
      }
      throw error;
    }
  }
  throw new Error("Could not publish a new document version.");
}

export type AgreementPdfSource = {
  title: string;
  bodyMarkdown: string;
  version: number;
  signature: {
    signedByName: string;
    signedAt: Date;
  } | null;
};

// Resolves the content a PDF download should show. When the student has
// signed, that is the immutable version they signed (even if the document has
// moved on since, which is surfaced separately as "re-sign required"), plus
// the signature details. Unsigned documents fall back to the current version
// with a blank signature block.
export async function getAgreementPdfSource(
  studentId: string,
  documentId: string,
  options?: { requireEnabled?: boolean },
): Promise<AgreementPdfSource | null> {
  const [document, signature] = await Promise.all([
    prisma.agreementDocument.findUnique({
      where: { id: documentId },
      select: {
        title: true,
        bodyMarkdown: true,
        version: true,
        enabled: true,
      },
    }),
    prisma.studentAgreement.findUnique({
      where: {
        studentId_documentId: { studentId, documentId },
      },
      select: {
        version: true,
        signedByName: true,
        signedAt: true,
      },
    }),
  ]);

  if (!document || (options?.requireEnabled && !document.enabled)) return null;
  if (!signature) {
    const { enabled: _enabled, ...content } = document;
    return { ...content, signature: null };
  }

  const signedVersion = await prisma.agreementVersion.findUnique({
    where: {
      documentId_version: {
        documentId,
        version: signature.version,
      },
    },
    select: { title: true, bodyMarkdown: true },
  });

  // Legacy documents seeded before version history have no v0 snapshot. If the
  // signed version is still current, the current content is what they signed;
  // once it has moved on, the signed text is unrecoverable. Do not label the
  // newer text with that signature — show it as an unsigned copy instead.
  if (!signedVersion && signature.version !== document.version) {
    const { enabled: _enabled, ...content } = document;
    return { ...content, signature: null };
  }

  return {
    title: signedVersion?.title ?? document.title,
    bodyMarkdown: signedVersion?.bodyMarkdown ?? document.bodyMarkdown,
    version: signature.version,
    signature: {
      signedByName: signature.signedByName,
      signedAt: signature.signedAt,
    },
  };
}

export async function setDocumentEnabled(
  documentId: string,
  enabled: boolean,
): Promise<void> {
  await prisma.agreementDocument.update({
    where: { id: documentId },
    data: { enabled },
  });
}

// Deleting a document removes its version history and signatures (cascade)
// — the compliance record for those signatures goes with it.
export async function deleteDocument(documentId: string): Promise<void> {
  await prisma.agreementDocument.delete({ where: { id: documentId } });
}

export type AgreementStatus = {
  documentId: string;
  title: string;
  bodyMarkdown: string;
  // The current version the student should be on.
  activeVersion: number;
  // Signed state against the current version.
  signed: boolean;
  signedAt: Date | null;
  signedByName: string | null;
  method: "PORTAL" | "STAFF" | null;
  signedVersion: number | null;
  // True when a signature exists but against an older version.
  reSignRequired: boolean;
};

export async function getStudentAgreementStatuses(
  studentId: string,
): Promise<AgreementStatus[]> {
  const [documents, signatures] = await Promise.all([
    listDocuments(true),
    prisma.studentAgreement.findMany({
      where: { studentId },
      orderBy: { signedAt: "desc" },
    }),
  ]);

  return documents.map((document) => {
    const signature = signatures.find((row) => row.documentId === document.id);
    const signed =
      Boolean(signature) && signature!.version === document.version;
    return {
      documentId: document.id,
      title: document.title,
      bodyMarkdown: document.bodyMarkdown,
      activeVersion: document.version,
      signed,
      signedAt: signature?.signedAt ?? null,
      signedByName: signature?.signedByName ?? null,
      method: signature?.method ?? null,
      signedVersion: signature?.version ?? null,
      reSignRequired: Boolean(signature) && !signed,
    };
  });
}

export async function getStudentAgreementSummary(studentId: string): Promise<{
  signedCount: number;
  total: number;
  reSignRequired: boolean;
}> {
  const statuses = await getStudentAgreementStatuses(studentId);
  return {
    signedCount: statuses.filter((status) => status.signed).length,
    total: statuses.length,
    reSignRequired: statuses.some((status) => status.reSignRequired),
  };
}

// True when any enabled document is unsigned or signed against an older
// version — used by the optional check-in gate. Reads only enabled document
// id/version pairs and this student's signatures for those documents (never
// the whole signature table), so it stays cheap for the public kiosk path.
export async function hasOutstandingAgreements(
  studentId: string,
): Promise<boolean> {
  const documents = await prisma.agreementDocument.findMany({
    where: { enabled: true },
    select: { id: true, version: true },
  });
  if (documents.length === 0) return false;

  const signatures = await prisma.studentAgreement.findMany({
    where: {
      studentId,
      documentId: { in: documents.map((document) => document.id) },
    },
    select: { documentId: true, version: true },
  });
  const currentSignatures = new Set(
    signatures
      .filter(
        (signature) =>
          documents.find((document) => document.id === signature.documentId)
            ?.version === signature.version,
      )
      .map((signature) => signature.documentId),
  );
  return documents.some((document) => !currentSignatures.has(document.id));
}

export type OutstandingAgreementDocument = {
  documentId: string;
  title: string;
  activeVersion: number;
  // True when a signature exists but against an older version.
  reSignRequired: boolean;
  signedAt: Date | null;
};

export type StudentOutstandingAgreements = {
  studentId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  guardianEmail: string | null;
  outstanding: OutstandingAgreementDocument[];
};

// School-wide outstanding-signature report: ACTIVE/TRIAL students who still
// owe at least one signature (unsigned or re-sign required) for an enabled
// document. Students with nothing outstanding are omitted.
export async function listOutstandingAgreements(): Promise<
  StudentOutstandingAgreements[]
> {
  const [documents, students] = await Promise.all([
    listDocuments(true),
    prisma.student.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        guardianEmail: true,
        agreements: {
          select: { documentId: true, version: true, signedAt: true },
        },
      },
    }),
  ]);

  const result: StudentOutstandingAgreements[] = [];
  for (const student of students) {
    const outstanding: OutstandingAgreementDocument[] = [];
    for (const document of documents) {
      const signature = student.agreements.find(
        (row) => row.documentId === document.id,
      );
      if (signature && signature.version === document.version) continue;
      outstanding.push({
        documentId: document.id,
        title: document.title,
        activeVersion: document.version,
        reSignRequired: Boolean(signature),
        signedAt: signature?.signedAt ?? null,
      });
    }
    if (outstanding.length === 0) continue;
    result.push({
      studentId: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      email: student.email,
      guardianEmail: student.guardianEmail,
      outstanding,
    });
  }
  return result;
}

export function agreementReminderDedupKey(
  studentId: string,
  documentId: string,
  version: number,
): string {
  return `agreement-reminder:${studentId}:${documentId}:${version}`;
}

// --------------- compliance matrix ---------------

export type ComplianceMatrixDocument = {
  id: string;
  title: string;
  version: number;
};

export type ComplianceMatrixCell = {
  documentId: string;
  state: ComplianceCellState;
  activeVersion: number;
  signedVersion: number | null;
  signedAt: Date | null;
  signedByName: string | null;
  method: "PORTAL" | "STAFF" | null;
};

export type ComplianceMatrixRow = {
  studentId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  guardianEmail: string | null;
  guardianName: string | null;
  status: StudentStatus;
  dateOfBirth: Date | null;
  locationIds: string[];
  locationNames: string[];
  primaryLocationName: string | null;
  cells: ComplianceMatrixCell[];
  signedCount: number;
  total: number;
  reSignCount: number;
  unsignedCount: number;
  fullyCompliant: boolean;
};

export type ComplianceMatrixStats = {
  totalStudents: number;
  compliantStudents: number;
  studentsWithOutstanding: number;
  reSignSignatures: number;
  unsignedSignatures: number;
};

export type ComplianceMatrix = {
  documents: ComplianceMatrixDocument[];
  rows: ComplianceMatrixRow[];
  stats: ComplianceMatrixStats;
};

// Student × enabled-document matrix for ACTIVE/TRIAL students, including
// fully compliant students so the whole roster is auditable in one place.
export async function listComplianceMatrix(): Promise<ComplianceMatrix> {
  const [documents, students] = await Promise.all([
    listDocuments(true),
    prisma.student.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        guardianName: true,
        guardianEmail: true,
        dateOfBirth: true,
        status: true,
        locations: {
          select: {
            isPrimary: true,
            location: { select: { id: true, name: true } },
          },
        },
        agreements: {
          select: {
            documentId: true,
            version: true,
            signedAt: true,
            signedByName: true,
            method: true,
          },
        },
      },
    }),
  ]);

  const matrixDocuments: ComplianceMatrixDocument[] = documents.map(
    (document) => ({
      id: document.id,
      title: document.title,
      version: document.version,
    }),
  );

  const rows: ComplianceMatrixRow[] = students.map((student) => {
    const cells: ComplianceMatrixCell[] = documents.map((document) => {
      const signature = student.agreements.find(
        (row) => row.documentId === document.id,
      );
      const state: ComplianceCellState = !signature
        ? "unsigned"
        : signature.version === document.version
          ? "signed"
          : "re_sign";
      return {
        documentId: document.id,
        state,
        activeVersion: document.version,
        signedVersion: signature?.version ?? null,
        signedAt: signature?.signedAt ?? null,
        signedByName: signature?.signedByName ?? null,
        method: signature?.method ?? null,
      };
    });
    const signedCount = cells.filter((cell) => cell.state === "signed").length;
    const reSignCount = cells.filter((cell) => cell.state === "re_sign").length;
    const unsignedCount = cells.filter(
      (cell) => cell.state === "unsigned",
    ).length;
    const locationNames = student.locations.map((link) => link.location.name);
    return {
      studentId: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      email: student.email,
      guardianEmail: student.guardianEmail,
      guardianName: student.guardianName,
      status: student.status,
      dateOfBirth: student.dateOfBirth,
      locationIds: student.locations.map((link) => link.location.id),
      locationNames,
      primaryLocationName:
        student.locations.find((link) => link.isPrimary)?.location.name ??
        locationNames[0] ??
        null,
      cells,
      signedCount,
      total: cells.length,
      reSignCount,
      unsignedCount,
      fullyCompliant: cells.length > 0 && signedCount === cells.length,
    };
  });

  const compliantStudents = rows.filter((row) => row.fullyCompliant).length;
  const stats: ComplianceMatrixStats = {
    totalStudents: rows.length,
    compliantStudents,
    studentsWithOutstanding: rows.length - compliantStudents,
    reSignSignatures: rows.reduce((sum, row) => sum + row.reSignCount, 0),
    unsignedSignatures: rows.reduce((sum, row) => sum + row.unsignedCount, 0),
  };

  return { documents: matrixDocuments, rows, stats };
}

export type ComplianceMatrixFilters = {
  query?: string;
  locationId?: string;
  documentId?: string;
  status?: ComplianceStatusFilter;
};

export function filterComplianceMatrix(
  matrix: ComplianceMatrix,
  filters: ComplianceMatrixFilters,
): ComplianceMatrix {
  const term = filters.query?.trim().toLowerCase() ?? "";
  const documentId = matrix.documents.some(
    (document) => document.id === filters.documentId,
  )
    ? filters.documentId
    : undefined;
  const status = filters.status ?? "all";
  const documents = documentId
    ? matrix.documents.filter((document) => document.id === documentId)
    : matrix.documents;

  const rows = matrix.rows.filter((row) => {
    if (filters.locationId && !row.locationIds.includes(filters.locationId)) {
      return false;
    }
    if (term) {
      const haystack = [
        row.firstName,
        row.lastName,
        row.email,
        row.guardianEmail,
        row.guardianName,
        ...row.locationNames,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    if (status === "all") return true;
    const focusedCell = documentId
      ? row.cells.find((cell) => cell.documentId === documentId)
      : undefined;
    if (documentId) {
      if (status === "outstanding") return focusedCell?.state !== "signed";
      if (status === "compliant") return focusedCell?.state === "signed";
      return focusedCell?.state === "re_sign";
    }
    if (status === "outstanding") return !row.fullyCompliant;
    if (status === "compliant") return row.fullyCompliant;
    return row.reSignCount > 0;
  });

  return { documents, rows, stats: matrix.stats };
}

// Records a signature (staff-recorded paper signing). Upsert semantics per
// (student, document) so re-recording overwrites the same version's row.
export async function recordStudentSignature(input: {
  studentId: string;
  documentId: string;
  signedAt: Date;
  signedByName: string;
  recordedById: string | null;
}): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "agreement_documents" WHERE "id" = ${input.documentId} FOR UPDATE`;
      const document = await tx.agreementDocument.findUnique({
        where: { id: input.documentId },
        select: { version: true },
      });
      if (!document) {
        throw new Error("Document not found.");
      }
      await tx.studentAgreement.upsert({
        where: {
          studentId_documentId: {
            studentId: input.studentId,
            documentId: input.documentId,
          },
        },
        update: {
          version: document.version,
          signedAt: input.signedAt,
          signedByName: input.signedByName,
          method: "STAFF",
          recordedById: input.recordedById,
        },
        create: {
          studentId: input.studentId,
          documentId: input.documentId,
          version: document.version,
          signedAt: input.signedAt,
          signedByName: input.signedByName,
          method: "STAFF",
          recordedById: input.recordedById,
        },
      });
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "Document not found.") {
      throw error;
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2025" || error.code === "P2003")
    ) {
      throw new Error("Document not found.");
    }
    throw error;
  }
}

export type PortalSignOutcome = "signed" | "unavailable" | "version_changed";

// Portal signing — same upsert, method PORTAL (the portal token identity
// authorises the write; no staff user involved). When expectedVersion is
// supplied the signature is only recorded if the document is still on that
// version, so a member never signs text that changed after they read it.
// Signing replaces the member's previous signature row for the document.
export async function signAgreementViaPortal(input: {
  studentId: string;
  documentId: string;
  signedByName: string;
  expectedVersion?: number;
}): Promise<PortalSignOutcome> {
  try {
    return await prisma.$transaction(async (tx) => {
      // Lock the document row so a concurrent publish (which updates the same
      // row) either commits first and makes the expected version stale, or
      // waits until this signature is recorded against the version that was
      // current.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "agreement_documents" WHERE "id" = ${input.documentId} FOR UPDATE
      `;
      if (locked.length === 0) {
        return "unavailable";
      }
      const document = await tx.agreementDocument.findUnique({
        where: { id: input.documentId },
        select: { version: true, enabled: true },
      });
      if (!document) {
        return "unavailable";
      }
      if (!document.enabled) {
        return "unavailable";
      }
      if (
        input.expectedVersion !== undefined &&
        document.version !== input.expectedVersion
      ) {
        return "version_changed";
      }
      await tx.studentAgreement.upsert({
        where: {
          studentId_documentId: {
            studentId: input.studentId,
            documentId: input.documentId,
          },
        },
        update: {
          version: document.version,
          signedAt: new Date(),
          signedByName: input.signedByName,
          method: "PORTAL",
          recordedById: null,
        },
        create: {
          studentId: input.studentId,
          documentId: input.documentId,
          version: document.version,
          signedAt: new Date(),
          signedByName: input.signedByName,
          method: "PORTAL",
        },
      });
      return "signed";
    });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2025" ||
        error.code === "P2003" ||
        error.code === "P2002")
    ) {
      return "unavailable";
    }
    throw error;
  }
}
