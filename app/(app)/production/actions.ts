"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { productionLogs, products } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { canEditProductionBy, canLogProduction, isManager } from "@/lib/permissions";
import { getPerson } from "@/lib/queries/people";
import { addDays, localDate } from "@/lib/time";
import { parseForm, zDate, zId, zOptId, zOptText } from "@/lib/validation";

const entrySchema = z.object({
  productId: zId,
  quantity: z.coerce.number().positive().max(10_000_000),
  date: zDate,
  shiftId: zOptId,
  notes: zOptText(500),
});

/** Workers can log for today and the previous 7 days; managers any past date. */
function dateAllowed(date: string, manager: boolean) {
  const today = localDate();
  if (date > today) return false;
  return manager || date >= addDays(today, -7);
}

export async function logProduction(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await requireUser();
  if (!canLogProduction(me)) return fail("forbidden");
  const data = parseForm(entrySchema, formData);
  if (!data) return fail("productionInvalid");
  if (!dateAllowed(data.date, isManager(me))) return fail("productionDate");
  const db = await getDb();
  const [p] = await db.select().from(products).where(and(eq(products.id, data.productId), eq(products.active, true)));
  if (!p) return fail("productionInvalid");
  const [row] = await db
    .insert(productionLogs)
    .values({ ...data, quantity: Math.round(data.quantity * 100) / 100, loggedBy: me.id })
    .returning({ id: productionLogs.id });
  await audit(me.id, "production", row.id, "create", { product: p.name, quantity: data.quantity, date: data.date });
  revalidatePath("/production");
  revalidatePath("/dashboard");
  return ok("productionLogged", { quantity: data.quantity, unit: p.unit, product: p.name });
}

async function loadForEdit(id: number) {
  const me = await requireUser();
  const db = await getDb();
  const [row] = await db.select().from(productionLogs).where(eq(productionLogs.id, id));
  if (!row) return null;
  const logger = await getPerson(row.loggedBy);
  if (!logger || !canEditProductionBy(me, logger)) return null;
  return { me, row };
}

export async function updateProduction(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const data = parseForm(entrySchema.extend({ id: zId }), formData);
  if (!data) return fail("productionInvalid");
  const loaded = await loadForEdit(data.id);
  if (!loaded) return fail("forbidden");
  if (!dateAllowed(data.date, true)) return fail("productionDate");
  const db = await getDb();
  const { id, ...values } = data;
  await db
    .update(productionLogs)
    .set({ ...values, quantity: Math.round(values.quantity * 100) / 100, updatedAt: new Date() })
    .where(eq(productionLogs.id, id));
  await audit(loaded.me.id, "production", id, "update", {
    before: { productId: loaded.row.productId, quantity: loaded.row.quantity, date: loaded.row.date, shiftId: loaded.row.shiftId },
    after: values,
  });
  revalidatePath("/production");
  revalidatePath("/dashboard");
  redirect("/production?updated=1");
}

export async function deleteProduction(formData: FormData) {
  const id = Number(formData.get("id"));
  const loaded = await loadForEdit(id);
  if (!loaded) redirect("/production");
  const db = await getDb();
  await db.delete(productionLogs).where(eq(productionLogs.id, id));
  await audit(loaded.me.id, "production", id, "delete", {
    productId: loaded.row.productId,
    quantity: loaded.row.quantity,
    date: loaded.row.date,
    loggedBy: loaded.row.loggedBy,
  });
  revalidatePath("/production");
  revalidatePath("/dashboard");
  redirect("/production?deleted=1");
}
