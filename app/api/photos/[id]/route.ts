import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { taskPhotos, tasks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { canWorkOnTask } from "@/lib/permissions";
import { getPerson } from "@/lib/queries/people";
import { getFile, sniffImageType } from "@/lib/storage";

/** Serves a task photo only to people who can see the task. */
export async function GET(_req: Request, ctx: RouteContext<"/api/photos/[id]">) {
  const me = await getCurrentUser();
  if (!me) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const db = await getDb();
  const [row] = await db
    .select({ key: taskPhotos.storagePath, task: tasks })
    .from(taskPhotos)
    .innerJoin(tasks, eq(tasks.id, taskPhotos.taskId))
    .where(eq(taskPhotos.id, Number(id)));
  if (!row) return new Response("Not found", { status: 404 });
  const assignee = await getPerson(row.task.assignedTo);
  if (!assignee || !canWorkOnTask(me, row.task, assignee)) return new Response("Not found", { status: 404 });

  const file = await getFile(row.key);
  if (!file) return new Response("Not found", { status: 404 });
  if ("url" in file) return Response.redirect(file.url, 302);
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": sniffImageType(file.data) ?? "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
