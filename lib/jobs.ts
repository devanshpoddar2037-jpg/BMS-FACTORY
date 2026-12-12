import "server-only";
import { and, eq, gte, inArray, isNull, lt, lte } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { attendance, leaveRequests, settings, shiftAssignments, shifts, tasks, users } from "@/db/schema";
import { activeAssignment, shiftEnded } from "./attendance-rules";
import { notify } from "./notifications";
import { generateRecurringTasks } from "./recurring";
import { getSettings } from "./settings";
import { addDays, localDate, weekdayOf, zonedDateTime } from "./time";

/**
 * Mark people absent (or on leave) for shifts that have ended with no check-in.
 * Looks at the last two days so night shifts (ending the next morning) are covered.
 * Idempotent: existing attendance rows are never overwritten.
 */
export async function markAbsences(now = new Date()): Promise<number> {
  const db = await getDb();
  const s = await getSettings();
  const today = localDate(now);
  const dates = [addDays(today, -2), addDays(today, -1), today];

  const people = await db.select({ id: users.id }).from(users).where(eq(users.active, true));
  if (people.length === 0) return 0;
  const ids = people.map((p) => p.id);
  const [assignments, shiftRows, existing, leaves] = await Promise.all([
    db.select().from(shiftAssignments).where(inArray(shiftAssignments.userId, ids)),
    db.select().from(shifts),
    db
      .select({ userId: attendance.userId, date: attendance.date })
      .from(attendance)
      .where(and(gte(attendance.date, dates[0]), lte(attendance.date, today))),
    db
      .select()
      .from(leaveRequests)
      .where(and(eq(leaveRequests.status, "approved"), lte(leaveRequests.fromDate, today), gte(leaveRequests.toDate, dates[0]))),
  ]);
  const have = new Set(existing.map((e) => `${e.userId}|${e.date}`));
  const shiftById = new Map(shiftRows.map((x) => [x.id, x]));

  const rows: (typeof attendance.$inferInsert)[] = [];
  for (const date of dates) {
    const isOff = s.weeklyOffDays.includes(weekdayOf(date));
    for (const { id } of people) {
      if (have.has(`${id}|${date}`)) continue;
      const a = activeAssignment(
        assignments.filter((x) => x.userId === id),
        date,
      );
      const shift = a ? shiftById.get(a.shiftId) : undefined;
      if (!shift) continue; // no shift = not tracked
      if (!shiftEnded(shift, date, now, zonedDateTime, addDays)) continue;
      const onLeave = leaves.some((l) => l.userId === id && l.fromDate <= date && l.toDate >= date);
      if (onLeave) rows.push({ userId: id, date, shiftId: shift.id, status: "on_leave" });
      else if (!isOff) rows.push({ userId: id, date, shiftId: shift.id, status: "absent" });
    }
  }
  if (rows.length === 0) return 0;
  const inserted = await db.insert(attendance).values(rows).onConflictDoNothing().returning({ id: attendance.id });
  return inserted.length;
}

/** Notify (once) about open tasks that are past their due time. */
export async function notifyOverdue(now = new Date()): Promise<number> {
  const db = await getDb();
  const flagged = await db
    .update(tasks)
    .set({ overdueNotifiedAt: now })
    .where(
      and(isNull(tasks.overdueNotifiedAt), lt(tasks.dueAt, now), inArray(tasks.status, ["todo", "in_progress", "blocked"])),
    )
    .returning({ id: tasks.id, title: tasks.title, assignedTo: tasks.assignedTo, createdBy: tasks.createdBy });
  if (flagged.length === 0) return 0;

  const assignee = alias(users, "assignee");
  const people = await db
    .select({ id: assignee.id, name: assignee.name, supervisorId: assignee.supervisorId })
    .from(assignee)
    .where(inArray(assignee.id, [...new Set(flagged.map((f) => f.assignedTo))]));
  const byId = new Map(people.map((p) => [p.id, p]));
  for (const t of flagged) {
    const p = byId.get(t.assignedTo);
    await notify([t.assignedTo, t.createdBy, p?.supervisorId], "taskOverdue", { title: t.title, name: p?.name ?? "" }, `/tasks/${t.id}`, {
      db,
    });
  }
  return flagged.length;
}

export type DailyJobResult = { date: string; recurringCreated: number; absencesMarked: number; overdueNotified: number };

/** Everything the daily cron does. Safe to run any number of times. */
export async function runDailyJobs(now = new Date()): Promise<DailyJobResult> {
  const date = localDate(now);
  const recurringCreated = await generateRecurringTasks(date);
  const absencesMarked = await markAbsences(now);
  const overdueNotified = await notifyOverdue(now);
  const db = await getDb();
  await db.update(settings).set({ lastDailyJobDate: date }).where(eq(settings.id, 1));
  return { date, recurringCreated, absencesMarked, overdueNotified };
}

// ---- Opportunistic runs between cron calls (throttled per server instance) ----
const g = globalThis as unknown as { __bmsLastSweep?: number };
const SWEEP_EVERY_MS = 10 * 60 * 1000;

/**
 * Called after page responses. Keeps overdue alerts timely and makes sure the daily job
 * still runs if the cron was missed (or locally, where there is no cron).
 */
export async function backgroundSweep(now = new Date()) {
  if (g.__bmsLastSweep && now.getTime() - g.__bmsLastSweep < SWEEP_EVERY_MS) return;
  g.__bmsLastSweep = now.getTime();
  try {
    const s = await getSettings();
    if (s.lastDailyJobDate !== localDate(now)) await runDailyJobs(now);
    else await notifyOverdue(now);
  } catch (e) {
    console.error("[backgroundSweep]", e);
  }
}
