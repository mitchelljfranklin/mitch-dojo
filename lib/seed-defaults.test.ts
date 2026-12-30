import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "../prisma/generated/prisma/client";
import {
  AGREEMENT_TEMPLATES_SEED_MARKER,
  DEFAULT_LOCATION_NAME,
  DEFAULT_LOCATION_SEED_MARKER,
  SEEDED_AGREEMENT_TEMPLATES,
  SEED_BOOTSTRAP_COMPLETED_MARKER,
  SEED_BOOTSTRAP_STARTED_MARKER,
  beginSeedBootstrap,
  completeSeedBootstrap,
  seedAgreementTemplates,
  seedDefaultLocation,
} from "./seed-defaults";

type SeedState = {
  settings: Map<string, unknown>;
  locations: { id: string; name: string }[];
  documents: { id: string; title: string }[];
  users: number;
  students: number;
};

function createMockPrisma(state: SeedState): PrismaClient {
  const prisma = {
    appSetting: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
        state.settings.has(where.key) ? { key: where.key } : null,
      ),
      upsert: vi.fn(
        async ({
          where,
          create,
        }: {
          where: { key: string };
          create: { key: string; value: unknown };
        }) => {
          if (!state.settings.has(where.key)) {
            state.settings.set(where.key, create.value);
          }
          return { key: where.key };
        },
      ),
    },
    location: {
      count: vi.fn(async () => state.locations.length),
      findUnique: vi.fn(
        async ({ where }: { where: { name: string } }) =>
          state.locations.find((row) => row.name === where.name) ?? null,
      ),
      findFirst: vi.fn(async () => state.locations[0] ?? null),
      create: vi.fn(async ({ data }: { data: { name: string } }) => {
        if (state.locations.some((row) => row.name === data.name)) {
          throw new Error("Unique constraint failed");
        }
        const created = {
          id: `loc-${state.locations.length + 1}`,
          name: data.name,
        };
        state.locations.push(created);
        return created;
      }),
    },
    agreementDocument: {
      count: vi.fn(async () => state.documents.length),
      create: vi.fn(async ({ data }: { data: { title: string } }) => {
        const created = {
          id: `doc-${state.documents.length + 1}`,
          title: data.title,
        };
        state.documents.push(created);
        return created;
      }),
    },
    user: { count: vi.fn(async () => state.users) },
    student: { count: vi.fn(async () => state.students) },
    $transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback(prisma),
    ),
  };
  return prisma as unknown as PrismaClient;
}

function emptyState(overrides: Partial<SeedState> = {}): SeedState {
  return {
    settings: new Map(),
    locations: [],
    documents: [],
    users: 0,
    students: 0,
    ...overrides,
  };
}

