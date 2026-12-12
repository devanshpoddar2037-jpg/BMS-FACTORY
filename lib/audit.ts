import "server-only";
import { getDb, type DB } from "@/db";
import { auditLog } from "@/db/schema";

export async function audit(
  userId: number,
  entity: string,
  entityId: number | null,
  action: string,
  details?: Record<string, unknown>,
  db?: DB,
) {
  const d = db ?? (await getDb());
  await d.insert(auditLog).values({ userId, entity, entityId, action, details });
}
