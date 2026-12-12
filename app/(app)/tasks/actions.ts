"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { recurringTemplates, taskPhotos, tasks, taskUpdates, type TaskStatus } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { notify } from "@/lib/notifications";
import { canAssignTaskTo, canManageTask, canWorkOnTask, isManager } from "@/lib/permissions";
import { getPerson } from "@/lib/queries/people";
import { generateRecurringTasks } from "@/lib/recurring";
import { occursOn } from "@/lib/recurrence";
import {
  ALLOWED_IMAGE_TYPES,
  deleteFiles,
  MAX_IMAGE_BYTES,
  MAX_PHOTOS_PER_UPDATE,
  putFile,
  sniffImageType,
} from "@/lib/storage";
import { localDate, zonedDateTime } from "@/lib/time";
import { parseForm, zId, zOptDate, zOptText, zText } from "@/lib/validation";

const zPriority = z.enum(["low", "medium", "high", "urgent"]);
const zOptHm = z.preprocess(
  (v) => (v === "" || v == null ? null : v),
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
);

function dueFrom(date: string | null, time: string | null): Date | null {
  if (!date) return null;
  return zonedDateTime(date, time ?? "23:59");
}

// ---------------- Create (one-off or recurring) ----------------

const createSchema = z.object({
  title: zText(200),
  description: zOptText(4000),
  assignedTo: zId,
  priority: zPriority,
  dueDate: zOptDate,
  dueTime: zOptHm,
  repeat: z.enum(["none", "daily", "weekly", "monthly"]).default("none"),
});

export async function createTask(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await requireUser();
  if (!isManager(me)) return fail("forbidden");
  const data = parseForm(createSchema, formData);
  if (!data) return fail("taskInvalid");

  const assignee = await getPerson(data.assignedTo);
  if (!assignee || !canAssignTaskTo(me, assignee)) return fail("forbidden");
  const db = await getDb();

  if (data.repeat !== "none") {
    const weekdays = formData
      .getAll("weekdays")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    const monthDay = Number(formData.get("monthDay")) || null;
    if (data.repeat === "weekly" && weekdays.length === 0) return fail("repeatWeekdays");
    if (data.repeat === "monthly" && (!monthDay || monthDay < 1 || monthDay > 31)) return fail("repeatMonthDay");
    const startDate = data.dueDate ?? localDate();
    const [tpl] = await db
      .insert(recurringTemplates)
      .values({
        title: data.title,
        description: data.description,
        assignedTo: assignee.id,
        createdBy: me.id,
        priority: data.priority,
        frequency: data.repeat,
        weekdays: data.repeat === "weekly" ? weekdays : null,
        monthDay: data.repeat === "monthly" ? monthDay : null,
        dueTime: data.dueTime,
        startDate,
      })
      .returning();
    await audit(me.id, "recurring_template", tpl.id, "create", { title: tpl.title, frequency: tpl.frequency });
    // Create today's task right away if the rule includes today.
    const today = localDate();
    if (occursOn(tpl, today)) await generateRecurringTasks(today, { templateId: tpl.id });
    revalidatePath("/tasks");
    revalidatePath("/team");
    redirect("/tasks/recurring?created=1");
  }

  const [task] = await db
    .insert(tasks)
    .values({
      title: data.title,
      description: data.description,
      assignedTo: assignee.id,
      createdBy: me.id,
      priority: data.priority,
      dueAt: dueFrom(data.dueDate, data.dueTime),
    })
    .returning({ id: tasks.id });
  await notify([assignee.id], "taskAssigned", { title: data.title, by: me.name }, `/tasks/${task.id}`, { except: me.id });
  revalidatePath("/tasks");
  revalidatePath("/team");
  redirect(`/tasks/${task.id}?created=1`);
}

// ---------------- Update: status / note / photos ----------------

async function loadTaskForActor(taskId: number) {
  const db = await getDb();
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) return null;
  const assignee = await getPerson(task.assignedTo);
  return assignee ? { task, assignee } : null;
}

