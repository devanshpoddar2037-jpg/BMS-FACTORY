import "server-only";
import { and, count, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import {
  attendance,
  leaveRequests,
  productionLogs,
  recurringTemplates,
  shiftAssignments,
  taskPhotos,
  taskUpdates,
  tasks,
  users,
} from "@/db/schema";

/** Records that are only about this person: deleted along with them. */
export type OwnRecords = { tasks: number; attendance: number; leave: number; shifts: number; reports: number };

/** Records about other people that point at this person. Any of these blocks a permanent delete. */
export type Blockers = {
  production: number;
  tasksCreated: number;
  templatesCreated: number;
  updates: number;
  photos: number;
  attendanceEdits: number;
  leaveReviews: number;
};

export type RemovalInfo = { own: OwnRecords; blockers: Blockers; blocked: boolean };

type Db = Awaited<ReturnType<typeof getDb>>;

async function n(q: Promise<{ n: number }[]>): Promise<number> {
  const [r] = await q;
  return Number(r?.n ?? 0);
}

export async function removalInfo(userId: number, db?: Db): Promise<RemovalInfo> {
  const d = db ?? (await getDb());
  const c = { n: count() };
  const [ownTasks, ownAttendance, ownLeave, ownShifts, reports] = await Promise.all([
    n(d.select(c).from(tasks).where(eq(tasks.assignedTo, userId))),
    n(d.select(c).from(attendance).where(eq(attendance.userId, userId))),
    n(d.select(c).from(leaveRequests).where(eq(leaveRequests.userId, userId))),
    n(d.select(c).from(shiftAssignments).where(eq(shiftAssignments.userId, userId))),
    n(d.select(c).from(users).where(eq(users.supervisorId, userId))),
  ]);
  const [production, tasksCreated, templatesCreated, updates, photos, attendanceEdits, leaveReviews] = await Promise.all([
    n(d.select(c).from(productionLogs).where(eq(productionLogs.loggedBy, userId))),
    n(d.select(c).from(tasks).where(and(eq(tasks.createdBy, userId), ne(tasks.assignedTo, userId)))),
    n(
      d
        .select(c)
        .from(recurringTemplates)
        .where(and(eq(recurringTemplates.createdBy, userId), ne(recurringTemplates.assignedTo, userId))),
    ),
    n(
      d
        .select(c)
        .from(taskUpdates)
        .innerJoin(tasks, eq(tasks.id, taskUpdates.taskId))
        .where(and(eq(taskUpdates.userId, userId), ne(tasks.assignedTo, userId))),
    ),
    n(
      d
        .select(c)
        .from(taskPhotos)
        .innerJoin(tasks, eq(tasks.id, taskPhotos.taskId))
        .where(and(eq(taskPhotos.uploadedBy, userId), ne(tasks.assignedTo, userId))),
    ),
    n(d.select(c).from(attendance).where(and(eq(attendance.editedBy, userId), ne(attendance.userId, userId)))),
    n(d.select(c).from(leaveRequests).where(and(eq(leaveRequests.reviewedBy, userId), ne(leaveRequests.userId, userId)))),
  ]);
  const blockers = { production, tasksCreated, templatesCreated, updates, photos, attendanceEdits, leaveReviews };
  return {
    own: { tasks: ownTasks, attendance: ownAttendance, leave: ownLeave, shifts: ownShifts, reports },
    blockers,
    blocked: Object.values(blockers).some((v) => v > 0),
  };
}

/** Storage keys of photos on tasks assigned to this person (their rows cascade; the files must be removed by hand). */
export async function ownTaskPhotoKeys(userId: number, db?: Db): Promise<string[]> {
  const d = db ?? (await getDb());
  const rows = await d
    .select({ key: taskPhotos.storagePath })
    .from(taskPhotos)
    .innerJoin(tasks, eq(tasks.id, taskPhotos.taskId))
    .where(eq(tasks.assignedTo, userId));
  return rows.map((r) => r.key);
}

