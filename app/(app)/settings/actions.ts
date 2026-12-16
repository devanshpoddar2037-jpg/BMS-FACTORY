"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { departments, products, settings, shiftAssignments, shifts, users } from "@/db/schema";
import { hashPin, PIN_PATTERN, requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { runDailyJobs } from "@/lib/jobs";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { isForeignKeyViolation, isUniqueViolation } from "@/lib/db-errors";
import { deleteFiles } from "@/lib/storage";
import { ownTaskPhotoKeys, removalInfo } from "@/lib/queries/user-removal";
import { parseForm, zCheckbox, zDate, zHm, zId, zOptDate, zOptId, zOptText, zText } from "@/lib/validation";

const admin = () => requireRole("admin");

// ---------------- Users ----------------

const userSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,20}$/),
  name: zText(100),
  phone: zOptText(20),
  role: z.enum(["admin", "supervisor", "worker"]),
  departmentId: zOptId,
  supervisorId: zOptId,
  canLogProduction: zCheckbox,
  active: zCheckbox,
  language: z.enum(["en", "hi"]).default("en"),
});

export async function createUser(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const data = parseForm(userSchema.extend({ pin: z.string().regex(PIN_PATTERN) }), formData);
  if (!data) return fail("userInvalid");
  const db = await getDb();
  let id: number;
  try {
    const [row] = await db
      .insert(users)
      .values({
        employeeId: data.employeeId,
        name: data.name,
        phone: data.phone,
        role: data.role,
        departmentId: data.departmentId,
        supervisorId: data.supervisorId,
        canLogProduction: data.canLogProduction,
        active: true,
        language: data.language,
        pinHash: await hashPin(data.pin),
        mustChangePin: true,
      })
      .returning({ id: users.id });
    id = row.id;
  } catch (e) {
    if (isUniqueViolation(e)) return fail("employeeIdTaken");
    throw e;
  }

  // Optional initial shift
  const shiftId = Number(formData.get("shiftId")) || null;
  const fromDate = String(formData.get("shiftFrom") || "");
  if (shiftId && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    await db.insert(shiftAssignments).values({ userId: id, shiftId, fromDate });
  }

  await audit(me.id, "user", id, "create", { employeeId: data.employeeId, role: data.role });
  revalidatePath("/settings/users");
  redirect(`/settings/users/${id}?created=1`);
}

export async function updateUser(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const data = parseForm(userSchema.extend({ id: zId }), formData);
  if (!data) return fail("userInvalid");
  if (data.supervisorId === data.id) return fail("userInvalid");
  if (data.id === me.id && (data.role !== "admin" || !data.active)) return fail("cannotDemoteSelf");

  const db = await getDb();
  const [before] = await db.select().from(users).where(eq(users.id, data.id));
  if (!before) return fail("notFound");
  try {
    await db
      .update(users)
      .set({
        employeeId: data.employeeId,
        name: data.name,
        phone: data.phone,
        role: data.role,
        departmentId: data.departmentId,
        supervisorId: data.supervisorId,
        canLogProduction: data.canLogProduction,
        active: data.active,
        language: data.language,
        // Deactivating signs the person out everywhere.
        sessionVersion: before.active && !data.active ? before.sessionVersion + 1 : before.sessionVersion,
      })
      .where(eq(users.id, data.id));
  } catch (e) {
    if (isUniqueViolation(e)) return fail("employeeIdTaken");
    throw e;
  }
  await audit(me.id, "user", data.id, "update", {
    role: [before.role, data.role],
    active: [before.active, data.active],
    supervisorId: [before.supervisorId, data.supervisorId],
  });
  revalidatePath("/settings/users");
  revalidatePath(`/settings/users/${data.id}`);
  return ok("saved");
}

/** Deactivate (signs them out everywhere, keeps history) or reactivate a person. */
export async function setUserActive(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const id = Number(formData.get("id"));
  const active = formData.get("active") === "1";
  if (!Number.isInteger(id)) return fail("notFound");
  if (id === me.id) return fail("cannotDemoteSelf");
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) return fail("notFound");
  if (u.active !== active) {
    await db
      .update(users)
      .set({ active, sessionVersion: active ? u.sessionVersion : u.sessionVersion + 1 })
      .where(eq(users.id, id));
    await audit(me.id, "user", id, active ? "reactivate" : "deactivate");
  }
  revalidatePath("/settings/users");
  revalidatePath(`/settings/users/${id}`);
  return ok(active ? "userReactivated" : "userDeactivated", { name: u.name });
}

