import "server-only";
import { and, asc, desc, eq, gte, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { taskPhotos, tasks, taskUpdates, users, type TaskStatus } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";

export const OPEN_STATUSES: TaskStatus[] = ["todo", "in_progress", "blocked"];

export function isOverdue(t: { status: TaskStatus; dueAt: Date | null }, now = new Date()): boolean {
  return t.status !== "done" && t.dueAt != null && t.dueAt < now;
}

const assignee = alias(users, "assignee");
const creator = alias(users, "creator");

const listCols = {
  id: tasks.id,
  title: tasks.title,
  priority: tasks.priority,
  status: tasks.status,
  dueAt: tasks.dueAt,
  completedAt: tasks.completedAt,
  createdAt: tasks.createdAt,
  updatedAt: tasks.updatedAt,
  templateId: tasks.templateId,
  assignedTo: tasks.assignedTo,
  assigneeName: assignee.name,
  createdBy: tasks.createdBy,
  creatorName: creator.name,
};
export type TaskListItem = {
  id: number;
  title: string;
  priority: "low" | "medium" | "high" | "urgent";
  status: TaskStatus;
  dueAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  templateId: number | null;
  assignedTo: number;
  assigneeName: string;
  createdBy: number;
  creatorName: string;
};

const priorityOrder = sql`case ${tasks.priority} when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`;

/** Tasks assigned to me. `open` = not done; `done` = completed in the last 30 days. */
export async function myTasks(me: CurrentUser, view: "open" | "done"): Promise<TaskListItem[]> {
  const db = await getDb();
  const where: SQL[] = [eq(tasks.assignedTo, me.id)];
  if (view === "open") where.push(inArray(tasks.status, OPEN_STATUSES));
  else where.push(eq(tasks.status, "done"), gte(tasks.completedAt, sql`now() - interval '30 days'`));
  return db
    .select(listCols)
    .from(tasks)
    .innerJoin(assignee, eq(assignee.id, tasks.assignedTo))
    .innerJoin(creator, eq(creator.id, tasks.createdBy))
    .where(and(...where))
    .orderBy(
      ...(view === "open"
        ? [asc(sql`coalesce(${tasks.dueAt}, 'infinity'::timestamptz)`), asc(priorityOrder)]
        : [desc(tasks.completedAt)]),
    );
}

/** Team board: open tasks + tasks done in the last 7 days for people in my team (or that I created). */
export async function teamTasks(me: CurrentUser, personId?: number): Promise<TaskListItem[]> {
  const db = await getDb();
  const team = me.role === "admin" ? undefined : or(teamConditionOnAlias(me), eq(tasks.createdBy, me.id));
  return db
    .select(listCols)
    .from(tasks)
    .innerJoin(assignee, eq(assignee.id, tasks.assignedTo))
    .innerJoin(creator, eq(creator.id, tasks.createdBy))
    .where(
      and(
        team,
        personId ? eq(tasks.assignedTo, personId) : undefined,
        or(inArray(tasks.status, OPEN_STATUSES), gte(tasks.completedAt, sql`now() - interval '7 days'`)),
      ),
    )
    .orderBy(asc(sql`coalesce(${tasks.dueAt}, 'infinity'::timestamptz)`), asc(priorityOrder));
}

function teamConditionOnAlias(me: CurrentUser): SQL | undefined {
  if (me.role === "admin") return undefined;
  if (me.role === "supervisor") return or(eq(assignee.id, me.id), eq(assignee.supervisorId, me.id));
  return eq(assignee.id, me.id);
}

export async function getTaskDetail(id: number) {
  const db = await getDb();
  const [task] = await db
    .select({
      task: tasks,
      assigneeName: assignee.name,
      assigneeSupervisorId: assignee.supervisorId,
      creatorName: creator.name,
    })
    .from(tasks)
    .innerJoin(assignee, eq(assignee.id, tasks.assignedTo))
    .innerJoin(creator, eq(creator.id, tasks.createdBy))
    .where(eq(tasks.id, id));
  if (!task) return null;

  const [updates, photos] = await Promise.all([
    db
      .select({
        id: taskUpdates.id,
        fromStatus: taskUpdates.fromStatus,
        toStatus: taskUpdates.toStatus,
        note: taskUpdates.note,
        createdAt: taskUpdates.createdAt,
        userName: users.name,
      })
      .from(taskUpdates)
      .innerJoin(users, eq(users.id, taskUpdates.userId))
      .where(eq(taskUpdates.taskId, id))
      .orderBy(asc(taskUpdates.createdAt), asc(taskUpdates.id)),
    db
      .select({ id: taskPhotos.id, updateId: taskPhotos.updateId })
      .from(taskPhotos)
      .where(eq(taskPhotos.taskId, id))
      .orderBy(asc(taskPhotos.id)),
  ]);
  return { ...task, updates, photos };
}
