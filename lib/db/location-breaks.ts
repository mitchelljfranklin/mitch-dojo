import { type Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { type CalendarBreakInput } from "@/lib/schemas/location-break";

// Calendar breaks close a location (or every location) for a date range.
// Sessions inside the window are cancelled — never deleted — and linked back to
// the break so editing or removing the break restores exactly the sessions it
// cancelled. Manual cancellations are never touched: only rows with
// status SCHEDULED are cancelled, and only rows linked to a break are restored.

export type CalendarBreakRecord = {
  id: string;
  name: string;
  locationId: string | null;
  locationName: string | null;
  startDate: Date;
  endDate: Date;
  notes: string | null;
  cancelledSessionCount: number;
};

type BreakWindow = {
  id: string;
  locationId: string | null;
  startDate: Date;
  endDate: Date;
};

type SessionRef = {
  id: string;
  locationId: string;
  date: Date;
};

function utcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function coversDate(
  window: BreakWindow,
  locationId: string,
  date: Date,
): boolean {
  if (window.locationId !== null && window.locationId !== locationId) {
    return false;
  }
  return (
    date.getTime() >= window.startDate.getTime() &&
    date.getTime() <= window.endDate.getTime()
  );
}

function findCoveringBreak(
  session: SessionRef,
  windows: BreakWindow[],
): BreakWindow | undefined {
  return windows.find((window) =>
    coversDate(window, session.locationId, session.date),
  );
}

// Restores sessions a break cancelled that no longer fall inside any break
// window, and hands still-covered sessions to the break that now covers them.
async function reconcileCancelledSessions(
  tx: Prisma.TransactionClient,
  breakId: string,
  windows: BreakWindow[],
): Promise<void> {
  const cancelled = await tx.classSession.findMany({
    where: { cancelledByBreakId: breakId },
    select: { id: true, locationId: true, date: true },
  });
  if (cancelled.length === 0) return;

  const restoreIds: string[] = [];
  const relinkByBreak = new Map<string, string[]>();

  for (const session of cancelled) {
    const covering = findCoveringBreak(session, windows);
    if (!covering) {
      restoreIds.push(session.id);
      continue;
    }
    if (covering.id !== breakId) {
      const ids = relinkByBreak.get(covering.id) ?? [];
      ids.push(session.id);
      relinkByBreak.set(covering.id, ids);
    }
  }

  if (restoreIds.length > 0) {
    await tx.classSession.updateMany({
      where: { id: { in: restoreIds } },
      data: {
        status: "SCHEDULED",
        cancelledAt: null,
        cancelledByBreakId: null,
      },
    });
  }

  for (const [targetBreakId, ids] of relinkByBreak) {
    await tx.classSession.updateMany({
      where: { id: { in: ids } },
      data: { cancelledByBreakId: targetBreakId },
    });
  }
}

async function applyBreakToSessions(
  tx: Prisma.TransactionClient,
  breakId: string,
): Promise<void> {
  const calendarBreak = await tx.calendarBreak.findUniqueOrThrow({
    where: { id: breakId },
  });
  const windows = await tx.calendarBreak.findMany({
    select: { id: true, locationId: true, startDate: true, endDate: true },
  });

  const scheduled = await tx.classSession.findMany({
    where: {
      status: "SCHEDULED",
      date: { gte: calendarBreak.startDate, lte: calendarBreak.endDate },
      ...(calendarBreak.locationId
        ? { locationId: calendarBreak.locationId }
        : {}),
    },
    select: { id: true },
  });

  if (scheduled.length > 0) {
    await tx.classSession.updateMany({
      where: { id: { in: scheduled.map((session) => session.id) } },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledByBreakId: breakId,
      },
    });
  }

  await reconcileCancelledSessions(tx, breakId, windows);
}

export async function listCalendarBreaks(): Promise<CalendarBreakRecord[]> {
  const rows = await prisma.calendarBreak.findMany({
    orderBy: [{ startDate: "asc" }, { name: "asc" }],
    include: {
      location: { select: { name: true } },
      _count: { select: { cancelledSessions: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    locationId: row.locationId,
    locationName: row.location?.name ?? null,
    startDate: row.startDate,
    endDate: row.endDate,
    notes: row.notes,
    cancelledSessionCount: row._count.cancelledSessions,
  }));
}

export type CalendarBreakImpact = {
  sessionsToCancel: number;
  sessionsToRestore: number;
};

// Read-only preview for the create/edit sheet: how many currently scheduled
// sessions fall inside the proposed window, and (when editing) how many
// sessions cancelled by this break would be restored by moving/shrinking it.
export async function previewCalendarBreakImpact(input: {
  breakId?: string | null;
  locationId: string | null;
  startDate: string;
  endDate: string;
}): Promise<CalendarBreakImpact> {
  const newWindow: BreakWindow = {
    id: input.breakId ?? "__new__",
    locationId: input.locationId,
    startDate: utcDate(input.startDate),
    endDate: utcDate(input.endDate),
  };

  const sessionsToCancel = await prisma.classSession.count({
    where: {
      status: "SCHEDULED",
      date: { gte: newWindow.startDate, lte: newWindow.endDate },
      ...(input.locationId ? { locationId: input.locationId } : {}),
    },
  });

  let sessionsToRestore = 0;
  if (input.breakId) {
    const [cancelled, otherWindows] = await Promise.all([
      prisma.classSession.findMany({
        where: { cancelledByBreakId: input.breakId },
        select: { id: true, locationId: true, date: true },
      }),
      prisma.calendarBreak.findMany({
        where: { id: { not: input.breakId } },
        select: { id: true, locationId: true, startDate: true, endDate: true },
      }),
    ]);
    for (const session of cancelled) {
      if (coversDate(newWindow, session.locationId, session.date)) continue;
      if (findCoveringBreak(session, otherWindows)) continue;
      sessionsToRestore += 1;
    }
  }

  return { sessionsToCancel, sessionsToRestore };
}

export async function createCalendarBreak(
  input: CalendarBreakInput,
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const created = await tx.calendarBreak.create({
      data: {
        name: input.name,
        locationId: input.locationId,
        startDate: utcDate(input.startDate),
        endDate: utcDate(input.endDate),
        notes: input.notes,
      },
      select: { id: true },
    });
    await applyBreakToSessions(tx, created.id);
    return created.id;
  });
}

export async function updateCalendarBreak(
  id: string,
  input: CalendarBreakInput,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.calendarBreak.update({
      where: { id },
      data: {
        name: input.name,
        locationId: input.locationId,
        startDate: utcDate(input.startDate),
        endDate: utcDate(input.endDate),
        notes: input.notes,
      },
    });
    await applyBreakToSessions(tx, id);
  });
}

export async function deleteCalendarBreak(id: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.calendarBreak.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) return false;

    const otherWindows = await tx.calendarBreak.findMany({
      where: { id: { not: id } },
      select: { id: true, locationId: true, startDate: true, endDate: true },
    });
    await reconcileCancelledSessions(tx, id, otherWindows);

    await tx.calendarBreak.delete({ where: { id } });
    return true;
  });
}
