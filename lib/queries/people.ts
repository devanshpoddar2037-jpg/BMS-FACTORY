import "server-only";
import { and, asc, eq, inArray, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";

export type Person = { id: number; name: string; employeeId: string; role: CurrentUser["role"]; supervisorId: number | null };

const personCols = {
  id: users.id,
  name: users.name,
  employeeId: users.employeeId,
  role: users.role,
  supervisorId: users.supervisorId,
};

/** SQL condition: users visible as "team" to the actor (admin all, supervisor self+reports, worker self). */
export function teamCondition(me: Pick<CurrentUser, "id" | "role">): SQL | undefined {
  if (me.role === "admin") return undefined;
  if (me.role === "supervisor") return or(eq(users.id, me.id), eq(users.supervisorId, me.id));
  return eq(users.id, me.id);
}

/** Active people in the actor's team, for pickers and team views. */
export async function teamMembers(me: Pick<CurrentUser, "id" | "role">): Promise<Person[]> {
  const db = await getDb();
  return db
    .select(personCols)
    .from(users)
    .where(and(eq(users.active, true), teamCondition(me)))
    .orderBy(asc(users.name));
}

export async function supervisorOptions(): Promise<Person[]> {
  const db = await getDb();
  return db
    .select(personCols)
    .from(users)
    .where(and(inArray(users.role, ["admin", "supervisor"]), eq(users.active, true)))
    .orderBy(asc(users.name));
}

export async function getPerson(id: number): Promise<Person | null> {
  const db = await getDb();
  const [p] = await db.select(personCols).from(users).where(eq(users.id, id));
  return p ?? null;
}
