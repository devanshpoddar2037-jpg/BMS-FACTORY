"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { hashPin, PIN_PATTERN, requireUser, startSession } from "@/lib/auth";
import { fail, type ActionState } from "@/lib/action-state";

export async function changePinAction(_prev: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await requireUser();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!PIN_PATTERN.test(next)) return fail("pinFormat");
  if (next !== confirm) return fail("pinMismatch");
  if (/^(\d)\1+$/.test(next) || ["1234", "12345", "123456", "4321", "0000"].includes(next)) return fail("pinTooSimple");

  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, me.id)).limit(1);
  if (!u || !(await bcrypt.compare(current, u.pinHash))) return fail("pinCurrentWrong");
  if (current === next) return fail("pinSame");

  // New session version: signs out other devices, then re-issue this device's session.
  const ver = u.sessionVersion + 1;
  await db
    .update(users)
    .set({ pinHash: await hashPin(next), mustChangePin: false, sessionVersion: ver })
    .where(eq(users.id, me.id));
  await startSession(me.id, ver);
  redirect("/?pinChanged=1");
}
