import "server-only";
import { and, desc, eq, gte, isNotNull, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { attendance, shiftAssignments, shifts, type Attendance, type Shift } from "@/db/schema";
import { activeAssignment } from "./attendance-rules";
import { addDays, hmToMinutes, localDate, localMinutes } from "./time";

/** The person's shift on a date (null if none assigned). */
export async function shiftOn(userId: number, date: string): Promise<Shift | null> {
  const db = await getDb();
  const rows = await db
    .select({ a: shiftAssignments, s: shifts })
    .from(shiftAssignments)
    .innerJoin(shifts, eq(shifts.id, shiftAssignments.shiftId))
    .where(eq(shiftAssignments.userId, userId));
  const a = activeAssignment(
    rows.map((r) => r.a),
    date,
  );
  return a ? (rows.find((r) => r.a.id === a.id)?.s ?? null) : null;
}

/**
 * Which "work day" a check-in at `now` belongs to. Normally today; but for a night shift
 * that started yesterday and hasn't ended yet (e.g. 01:00 on a 22:00–06:00 shift) it's yesterday.
 */
export async function workDayFor(userId: number, now: Date): Promise<{ date: string; shift: Shift | null }> {
  const today = localDate(now);
  const yesterday = addDays(today, -1);
  const yShift = await shiftOn(userId, yesterday);
  if (yShift) {
    const start = hmToMinutes(yShift.startTime);
    const end = hmToMinutes(yShift.endTime);
    const crosses = end <= start;
    if (crosses && localMinutes(now) < end) return { date: yesterday, shift: yShift };
  }
  return { date: today, shift: await shiftOn(userId, today) };
}

/** Checked in but not yet out, within the last 20 hours. */
export async function openAttendance(userId: number, now = new Date()): Promise<Attendance | null> {
  const db = await getDb();
  const since = new Date(now.getTime() - 20 * 3600_000);
  const [row] = await db
    .select()
    .from(attendance)
    .where(
      and(
        eq(attendance.userId, userId),
        isNotNull(attendance.checkInAt),
        isNull(attendance.checkOutAt),
        gte(attendance.checkInAt, since),
      ),
    )
    .orderBy(desc(attendance.checkInAt))
    .limit(1);
  return row ?? null;
}

export async function attendanceOn(userId: number, date: string): Promise<Attendance | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(attendance)
    .where(and(eq(attendance.userId, userId), eq(attendance.date, date)));
  return row ?? null;
}
