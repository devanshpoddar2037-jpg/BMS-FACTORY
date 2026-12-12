import "server-only";
import { and, asc, desc, eq, gte, lte, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { productionLogs, products, shifts, users } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";
import { teamCondition } from "./people";

export type ProductionFilter = { from: string; to: string; productId?: number };

function scope(me: CurrentUser) {
  // Workers see their own entries; supervisors their team's; admins everything.
  return me.role === "worker" ? eq(productionLogs.loggedBy, me.id) : teamCondition(me);
}

export async function listProduction(me: CurrentUser, f: ProductionFilter) {
  const db = await getDb();
  return db
    .select({
      id: productionLogs.id,
      date: productionLogs.date,
      quantity: productionLogs.quantity,
      notes: productionLogs.notes,
      createdAt: productionLogs.createdAt,
      productId: products.id,
      product: products.name,
      unit: products.unit,
      shift: shifts.name,
      loggedBy: users.id,
      loggedByName: users.name,
      loggedBySupervisor: users.supervisorId,
    })
    .from(productionLogs)
    .innerJoin(products, eq(products.id, productionLogs.productId))
    .innerJoin(users, eq(users.id, productionLogs.loggedBy))
    .leftJoin(shifts, eq(shifts.id, productionLogs.shiftId))
    .where(
      and(
        scope(me),
        gte(productionLogs.date, f.from),
        lte(productionLogs.date, f.to),
        f.productId ? eq(productionLogs.productId, f.productId) : undefined,
      ),
    )
    .orderBy(desc(productionLogs.date), desc(productionLogs.createdAt))
    .limit(500);
}

export async function productionTotals(me: CurrentUser, f: ProductionFilter) {
  const db = await getDb();
  const rows = await db
    .select({ productId: products.id, product: products.name, unit: products.unit, total: sum(productionLogs.quantity).mapWith(Number) })
    .from(productionLogs)
    .innerJoin(products, eq(products.id, productionLogs.productId))
    .innerJoin(users, eq(users.id, productionLogs.loggedBy))
    .where(
      and(
        scope(me),
        gte(productionLogs.date, f.from),
        lte(productionLogs.date, f.to),
        f.productId ? eq(productionLogs.productId, f.productId) : undefined,
      ),
    )
    .groupBy(products.id)
    .orderBy(asc(products.name));
  return rows;
}

/** Daily totals per product (for charts and exports). Admin/supervisor scope applies. */
export async function productionByDay(me: CurrentUser, f: ProductionFilter) {
  const db = await getDb();
  return db
    .select({
      date: productionLogs.date,
      productId: products.id,
      product: products.name,
      unit: products.unit,
      total: sum(productionLogs.quantity).mapWith(Number),
    })
    .from(productionLogs)
    .innerJoin(products, eq(products.id, productionLogs.productId))
    .innerJoin(users, eq(users.id, productionLogs.loggedBy))
    .where(and(scope(me), gte(productionLogs.date, f.from), lte(productionLogs.date, f.to)))
    .groupBy(productionLogs.date, products.id)
    .orderBy(asc(productionLogs.date));
}