export async function addTaskUpdate(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await requireUser();
  const taskId = Number(formData.get("taskId"));
  const rawStatus = String(formData.get("toStatus") ?? "");
  const toStatus = (["todo", "in_progress", "blocked", "done"] as const).includes(rawStatus as TaskStatus)
    ? (rawStatus as TaskStatus)
    : null;
  const note = String(formData.get("note") ?? "").trim().slice(0, 4000) || null;
  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);

  const loaded = await loadTaskForActor(taskId);
  if (!loaded) return fail("notFound");
  const { task, assignee } = loaded;
  if (!canWorkOnTask(me, task, assignee)) return fail("forbidden");

  const statusChanged = toStatus != null && toStatus !== task.status;
  if (!statusChanged && !note && files.length === 0) return fail("updateEmpty");
  if (toStatus === "blocked" && statusChanged && !note) return fail("blockedNeedsNote");
  if (files.length > MAX_PHOTOS_PER_UPDATE) return fail("tooManyPhotos", { max: MAX_PHOTOS_PER_UPDATE });

  // Validate photos before writing anything.
  const photos: { buf: Buffer; type: string }[] = [];
  for (const f of files) {
    if (f.size > MAX_IMAGE_BYTES) return fail("photoTooBig");
    const buf = Buffer.from(await f.arrayBuffer());
    const type = sniffImageType(buf);
    if (!type || !ALLOWED_IMAGE_TYPES.includes(type)) return fail("photoType");
    photos.push({ buf, type });
  }

  const db = await getDb();
  const keys: string[] = [];
  for (const p of photos) {
    const ext = p.type === "image/png" ? "png" : p.type === "image/webp" ? "webp" : "jpg";
    const key = `tasks/${task.id}/${randomUUID()}.${ext}`;
    await putFile(key, p.buf, p.type);
    keys.push(key);
  }

  const now = new Date();
  try {
    await db.transaction(async (tx) => {
      const [upd] = await tx
        .insert(taskUpdates)
        .values({
          taskId: task.id,
          userId: me.id,
          fromStatus: statusChanged ? task.status : null,
          toStatus: statusChanged ? toStatus : null,
          note,
        })
        .returning({ id: taskUpdates.id });
      if (keys.length) {
        await tx.insert(taskPhotos).values(keys.map((k) => ({ taskId: task.id, updateId: upd.id, storagePath: k, uploadedBy: me.id })));
      }
      await tx
        .update(tasks)
        .set({
          updatedAt: now,
          ...(statusChanged
            ? { status: toStatus!, completedAt: toStatus === "done" ? now : null }
            : {}),
        })
        .where(eq(tasks.id, task.id));
    });
  } catch (e) {
    await deleteFiles(keys);
    throw e;
  }

  // Tell the other people involved: assignee, creator and the assignee's supervisor.
  const audience = [task.assignedTo, task.createdBy, assignee.supervisorId];
  if (statusChanged) {
    await notify(audience, "taskStatusChanged", { title: task.title, by: me.name, status: toStatus! }, `/tasks/${task.id}`, {
      except: me.id,
    });
  } else {
    await notify(audience, "taskCommented", { title: task.title, by: me.name }, `/tasks/${task.id}`, { except: me.id });
  }

  revalidatePath(`/tasks/${task.id}`);
  revalidatePath("/tasks");
  revalidatePath("/team");
  return ok(statusChanged ? "statusUpdated" : "updateAdded");
}

// ---------------- Edit / delete (managers) ----------------

const editSchema = createSchema.omit({ repeat: true }).extend({ id: zId });

export async function editTask(_p: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const me = await requireUser();
  const data = parseForm(editSchema, formData);
  if (!data) return fail("taskInvalid");
  const loaded = await loadTaskForActor(data.id);
  if (!loaded) return fail("notFound");
  const { task, assignee } = loaded;
  if (!canManageTask(me, task, assignee)) return fail("forbidden");

  const reassigned = data.assignedTo !== task.assignedTo;
  if (reassigned) {
    const next = await getPerson(data.assignedTo);
    if (!next || !canAssignTaskTo(me, next)) return fail("forbidden");
  }
  const db = await getDb();
  await db
    .update(tasks)
    .set({
      title: data.title,
      description: data.description,
      priority: data.priority,
      assignedTo: data.assignedTo,
      dueAt: dueFrom(data.dueDate, data.dueTime),
      overdueNotifiedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(tasks.id, task.id));
  await audit(me.id, "task", task.id, "edit", {
    title: data.title,
    assignedTo: [task.assignedTo, data.assignedTo],
    priority: [task.priority, data.priority],
  });
  if (reassigned) {
    await notify([data.assignedTo], "taskAssigned", { title: data.title, by: me.name }, `/tasks/${task.id}`, { except: me.id });
  }
  revalidatePath(`/tasks/${task.id}`);
  revalidatePath("/team");
  return ok("saved");
}

export async function deleteTask(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  const loaded = await loadTaskForActor(id);
  if (!loaded || !canManageTask(me, loaded.task, loaded.assignee)) redirect("/tasks");
  const db = await getDb();
  const photos = await db.select({ key: taskPhotos.storagePath }).from(taskPhotos).where(eq(taskPhotos.taskId, id));
  await db.delete(tasks).where(eq(tasks.id, id));
  await deleteFiles(photos.map((p) => p.key));
  await audit(me.id, "task", id, "delete", { title: loaded.task.title, assignedTo: loaded.task.assignedTo });
  revalidatePath("/team");
  redirect("/team");
}

// ---------------- Recurring templates ----------------

export async function toggleTemplate(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [tpl] = await db.select().from(recurringTemplates).where(eq(recurringTemplates.id, id));
  if (!tpl) return;
  const assignee = await getPerson(tpl.assignedTo);
  if (!assignee || !canManageTask(me, tpl, assignee)) return;
  await db.update(recurringTemplates).set({ active: !tpl.active }).where(eq(recurringTemplates.id, id));
  await audit(me.id, "recurring_template", id, tpl.active ? "pause" : "resume");
  revalidatePath("/tasks/recurring");
}

export async function deleteTemplate(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [tpl] = await db.select().from(recurringTemplates).where(eq(recurringTemplates.id, id));
  if (!tpl) return;
  const assignee = await getPerson(tpl.assignedTo);
  if (!assignee || !canManageTask(me, tpl, assignee)) return;
  // Tasks already created stay; they just lose the link to the template.
  await db.delete(recurringTemplates).where(eq(recurringTemplates.id, id));
  await audit(me.id, "recurring_template", id, "delete", { title: tpl.title });
  revalidatePath("/tasks/recurring");
}
