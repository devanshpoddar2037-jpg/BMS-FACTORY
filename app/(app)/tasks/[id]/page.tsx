import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Repeat } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { canManageTask, canWorkOnTask } from "@/lib/permissions";
import { getTaskDetail } from "@/lib/queries/tasks";
import { teamMembers } from "@/lib/queries/people";
import { formatDateTime, localDate, TZ } from "@/lib/time";
import { Alert, Button, Card, CardHeader } from "@/components/ui";
import { DueLabel, PriorityBadge, StatusBadge } from "@/components/task-bits";
import { TaskForm } from "../task-form";
import { UpdateForm } from "./update-form";
import { deleteTask } from "../actions";

function hm(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

export default async function TaskPage({ params, searchParams }: PageProps<"/tasks/[id]">) {
  const me = await requireUser();
  const { id } = await params;
  const { created } = await searchParams;
  const taskId = Number(id);
  if (!Number.isInteger(taskId)) notFound();
  const detail = await getTaskDetail(taskId);
  if (!detail) notFound();
  const { task, assigneeName, assigneeSupervisorId, creatorName, updates, photos } = detail;
  const assignee = { id: task.assignedTo, supervisorId: assigneeSupervisorId };
  if (!canWorkOnTask(me, task, assignee)) notFound();
  const manage = canManageTask(me, task, assignee);

  const [t, ts, locale] = await Promise.all([getTranslations("tasks"), getTranslations("taskStatus"), getLocale()]);
  const now = new Date();
  const people = manage ? await teamMembers(me) : [];
  const photosByUpdate = new Map<number | null, number[]>();
  for (const p of photos) photosByUpdate.set(p.updateId, [...(photosByUpdate.get(p.updateId) ?? []), p.id]);

  return (
    <div className="space-y-4">
      <Link href="/tasks" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="size-4" /> {t("back")}
      </Link>
      {created && <Alert tone="green">{t("createdMsg", { name: assigneeName })}</Alert>}

      <Card>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {task.templateId && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Repeat className="size-3.5" /> {t("fromRecurring")}
              </span>
            )}
          </div>
          <h1 className="text-xl font-semibold leading-snug">{task.title}</h1>
          {task.description && <p className="whitespace-pre-wrap text-sm text-slate-700">{task.description}</p>}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-500">{t("assignedTo")}</dt>
              <dd className="font-medium">{assigneeName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t("assignedBy")}</dt>
              <dd className="font-medium">{creatorName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t("dueLabel")}</dt>
              <dd>{task.dueAt ? <DueLabel dueAt={task.dueAt} status={task.status} now={now} /> : "—"}</dd>
            </div>
            {task.completedAt && (
              <div>
                <dt className="text-xs text-slate-500">{t("completedAt")}</dt>
                <dd className="font-medium">{formatDateTime(task.completedAt, locale)}</dd>
              </div>
            )}
          </dl>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("update.title")} />
          <UpdateForm taskId={task.id} status={task.status} />
        </Card>

        <Card>
          <CardHeader title={t("history")} />
          <ol className="space-y-4 p-4">
            <li className="text-sm">
              <p className="text-slate-700">{t("historyCreated", { name: creatorName })}</p>
              <p className="text-xs text-slate-500">{formatDateTime(task.createdAt, locale)}</p>
            </li>
            {updates.map((u) => (
              <li key={u.id} className="border-l-2 border-slate-200 pl-3 text-sm">
                {u.toStatus ? (
                  <p className="text-slate-700">
                    {t.rich("historyStatus", {
                      name: u.userName,
                      status: ts(u.toStatus),
                      b: (c) => <strong>{c}</strong>,
                    })}
                  </p>
                ) : (
                  <p className="text-slate-700">{t("historyNote", { name: u.userName })}</p>
                )}
                {u.note && <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2 text-slate-800">{u.note}</p>}
                {(photosByUpdate.get(u.id) ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {photosByUpdate.get(u.id)!.map((pid) => (
                      <a key={pid} href={`/api/photos/${pid}`} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/api/photos/${pid}`} alt={t("photoAlt")} className="size-24 rounded-lg object-cover ring-1 ring-slate-200" loading="lazy" />
                      </a>
                    ))}
                  </div>
                )}
                <p className="mt-1 text-xs text-slate-500">{formatDateTime(u.createdAt, locale)}</p>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {manage && (
        <Card>
          <details>
            <summary className="cursor-pointer px-4 py-3 font-semibold">{t("editTask")}</summary>
            <TaskForm
              people={people}
              today={localDate()}
              task={{
                id: task.id,
                title: task.title,
                description: task.description,
                assignedTo: task.assignedTo,
                priority: task.priority,
                dueDate: task.dueAt ? localDate(task.dueAt) : null,
                dueTime: task.dueAt ? hm(task.dueAt) : null,
              }}
            />
            <form action={deleteTask} className="border-t border-slate-100 p-4">
              <input type="hidden" name="id" value={task.id} />
              <Button variant="danger" size="sm">
                {t("delete")}
              </Button>
              <p className="mt-1 text-xs text-slate-500">{t("deleteHint")}</p>
            </form>
          </details>
        </Card>
      )}
    </div>
  );
}
