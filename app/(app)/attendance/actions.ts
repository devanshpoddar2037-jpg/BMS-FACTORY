"use server";

import { revalidatePath } from "next/cache";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { attendance, leaveRequests, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { attendanceOn, openAttendance, shiftOn, workDayFor } from "@/lib/attendance";
import { checkGeofence, statusForCheckIn } from "@/lib/attendance-rules";
import { notify } from "@/lib/notifications";
import { canReviewAttendanceOf } from "@/lib/permissions";
import { getPerson } from "@/lib/queries/people";
import { getSettings } from "@/lib/settings";
import { addDays, localDate, zonedDateTime } from "@/lib/time";
import { parseForm, zDate, zId, zOptText } from "@/lib/validation";

const positionSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000).nullable().optional(),
  })
  .nullable();

type Position = z.infer<typeof positionSchema>;

function refresh() {
  revalidatePath("/");
  revalidatePath("/attendance");
  revalidatePath("/attendance/team");
}

export async function checkIn(rawPosition: Position): Promise<ActionState> {
  const me = await requireUser();
  const parsed = positionSchema.safeParse(rawPosition);
  if (!parsed.success) return fail("invalidInput");
  const position = parsed.data;
  const now = new Date();

  if (await openAttendance(me.id, now)) return fail("alreadyCheckedIn");
  const { date, shift } = await workDayFor(me.id, now);
  const existing = await attendanceOn(me.id, date);
  if (existing?.checkInAt) return fail("alreadyCheckedInToday");

  const s = await getSettings();
  const geo = checkGeofence({
    factory: { lat: s.factoryLat, lng: s.factoryLng, radius: s.geofenceRadiusM },
    position,
    allowFallback: s.allowGpsFallback,
  });
  if (!geo.ok) {
    return geo.reason === "outside"
      ? fail("outsideGeofence", { distance: geo.distance, radius: geo.radius })
      : fail("gpsRequired");
  }

  const values = {
    shiftId: shift?.id ?? null,
    status: statusForCheckIn(now, shift, s.lateGraceMinutes),
    checkInAt: now,
    checkInLat: position?.lat ?? null,
    checkInLng: position?.lng ?? null,
    checkInDistanceM: geo.distance,
    flagged: geo.flagged,
  };
  const db = await getDb();
  if (existing) {
    // e.g. already auto-marked absent, or on approved leave but came in anyway
    await db.update(attendance).set(values).where(eq(attendance.id, existing.id));
  } else {
    await db.insert(attendance).values({ userId: me.id, date, ...values }).onConflictDoNothing();
  }
  refresh();
  return ok(values.status === "late" ? "checkedInLate" : "checkedIn");
}

export async function checkOut(rawPosition: Position): Promise<ActionState> {
  const me = await requireUser();
  const parsed = positionSchema.safeParse(rawPosition);
  if (!parsed.success) return fail("invalidInput");
  const position = parsed.data;
  const now = new Date();
  const open = await openAttendance(me.id, now);
  if (!open) return fail("notCheckedIn");

  // Checking out is always allowed (people leave the site); the location is just recorded.
  const db = await getDb();
  await db
    .update(attendance)
    .set({ checkOutAt: now, checkOutLat: position?.lat ?? null, checkOutLng: position?.lng ?? null })
    .where(eq(attendance.id, open.id));
  refresh();
  return ok("checkedOut");
}

// ---------------- Leave ----------------

export async function requestLeave(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await requireUser();
  const data = parseForm(z.object({ fromDate: zDate, toDate: zDate, reason: zOptText(500) }), formData);
  if (!data) return fail("invalidInput");
  if (data.toDate < data.fromDate) return fail("dateOrder");
  if (data.fromDate < addDays(localDate(), -30)) return fail("leaveTooOld");
  const db = await getDb();
  const overlapping = await db
    .select({ id: leaveRequests.id })
    .from(leaveRequests)
    .where(
      and(
        eq(leaveRequests.userId, me.id),
        inArray(leaveRequests.status, ["pending", "approved"]),
        lte(leaveRequests.fromDate, data.toDate),
        gte(leaveRequests.toDate, data.fromDate),
      ),
    );
  if (overlapping.length) return fail("leaveOverlap");
  await db.insert(leaveRequests).values({ userId: me.id, ...data });

  // Tell the supervisor; if none, all admins.
  let reviewers: number[] = me.supervisorId ? [me.supervisorId] : [];
  if (!reviewers.length) {
    reviewers = (await db.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true)))).map(
      (r) => r.id,
    );
  }
  await notify(reviewers, "leaveRequested", { name: me.name, from: data.fromDate, to: data.toDate }, "/attendance/team", {
    except: me.id,
  });
  refresh();
  return ok("leaveRequested");
}

