import "server-only";
import { and, count, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { attendance, tasks, users } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";
import { teamCondition } from "./people";
import { dateRange } from "@/lib/time";
import { localDay } from "@/lib/sql-time";

/** Tasks completed per local day in [from, to], for the actor's team. */
export async function tasksCompletedByDay(me: CurrentUser, from: string, to: string) {
  const db = await getDb();
  const day = localDay(tasks.completedAt);
  const rows = await db
    .select({ day, n: count() })
    .from(tasks)
    .innerJoin(users, eq(users.id, tasks.assignedTo))
    .where(and(teamCondition(me), eq(tasks.status, "done"), isNotNull(tasks.completedAt), gte(day, from), lte(day, to)))
    .groupBy(day);
  const byDay = new Map(rows.map((r) => [r.day, r.n]));
  return dateRange(from, to).map((d) => ({ date: d, value: byDay.get(d) ?? 0 }));
}

export type PersonStats = {
  id: number;
  name: string;
  tasksDone: number;
  onTime: number;
  open: number;
  overdue: number;
  present: number;
  late: number;
  absent: number;
  leave: number;
};

/** Per-person numbers for [from, to]: tasks completed (and on time), open/overdue now, attendance days. */
export async function teamPerformance(me: CurrentUser, from: string, to: string): Promise<PersonStats[]> {
  const db = await getDb();
  const people = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.active, true), teamCondition(me)))
    .orderBy(users.name);
  if (!people.length) return [];
  const ids = people.map((p) => p.id);
  const doneDay = localDay(tasks.completedAt);
  const now = new Date();

  const [doneRows, openRows, attRows] = await Promise.all([
    db
      .select({
        userId: tasks.assignedTo,
        n: count(),
        onTime: sql<number>`count(*) filter (where ${tasks.dueAt} is null or ${tasks.completedAt} <= ${tasks.dueAt})`.mapWith(Number),
      })
      .from(tasks)
      .where(and(inArray(tasks.assignedTo, ids), eq(tasks.status, "done"), gte(doneDay, from), lte(doneDay, to)))
      .groupBy(tasks.assignedTo),
    db
      .select({
        userId: tasks.assignedTo,
        n: count(),
        overdue: sql<number>`count(*) filter (where ${tasks.dueAt} < ${now.toISOString()}::timestamptz)`.mapWith(Number),
      })
      .from(tasks)
      .where(and(inArray(tasks.assignedTo, ids), inArray(tasks.status, ["todo", "in_progress", "blocked"])))
      .groupBy(tasks.assignedTo),
    db
      .select({ userId: attendance.userId, status: attendance.status, n: count() })
      .from(attendance)
      .where(and(inArray(attendance.userId, ids), gte(attendance.date, from), lte(attendance.date, to)))
      .groupBy(attendance.userId, attendance.status),
  ]);

  return people.map((p) => {
    const d = doneRows.find((r) => r.userId === p.id);
    const o = openRows.find((r) => r.userId === p.id);
    const att = (s: string) => attRows.find((r) => r.userId === p.id && r.status === s)?.n ?? 0;
    return {
      ...p,
      tasksDone: d?.n ?? 0,
      onTime: d?.onTime ?? 0,
      open: o?.n ?? 0,
      overdue: o?.overdue ?? 0,
      present: att("present"),
      late: att("late"),
      absent: att("absent"),
      leave: att("on_leave"),
    };
  });
}