describe("idempotent first-run seed defaults", () => {
  it("seeds the location and agreement starters once, then respects renames and deletes", async () => {
    const state = emptyState();
    const prisma = createMockPrisma(state);

    const allowCreateDefaults = await beginSeedBootstrap(prisma);
    expect(allowCreateDefaults).toBe(true);
    await seedDefaultLocation(prisma, { allowCreateDefaults });
    await seedAgreementTemplates(prisma, { allowCreateDefaults });
    await completeSeedBootstrap(prisma);

    expect(state.locations.map((row) => row.name)).toEqual([
      DEFAULT_LOCATION_NAME,
    ]);
    expect(state.documents.map((row) => row.title)).toEqual(
      SEEDED_AGREEMENT_TEMPLATES.map((template) => template.title),
    );
    expect(state.settings.has(DEFAULT_LOCATION_SEED_MARKER)).toBe(true);
    expect(state.settings.has(AGREEMENT_TEMPLATES_SEED_MARKER)).toBe(true);
    expect(state.settings.has(SEED_BOOTSTRAP_COMPLETED_MARKER)).toBe(true);

    // The school renames the default location, renames one starter and
    // deletes another; a re-seed must not add a new Main Dojo or templates.
    state.locations[0]!.name = "HQ Dojo";
    state.documents[0]!.title = "Our privacy policy";
    state.documents.splice(1, 1);
    const allowReseedDefaults = await beginSeedBootstrap(prisma);
    expect(allowReseedDefaults).toBe(false);
    await seedDefaultLocation(prisma, {
      allowCreateDefaults: allowReseedDefaults,
    });
    await seedAgreementTemplates(prisma, {
      allowCreateDefaults: allowReseedDefaults,
    });
    await completeSeedBootstrap(prisma);

    expect(state.locations).toHaveLength(1);
    expect(state.locations[0]!.name).toBe("HQ Dojo");
    expect(state.documents.map((row) => row.title)).toEqual([
      "Our privacy policy",
      SEEDED_AGREEMENT_TEMPLATES[2].title,
    ]);
  });

  it("marks already-customised legacy databases without resurrecting defaults", async () => {
    const state = emptyState({
      locations: [{ id: "loc-existing", name: "Renamed Dojo" }],
      documents: [{ id: "doc-existing", title: "School policy" }],
      users: 1,
    });
    const prisma = createMockPrisma(state);

    const allowCreateDefaults = await beginSeedBootstrap(prisma);
    expect(allowCreateDefaults).toBe(false);
    await seedDefaultLocation(prisma, { allowCreateDefaults });
    await seedAgreementTemplates(prisma, { allowCreateDefaults });

    expect(state.locations).toEqual([
      { id: "loc-existing", name: "Renamed Dojo" },
    ]);
    expect(state.documents).toEqual([
      { id: "doc-existing", title: "School policy" },
    ]);
    expect(state.settings.has(DEFAULT_LOCATION_SEED_MARKER)).toBe(true);
    expect(state.settings.has(AGREEMENT_TEMPLATES_SEED_MARKER)).toBe(true);
  });

  it("resumes a partial first bootstrap after roles/settings or halfway through defaults", async () => {
    // Crash after system roles/settings were written: no domain rows yet, only
    // the bootstrap-started marker.
    const afterRolesState = emptyState({
      settings: new Map([
        [SEED_BOOTSTRAP_STARTED_MARKER, { initialized: true }],
      ]),
    });
    const afterRolesPrisma = createMockPrisma(afterRolesState);
    const allowAfterRoles = await beginSeedBootstrap(afterRolesPrisma);
    expect(allowAfterRoles).toBe(true);
    await seedDefaultLocation(afterRolesPrisma, {
      allowCreateDefaults: allowAfterRoles,
    });
    await seedAgreementTemplates(afterRolesPrisma, {
      allowCreateDefaults: allowAfterRoles,
    });
    expect(afterRolesState.locations).toHaveLength(1);
    expect(afterRolesState.documents).toHaveLength(3);

    // Crash after the location transaction committed: location + its marker
    // exist, agreements do not; resuming still creates the agreement starters.
    const halfwayState = emptyState({
      settings: new Map([
        [SEED_BOOTSTRAP_STARTED_MARKER, { initialized: true }],
        [DEFAULT_LOCATION_SEED_MARKER, { initialized: true }],
      ]),
      locations: [{ id: "loc-1", name: DEFAULT_LOCATION_NAME }],
    });
    const halfwayPrisma = createMockPrisma(halfwayState);
    const allowHalfway = await beginSeedBootstrap(halfwayPrisma);
    expect(allowHalfway).toBe(true);
    await seedDefaultLocation(halfwayPrisma, {
      allowCreateDefaults: allowHalfway,
    });
    await seedAgreementTemplates(halfwayPrisma, {
      allowCreateDefaults: allowHalfway,
    });
    expect(halfwayState.locations).toHaveLength(1);
    expect(halfwayState.documents).toHaveLength(3);
  });

  it("keeps location and marker creation atomic when the transaction fails", async () => {
    const state = emptyState();
    const prisma = createMockPrisma(state);
    vi.mocked(prisma.$transaction).mockImplementationOnce(async () => {
      throw new Error("crash during default location transaction");
    });

    await expect(
      seedDefaultLocation(prisma, { allowCreateDefaults: true }),
    ).rejects.toThrow("crash during default location transaction");
    expect(state.locations).toHaveLength(0);
    expect(state.settings.has(DEFAULT_LOCATION_SEED_MARKER)).toBe(false);
  });
});
