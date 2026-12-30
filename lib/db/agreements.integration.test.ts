import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  createDocument,
  createDocumentVersion,
  getAgreementPdfSource,
  getStudentAgreementStatuses,
  getStudentAgreementSummary,
  hasOutstandingAgreements,
  listComplianceMatrix,
  listDocuments,
  listOutstandingAgreements,
  recordStudentSignature,
  setDocumentEnabled,
  signAgreementViaPortal,
} from "@/lib/db/agreements";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";

// Integration suite: requires TEST_DATABASE_URL (see vitest.setup.ts).
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let disciplineId: string;
let studentId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Agreements Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 70,
  });
  locationId = location.id;
  const discipline = await createDiscipline(`Agreements Karate ${suffix}`);
  disciplineId = discipline.id;
  // Starter agreement documents are normally created by the seed; create them
  // idempotently so this suite is self-contained on a freshly migrated DB.
  const starterTemplates = [
    {
      title: "Privacy information notice",
      bodyMarkdown: "# Privacy information notice\n\nStarter privacy notice.",
    },
    {
      title: "Informed consent \u2014 contact sport",
      bodyMarkdown: "# Informed consent\n\nStarter informed consent.",
    },
    {
      title: "Safety, respect & discipline expectations",
      bodyMarkdown: "# Safety and expectations\n\nStarter expectations.",
    },
  ];
  for (const template of starterTemplates) {
    const existing = await prisma.agreementDocument.findFirst({
      where: { title: template.title },
      select: { id: true },
    });
    if (!existing) {
      await createDocument({
        title: template.title,
        bodyMarkdown: template.bodyMarkdown,
        createdById: null,
      });
    }
  }
  studentId = await createStudent({
    firstName: "Agreement",
    lastName: `Kid${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    notes: null,
    status: "ACTIVE",
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [disciplineId],
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  // The versioning tests created documents with the suffix — remove them
  // (their signature rows cascade) so other runs stay clean.
  await prisma.agreementDocument.deleteMany({
    where: { title: { contains: suffix } },
  });
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await deleteLocation(locationId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("agreements", () => {
  it("seeds the three starter documents, enabled", async () => {
    const statuses = await getStudentAgreementStatuses(studentId);
    // The test DB accumulates documents and version bumps across runs —
    // assert on the seeded starters' presence only (the v0 property is
    // covered by the add-document test).
    const starterTitles = [
      "Privacy information notice",
      "Informed consent \u2014 contact sport",
      "Safety, respect & discipline expectations",
    ];
    const starters = statuses.filter((status) =>
      starterTitles.includes(status.title),
    );
    expect(starters).toHaveLength(3);
    expect(starters.every((status) => !status.signed)).toBe(true);
  });

  it("includes every active/trial student in the compliance matrix", async () => {
    const matrix = await listComplianceMatrix();
    const row = matrix.rows.find((item) => item.studentId === studentId);
    const documents = await listDocuments(true);
    expect(row).toBeDefined();
    expect(row?.total).toBe(documents.length);
    expect(matrix.stats.totalStudents).toBeGreaterThanOrEqual(1);
  });

  it("adds a new document at version 0 and hides disabled ones", async () => {
    const created = await createDocument({
      title: `Code of conduct ${suffix}`,
      bodyMarkdown: "Be excellent to each other.",
      createdById: null,
    });
    expect(created.version).toBe(0);

    let statuses = await getStudentAgreementStatuses(studentId);
    const mine = statuses.find((status) =>
      status.title.includes(`Code of conduct ${suffix}`),
    );
    expect(mine).toBeDefined();
    expect(mine!.activeVersion).toBe(0);

    // Disabling hides it from the compliance surface
    await setDocumentEnabled(created.id, false);
    statuses = await getStudentAgreementStatuses(studentId);
    expect(
      statuses.find((status) => status.documentId === created.id),
    ).toBeUndefined();
    await setDocumentEnabled(created.id, true);
  });

  it("records a staff signature against the current version", async () => {
    const statuses = await getStudentAgreementStatuses(studentId);
    const privacy = statuses.find((status) =>
      status.title.includes("Privacy"),
    )!;
    await recordStudentSignature({
      studentId,
      documentId: privacy.documentId,
      signedAt: new Date(),
      signedByName: "Guardian Test",
      recordedById: null,
    });

    const after = await getStudentAgreementStatuses(studentId);
    const privacyAfter = after.find((status) =>
      status.title.includes("Privacy"),
    )!;
    expect(privacyAfter.signed).toBe(true);
    expect(privacyAfter.method).toBe("STAFF");
    expect(privacyAfter.signedVersion).toBe(privacyAfter.activeVersion);

    const summary = await getStudentAgreementSummary(studentId);
    expect(summary.signedCount).toBe(1);
    expect(summary.total).toBeGreaterThanOrEqual(3);
  });

  it("records a portal signature with the typed signer name", async () => {
    const statuses = await getStudentAgreementStatuses(studentId);
    const consent = statuses.find((status) =>
      status.title.includes("Informed consent"),
    )!;
    await signAgreementViaPortal({
      studentId,
      documentId: consent.documentId,
      signedByName: "Portal Signer",
    });

    const after = await getStudentAgreementStatuses(studentId);
    const consentAfter = after.find((status) =>
      status.title.includes("Informed consent"),
    )!;
    expect(consentAfter.signed).toBe(true);
    expect(consentAfter.method).toBe("PORTAL");
    expect(consentAfter.signedByName).toBe("Portal Signer");
  });

  it("refuses a portal signature pinned to a stale version", async () => {
    const scratch = await createDocument({
      title: `Pinned version ${suffix}`,
      bodyMarkdown: "Version zero.",
      createdById: null,
    });
    try {
      const signed = await signAgreementViaPortal({
        studentId,
        documentId: scratch.id,
        signedByName: "Pinned Signer",
        expectedVersion: 0,
      });
      expect(signed).toBe("signed");

      await createDocumentVersion({
        documentId: scratch.id,
        title: `Pinned version ${suffix}`,
        bodyMarkdown: "Version one.",
        createdById: null,
      });
      const stale = await signAgreementViaPortal({
        studentId,
        documentId: scratch.id,
        signedByName: "Stale Signer",
        expectedVersion: 0,
      });
      expect(stale).toBe("version_changed");

      const statuses = await getStudentAgreementStatuses(studentId);
      const status = statuses.find((row) => row.documentId === scratch.id)!;
      expect(status.reSignRequired).toBe(true);
      expect(status.signedVersion).toBe(0);
      expect(status.signedByName).toBe("Pinned Signer");
    } finally {
      await prisma.agreementDocument
        .delete({ where: { id: scratch.id } })
        .catch(() => undefined);
    }
  });

  it("serialises concurrent document publishes into distinct versions", async () => {
    const scratch = await createDocument({
      title: `Concurrent publish ${suffix}`,
      bodyMarkdown: "Version zero.",
      createdById: null,
    });
    try {
      const versions = await Promise.all([
        createDocumentVersion({
          documentId: scratch.id,
          title: `Concurrent publish A ${suffix}`,
          bodyMarkdown: "First concurrent edit.",
          createdById: null,
        }),
        createDocumentVersion({
          documentId: scratch.id,
          title: `Concurrent publish B ${suffix}`,
          bodyMarkdown: "Second concurrent edit.",
          createdById: null,
        }),
      ]);
      expect(versions.sort((a, b) => a - b)).toEqual([1, 2]);
      const stored = await prisma.agreementDocument.findUniqueOrThrow({
        where: { id: scratch.id },
        select: { version: true, _count: { select: { versions: true } } },
      });
      expect(stored.version).toBe(2);
      expect(stored._count.versions).toBe(3);
    } finally {
      await prisma.agreementDocument
        .delete({ where: { id: scratch.id } })
        .catch(() => undefined);
    }

    await expect(
      createDocumentVersion({
        documentId: "missing-document",
        title: "Gone",
        bodyMarkdown: "Body",
        createdById: null,
      }),
    ).rejects.toThrow("Document not found.");
  });

  it("returns unavailable instead of throwing for a deleted document signature", async () => {
    const scratch = await createDocument({
      title: `Deleted sign ${suffix}`,
      bodyMarkdown: "Body.",
      createdById: null,
    });
    await prisma.agreementDocument.delete({ where: { id: scratch.id } });
    const outcome = await signAgreementViaPortal({
      studentId,
      documentId: scratch.id,
      signedByName: "Late Signer",
      expectedVersion: 0,
    });
    expect(outcome).toBe("unavailable");
  });

  it("reports re-sign required when the version moves past a signature", async () => {
    // Use a scratch document — mutating the seeded docs would drift them
    // across runs.
    const scratch = await createDocument({
      title: `Re-sign scratch ${suffix}`,
      bodyMarkdown: "Original body.",
      createdById: null,
    });
    await recordStudentSignature({
      studentId,
      documentId: scratch.id,
      signedAt: new Date(),
      signedByName: "Paper Signer",
      recordedById: null,
    });

    // Editing bumps the version by exactly one (v0 → v1).
    const newVersion = await createDocumentVersion({
      documentId: scratch.id,
      title: `Re-sign scratch ${suffix}`,
      bodyMarkdown: "Updated body.",
      createdById: null,
    });
    expect(newVersion).toBe(1);

    const after = await getStudentAgreementStatuses(studentId);
    const scratchAfter = after.find((status) =>
      status.title.includes(`Re-sign scratch ${suffix}`),
    )!;
    expect(scratchAfter.signed).toBe(false);
    expect(scratchAfter.reSignRequired).toBe(true);
    expect(scratchAfter.signedVersion!).toBeLessThan(
      scratchAfter.activeVersion,
    );

    const summary = await getStudentAgreementSummary(studentId);
    expect(summary.reSignRequired).toBe(true);

    const documents = await listDocuments();
    const scratchDocument = documents.find(
      (document) => document.id === scratch.id,
    )!;
    expect(scratchDocument.signatureCount).toBe(1);
    expect(scratchDocument.currentSignatureCount).toBe(0);
    expect(scratchDocument.staleSignatureCount).toBe(1);
  });

  it("renders a signed PDF from the version the member signed", async () => {
    const originalTitle = `Signed PDF ${suffix}`;
    const scratch = await createDocument({
      title: originalTitle,
      bodyMarkdown: "Signed body.",
      createdById: null,
    });
    await recordStudentSignature({
      studentId,
      documentId: scratch.id,
      signedAt: new Date("2026-10-21T10:30:00Z"),
      signedByName: "Tutor Legal",
      recordedById: null,
    });
    await createDocumentVersion({
      documentId: scratch.id,
      title: `Signed PDF updated ${suffix}`,
      bodyMarkdown: "Body after the signature.",
      createdById: null,
    });

    const signed = await getAgreementPdfSource(studentId, scratch.id);
    expect(signed).not.toBeNull();
    expect(signed!.title).toBe(originalTitle);
    expect(signed!.bodyMarkdown).toBe("Signed body.");
    expect(signed!.version).toBe(0);
    expect(signed!.signature).toEqual({
      signedByName: "Tutor Legal",
      signedAt: new Date("2026-10-21T10:30:00Z"),
    });

    const unsigned = await createDocument({
      title: `Unsigned PDF ${suffix}`,
      bodyMarkdown: "Current body.",
      createdById: null,
    });
    const draft = await getAgreementPdfSource(studentId, unsigned.id);
    expect(draft!.bodyMarkdown).toBe("Current body.");
    expect(draft!.version).toBe(0);
    expect(draft!.signature).toBeNull();

    expect(
      await getAgreementPdfSource(studentId, "missing-document"),
    ).toBeNull();

    await setDocumentEnabled(unsigned.id, false);
    expect(
      await getAgreementPdfSource(studentId, unsigned.id, {
        requireEnabled: true,
      }),
    ).toBeNull();
    expect(await getAgreementPdfSource(studentId, unsigned.id)).not.toBeNull();
    await setDocumentEnabled(unsigned.id, true);
  });

  it("does not attach a legacy signature to text it did not cover", async () => {
    // Seeded documents predate version snapshots; this reproduces one.
    const legacy = await prisma.agreementDocument.create({
      data: {
        title: `Legacy PDF ${suffix}`,
        bodyMarkdown: "Legacy signed body.",
        version: 0,
        sortOrder: 999,
      },
      select: { id: true },
    });

    try {
      await recordStudentSignature({
        studentId,
        documentId: legacy.id,
        signedAt: new Date("2026-10-21T10:30:00Z"),
        signedByName: "Legacy Signer",
        recordedById: null,
      });

      const signedCurrent = await getAgreementPdfSource(studentId, legacy.id);
      expect(signedCurrent!.bodyMarkdown).toBe("Legacy signed body.");
      expect(signedCurrent!.signature?.signedByName).toBe("Legacy Signer");

      await createDocumentVersion({
        documentId: legacy.id,
        title: `Legacy PDF ${suffix}`,
        bodyMarkdown: "Legacy edited body.",
        createdById: null,
      });

      const afterEdit = await getAgreementPdfSource(studentId, legacy.id);
      expect(afterEdit!.version).toBe(1);
      expect(afterEdit!.bodyMarkdown).toBe("Legacy edited body.");
      expect(afterEdit!.signature).toBeNull();
    } finally {
      await prisma.agreementDocument.delete({ where: { id: legacy.id } });
    }
  });
});

describe.skipIf(!hasTestDatabase)("outstanding agreements", () => {
  it("lists students with signatures to chase, then clears them", async () => {
    const chaseId = await createStudent({
      firstName: "Chase",
      lastName: `Me${suffix}`,
      email: null,
      phone: null,
      dateOfBirth: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      guardianName: null,
      guardianEmail: null,
      guardianPhone: null,
      guardianRelationship: null,
      medicalMedications: null,
      medicalConditions: null,
      medicalInjuries: null,
      addressLine: null,
      city: null,
      state: null,
      postcode: null,
      country: null,
      notes: null,
      status: "ACTIVE",
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [],
    });
    try {
      const enabled = await listDocuments(true);
      expect(enabled.length).toBeGreaterThan(0);

      const report = await listOutstandingAgreements();
      const mine = report.find((row) => row.studentId === chaseId);
      expect(mine).toBeDefined();
      expect(mine!.outstanding).toHaveLength(enabled.length);
      expect(await hasOutstandingAgreements(chaseId)).toBe(true);

      for (const document of enabled) {
        await recordStudentSignature({
          studentId: chaseId,
          documentId: document.id,
          signedAt: new Date(),
          signedByName: "Chase Me",
          recordedById: null,
        });
      }

      const after = await listOutstandingAgreements();
      expect(after.find((row) => row.studentId === chaseId)).toBeUndefined();
      expect(await hasOutstandingAgreements(chaseId)).toBe(false);
    } finally {
      await deleteStudent(chaseId).catch(() => undefined);
    }
  });
});