/**
 * Permanently delete a person and the records that are only about them.
 * Refused when other people's records point at them (production they logged, tasks they set for others…).
 * The admin must type the person's Employee ID to confirm.
 */
export async function deleteUser(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const id = Number(formData.get("id"));
  const confirm = String(formData.get("confirm") ?? "").trim().toUpperCase();
  if (!Number.isInteger(id)) return fail("notFound");
  if (id === me.id) return fail("cannotDeleteSelf");
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) return fail("notFound");
  if (confirm !== u.employeeId) return fail("deleteConfirmMismatch", { employeeId: u.employeeId });

  const info = await removalInfo(id, db);
  if (info.blocked) return fail("deleteBlocked");
  const photoKeys = await ownTaskPhotoKeys(id, db);
  try {
    await db.delete(users).where(eq(users.id, id));
  } catch (e) {
    // Someone added a linked record between the check and the delete.
    if (isForeignKeyViolation(e)) return fail("deleteBlocked");
    throw e;
  }
  await deleteFiles(photoKeys);
  await audit(me.id, "user", id, "delete", { employeeId: u.employeeId, name: u.name, role: u.role, ...info.own });
  revalidatePath("/settings/users");
  redirect(`/settings/users?deleted=${encodeURIComponent(u.name)}`);
}

/** A random 6-digit PIN that isn't one of the easy-to-guess ones the change-PIN form refuses. */
function randomPin(): string {
  for (;;) {
    const pin = String(randomInt(0, 1_000_000)).padStart(6, "0");
    if (!/^(\d)\1+$/.test(pin) && pin !== "123456") return pin;
  }
}

/**
 * Reset a person's PIN to a temporary one: either typed by the admin, or generated when the form sends
 * generate=1 (the generated PIN is returned once so the admin can tell the person; it is never stored readable).
 * Unlocks the account, signs them out everywhere and makes them choose a new PIN at next sign-in.
 */
export async function resetUserPin(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const id = Number(formData.get("id"));
  const generate = formData.get("generate") === "1";
  const pin = generate ? randomPin() : String(formData.get("pin") ?? "");
  if (!Number.isInteger(id) || !PIN_PATTERN.test(pin)) return fail("pinFormat");
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) return fail("notFound");
  await db
    .update(users)
    .set({
      pinHash: await hashPin(pin),
      mustChangePin: true,
      failedAttempts: 0,
      lockedUntil: null,
      sessionVersion: u.sessionVersion + 1,
    })
    .where(eq(users.id, id));
  await audit(me.id, "user", id, "reset_pin", { generated: generate });
  return generate ? ok("pinGenerated", { name: u.name, pin }) : ok("pinReset", { name: u.name });
}

const assignSchema = z.object({
  shiftId: zId,
  fromDate: zDate,
  toDate: zOptDate,
});

