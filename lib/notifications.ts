import "server-only";
import { and, count, eq, isNull } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { notifications } from "@/db/schema";

/** Notification types map to messages "notifications.<type>" (rendered in the reader's language). */
export type NotificationType =
  | "taskAssigned"
  | "taskStatusChanged"
  | "taskCommented"
  | "taskOverdue"
  | "leaveRequested"
  | "leaveApproved"
  | "leaveRejected"
  | "attendanceCorrected";

export async function notify(
  userIds: (number | null | undefined)[],
  type: NotificationType,
  params: Record<string, string | number>,
  link: string | null,
  opts: { except?: number; db?: DB } = {},
) {
  const ids = [...new Set(userIds.filter((x): x is number => typeof x === "number" && x !== opts.except))];
  if (ids.length === 0) return;
  const db = opts.db ?? (await getDb());
  await db.insert(notifications).values(ids.map((userId) => ({ userId, type, params, link })));
}

export async function unreadCount(userId: number): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r?.n ?? 0;
}
