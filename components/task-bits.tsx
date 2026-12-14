import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Repeat } from "lucide-react";
import type { Priority, TaskStatus } from "@/db/schema";
import { Badge, type Tone } from "./ui";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/cn";

const statusTone: Record<TaskStatus, Tone> = { todo: "slate", in_progress: "blue", blocked: "red", done: "green" };
const priorityTone: Record<Priority, Tone> = { low: "slate", medium: "blue", high: "amber", urgent: "red" };

export function StatusBadge({ status }: { status: TaskStatus }) {
  const t = useTranslations("taskStatus");
  return <Badge tone={statusTone[status]}>{t(status)}</Badge>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const t = useTranslations("priority");
  return <Badge tone={priorityTone[priority]}>{t(priority)}</Badge>;
}

export function DueLabel({ dueAt, status, now }: { dueAt: Date | null; status: TaskStatus; now: Date }) {
  const t = useTranslations("tasks");
  const locale = useLocale();
  if (!dueAt) return null;
  const overdue = status !== "done" && dueAt < now;
  return (
    <span className={cn("text-sm", overdue ? "font-semibold text-signal" : "text-slate-500")}>
      {overdue ? t("overdueSince", { when: formatDateTime(dueAt, locale) }) : t("due", { when: formatDateTime(dueAt, locale) })}
    </span>
  );
}

export type TaskCardData = {
  id: number;
  title: string;
  priority: Priority;
  status: TaskStatus;
  dueAt: Date | null;
  assigneeName?: string;
  templateId?: number | null;
};

export function TaskCard({ task, now, showAssignee = false }: { task: TaskCardData; now: Date; showAssignee?: boolean }) {
  const overdue = task.status !== "done" && task.dueAt != null && task.dueAt < now;
  return (
    <Link
      href={`/tasks/${task.id}`}
      className={cn(
        "block border-l-4 bg-white p-4 ring-1 ring-inset ring-slate-200 transition-colors hover:bg-slate-50",
        overdue ? "border-signal" : "border-slate-900",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] font-semibold leading-snug text-slate-900">
          {task.templateId && <Repeat className="mr-1 inline size-3.5 text-slate-400" aria-hidden />}
          {task.title}
        </p>
        <PriorityBadge priority={task.priority} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <StatusBadge status={task.status} />
        {showAssignee && task.assigneeName && <span className="text-sm text-slate-700">{task.assigneeName}</span>}
        <DueLabel dueAt={task.dueAt} status={task.status} now={now} />
      </div>
    </Link>
  );
}
