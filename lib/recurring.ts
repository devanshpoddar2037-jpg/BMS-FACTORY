import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { recurringTemplates, tasks, users } from "@/db/schema";
import { occursOn } from "./recurrence";
import { notify } from "./notifications";
import { getSettings } from "./settings";
import { weekdayOf, zonedDateTime } from "./time";

/**
 * Create the tasks that recurring templates produce on `date`.
 * Safe to run repeatedly: the unique (template_id, occurrence_date) index skips duplicates.
 */
export async function generateRecurringTasks(date: string, opts: { templateId?: number } = {}): Promise<number> {
  const db = await getDb();
  const templates = await db
    .select({ t: recurringTemplates })
    .from(recurringTemplates)
    .innerJoin(users, eq(users.id, recurringTemplates.assignedTo))
    .where(
      and(
        eq(recurringTemplates.active, true),
        eq(users.active, true),
        opts.templateId ? eq(recurringTemplates.id, opts.templateId) : undefined,
      ),
    );

  // "Every day" means every working day: skip the factory's weekly off days.
  const { weeklyOffDays } = await getSettings();
  const isOffDay = weeklyOffDays.includes(weekdayOf(date));

  let created = 0;
  for (const { t } of templates) {
    if (!occursOn(t, date)) continue;
    if (t.frequency === "daily" && isOffDay) continue;
    const inserted = await db
      .insert(tasks)
      .values({
        title: t.title,
        description: t.description,
        priority: t.priority,
        assignedTo: t.assignedTo,
        createdBy: t.createdBy,
        dueAt: t.dueTime ? zonedDateTime(date, t.dueTime) : zonedDateTime(date, "23:59"),
        templateId: t.id,
        occurrenceDate: date,
      })
      .onConflictDoNothing()
      .returning({ id: tasks.id });
    if (inserted[0]) {
      created++;
      await notify([t.assignedTo], "taskAssigned", { title: t.title }, `/tasks/${inserted[0].id}`, { db });
    }
  }
  return created;
}