export async function cancelLeave(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  const db = await getDb();
  await db
    .delete(leaveRequests)
    .where(and(eq(leaveRequests.id, id), eq(leaveRequests.userId, me.id), eq(leaveRequests.status, "pending")));
  refresh();
}

export async function reviewLeave(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  const approve = formData.get("decision") === "approve";
  const db = await getDb();
  const [req] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id));
  if (!req || req.status !== "pending") return;
  const person = await getPerson(req.userId);
  if (!person || !canReviewAttendanceOf(me, person)) return;

  await db.transaction(async (tx) => {
    await tx
      .update(leaveRequests)
      .set({ status: approve ? "approved" : "rejected", reviewedBy: me.id, reviewedAt: new Date() })
      .where(eq(leaveRequests.id, id));
    if (approve) {
      // Past days already auto-marked absent become "on leave".
      await tx
        .update(attendance)
        .set({ status: "on_leave" })
        .where(
          and(
            eq(attendance.userId, req.userId),
            eq(attendance.status, "absent"),
            gte(attendance.date, req.fromDate),
            lte(attendance.date, req.toDate),
          ),
        );
    }
  });
  await audit(me.id, "leave_request", id, approve ? "approve" : "reject", { userId: req.userId });
  await notify([req.userId], approve ? "leaveApproved" : "leaveRejected", { from: req.fromDate, to: req.toDate }, "/attendance");
  refresh();
}

// ---------------- Corrections (supervisor/admin) ----------------

const zOptHm = z.preprocess(
  (v) => (v === "" || v == null ? null : v),
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
);

export async function correctAttendance(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await requireUser();
  const data = parseForm(
    z.object({
      userId: zId,
      date: zDate,
      status: z.enum(["present", "late", "absent", "on_leave"]),
      checkIn: zOptHm,
      checkOut: zOptHm,
      reason: z.string().trim().min(3).max(500),
    }),
    formData,
  );
  if (!data) return fail("correctionInvalid");
  if (data.date > localDate()) return fail("futureDate");
  const person = await getPerson(data.userId);
  if (!person || !canReviewAttendanceOf(me, person)) return fail("forbidden");

  const working = data.status === "present" || data.status === "late";
  const checkInAt = working && data.checkIn ? zonedDateTime(data.date, data.checkIn) : null;
  let checkOutAt = working && data.checkOut ? zonedDateTime(data.date, data.checkOut) : null;
  if (checkInAt && checkOutAt && checkOutAt <= checkInAt) checkOutAt = new Date(checkOutAt.getTime() + 86400_000); // overnight

  const db = await getDb();
  const existing = await attendanceOn(data.userId, data.date);
  const shift = existing?.shiftId ? null : await shiftOn(data.userId, data.date);
  const values = {
    status: data.status,
    checkInAt,
    checkOutAt,
    flagged: false,
    editedBy: me.id,
    editReason: data.reason,
  };
  if (existing) await db.update(attendance).set(values).where(eq(attendance.id, existing.id));
  else await db.insert(attendance).values({ userId: data.userId, date: data.date, shiftId: shift?.id ?? null, ...values });

  await audit(me.id, "attendance", existing?.id ?? null, "correct", {
    userId: data.userId,
    date: data.date,
    before: existing ? { status: existing.status, in: existing.checkInAt, out: existing.checkOutAt } : null,
    after: { status: data.status, in: checkInAt, out: checkOutAt },
    reason: data.reason,
  });
  await notify([data.userId], "attendanceCorrected", { date: data.date, by: me.name }, "/attendance", { except: me.id });
  refresh();
  return ok("saved");
}

/** Mark a flagged (no-GPS) check-in as reviewed. */
export async function clearFlag(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [row] = await db.select().from(attendance).where(eq(attendance.id, id));
  if (!row) return;
  const person = await getPerson(row.userId);
  if (!person || !canReviewAttendanceOf(me, person)) return;
  await db.update(attendance).set({ flagged: false, editedBy: me.id }).where(eq(attendance.id, id));
  await audit(me.id, "attendance", id, "clear_flag");
  refresh();
}
