import "server-only";
import { and, asc, count, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { attendance, leaveRequests, shiftAssignments, shifts, users, type Attendance, type Shift } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";
import { activeAssignment } from "@/lib/attendance-rules";
import { teamCondition } from "./people";

export type DayStatus = "present" | "late" | "absent" | "on_leave" | "not_in" | "no_shift";

export type TeamDayRow = {
  id: number;
  name: string;
  employeeId: string;
  supervisorId: number | null;
  shift: Shift | null;
  record: Attendance | null;
  status: DayStatus;
};

/** Everyone in my team with their attendance for one date. */
export async function teamDay(me: CurrentUser, date: string): Promise<TeamDayRow[]> {
  const db = await getDb();
  const people = await db
    .select({ id: users.id, name: users.name, employeeId: users.employeeId, supervisorId: users.supervisorId })
    .from(users)
    .where(and(eq(users.active, true), teamCondition(me)))
    .orderBy(asc(users.name));
  if (!people.length) return [];
  const ids = people.map((p) => p.id);
  const [assignments, shiftRows, records, leaves] = await Promise.all([
    db.select().from(shiftAssignments).where(inArray(shiftAssignments.userId, ids)),
    db.select().from(shifts),
    db.select().from(attendance).where(and(inArray(attendance.userId, ids), eq(attendance.date, date))),
    db
      .select()
      .from(leaveRequests)
      .where(
        and(
          inArray(leaveRequests.userId, ids),
          eq(leaveRequests.status, "approved"),
          lte(leaveRequests.fromDate, date),
          gte(leaveRequests.toDate, date),
        ),
      ),
  ]);
  const shiftById = new Map(shiftRows.map((s) => [s.id, s]));
  return people.map((p) => {
    const a = activeAssignment(
      assignments.filter((x) => x.userId === p.id),
      date,
    );
    const record = records.find((r) => r.userId === p.id) ?? null;
    const shift = (record?.shiftId ? shiftById.get(record.shiftId) : a ? shiftById.get(a.shiftId) : null) ?? null;
    let status: DayStatus;
    if (record) status = record.status;
    else if (leaves.some((l) => l.userId === p.id)) status = "on_leave";
    else status = shift ? "not_in" : "no_shift";
    return { ...p, shift, record, status };
  });
}

/** Pending leave requests I can review. */
export async function pendingLeaves(me: CurrentUser) {
  const db = await getDb();
  const rows = await db
    .select({ req: leaveRequests, name: users.name, supervisorId: users.supervisorId })
    .from(leaveRequests)
    .innerJoin(users, eq(users.id, leaveRequests.userId))
    .where(
      and(
        eq(leaveRequests.status, "pending"),
        me.role === "admin" ? undefined : eq(users.supervisorId, me.id),
      ),
    )
    .orderBy(asc(leaveRequests.fromDate));
  return rows.filter((r) => r.req.userId !== me.id || me.role === "admin");
}

export async function pendingLeaveCount(me: CurrentUser): Promise<number> {
  if (me.role === "worker") return 0;
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(leaveRequests)
    .innerJoin(users, eq(users.id, leaveRequests.userId))
    .where(
      and(
        eq(leaveRequests.status, "pending"),
        me.role === "admin" ? undefined : eq(users.supervisorId, me.id),
      ),
    );
  return r?.n ?? 0;
}