/** Assign a shift to one or more people from a date. Ends their previous open-ended assignment the day before. */
export async function assignShift(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const data = parseForm(assignSchema, formData);
  const userIds = formData
    .getAll("userId")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  if (!data || userIds.length === 0) return fail("assignInvalid");
  if (data.toDate && data.toDate < data.fromDate) return fail("dateOrder");

  const db = await getDb();
  await db.transaction(async (tx) => {
    const current = await tx.select().from(shiftAssignments).where(inArray(shiftAssignments.userId, userIds));
    for (const a of current) {
      const overlapsOpen = a.toDate == null || a.toDate >= data.fromDate;
      if (!overlapsOpen) continue;
      if (a.fromDate >= data.fromDate) {
        // Starts on/after the new one: replaced entirely (only when the new one is open-ended)
        if (!data.toDate) await tx.delete(shiftAssignments).where(eq(shiftAssignments.id, a.id));
      } else if (!data.toDate) {
        const dayBefore = new Date(Date.parse(data.fromDate + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
        await tx.update(shiftAssignments).set({ toDate: dayBefore }).where(eq(shiftAssignments.id, a.id));
      }
    }
    await tx
      .insert(shiftAssignments)
      .values(userIds.map((userId) => ({ userId, shiftId: data.shiftId, fromDate: data.fromDate, toDate: data.toDate })));
  });
  await audit(me.id, "shift_assignment", data.shiftId, "assign", { userIds, from: data.fromDate, to: data.toDate });
  revalidatePath("/settings/shifts");
  for (const id of userIds) revalidatePath(`/settings/users/${id}`);
  return ok("shiftAssigned", { count: userIds.length });
}

export async function deleteShiftAssignment(formData: FormData) {
  const me = await admin();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [a] = await db.delete(shiftAssignments).where(eq(shiftAssignments.id, id)).returning();
  if (a) {
    await audit(me.id, "shift_assignment", id, "delete", { userId: a.userId });
    revalidatePath(`/settings/users/${a.userId}`);
  }
}

// ---------------- Departments ----------------

export async function saveDepartment(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  await admin();
  const data = parseForm(z.object({ id: zOptId, name: zText(80) }), formData);
  if (!data) return fail("invalidInput");
  const db = await getDb();
  try {
    if (data.id) await db.update(departments).set({ name: data.name }).where(eq(departments.id, data.id));
    else await db.insert(departments).values({ name: data.name });
  } catch (e) {
    if (isUniqueViolation(e)) return fail("nameTaken");
    throw e;
  }
  revalidatePath("/settings/departments");
  return ok("saved");
}

export async function deleteDepartment(formData: FormData) {
  await admin();
  const id = Number(formData.get("id"));
  const db = await getDb();
  await db.delete(departments).where(eq(departments.id, id));
  revalidatePath("/settings/departments");
}

// ---------------- Shifts ----------------

export async function saveShift(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const data = parseForm(
    z.object({ id: zOptId, name: zText(50), startTime: zHm, endTime: zHm, active: zCheckbox }),
    formData,
  );
  if (!data) return fail("shiftInvalid");
  if (data.startTime === data.endTime) return fail("shiftInvalid");
  const db = await getDb();
  if (data.id) {
    await db
      .update(shifts)
      .set({ name: data.name, startTime: data.startTime, endTime: data.endTime, active: data.active })
      .where(eq(shifts.id, data.id));
  } else {
    await db.insert(shifts).values({ name: data.name, startTime: data.startTime, endTime: data.endTime, active: true });
  }
  await audit(me.id, "shift", data.id ?? null, data.id ? "update" : "create", { ...data });
  revalidatePath("/settings/shifts");
  return ok("saved");
}

// ---------------- Products ----------------

export async function saveProduct(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const data = parseForm(z.object({ id: zOptId, name: zText(100), unit: zText(20), active: zCheckbox }), formData);
  if (!data) return fail("invalidInput");
  const db = await getDb();
  try {
    if (data.id) {
      await db.update(products).set({ name: data.name, unit: data.unit, active: data.active }).where(eq(products.id, data.id));
    } else {
      await db.insert(products).values({ name: data.name, unit: data.unit, active: true });
    }
  } catch (e) {
    if (isUniqueViolation(e)) return fail("nameTaken");
    throw e;
  }
  await audit(me.id, "product", data.id ?? null, data.id ? "update" : "create", { ...data });
  revalidatePath("/settings/products");
  return ok("saved");
}

// ---------------- Factory & attendance rules ----------------

const num = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(min).max(max).nullable());

export async function saveFactorySettings(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await admin();
  const data = parseForm(
    z.object({
      factoryName: zText(100),
      factoryLat: num(-90, 90),
      factoryLng: num(-180, 180),
      geofenceRadiusM: z.coerce.number().int().min(25).max(5000),
      lateGraceMinutes: z.coerce.number().int().min(0).max(240),
      allowGpsFallback: zCheckbox,
    }),
    formData,
  );
  if (!data) return fail("settingsInvalid");
  if ((data.factoryLat == null) !== (data.factoryLng == null)) return fail("settingsInvalid");
  const weeklyOffDays = formData
    .getAll("weeklyOffDays")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  const db = await getDb();
  await db
    .insert(settings)
    .values({ id: 1, ...data, weeklyOffDays })
    .onConflictDoUpdate({ target: settings.id, set: { ...data, weeklyOffDays } });
  await audit(me.id, "settings", 1, "update", { ...data, weeklyOffDays });
  revalidatePath("/settings/factory");
  return ok("saved");
}

export async function runDailyJobsNow(): Promise<ActionState> {
  const me = await admin();
  const r = await runDailyJobs();
  await audit(me.id, "jobs", null, "run_daily", { ...r });
  return ok("jobsRan", { tasks: r.recurringCreated, absences: r.absencesMarked, overdue: r.overdueNotified });
}
