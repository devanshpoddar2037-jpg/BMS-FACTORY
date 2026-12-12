"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { createTask, editTask } from "./actions";

type Person = { id: number; name: string };
export type TaskFormValues = {
  id: number;
  title: string;
  description: string | null;
  assignedTo: number;
  priority: "low" | "medium" | "high" | "urgent";
  dueDate: string | null;
  dueTime: string | null;
};

export function TaskForm({
  people,
  task,
  today,
  defaultAssignee,
}: {
  people: Person[];
  task?: TaskFormValues;
  today: string;
  defaultAssignee?: number;
}) {
  const t = useTranslations("tasks.form");
  const tp = useTranslations("priority");
  const tw = useTranslations("weekdays");
  const [state, action] = useActionState(task ? editTask : createTask, undefined);
  const [repeat, setRepeat] = useState("none");

  return (
    <form action={action} className="space-y-4 p-4">
      {task && <input type="hidden" name="id" value={task.id} />}
      <Field label={t("title")} htmlFor="title">
        <Input id="title" name="title" defaultValue={task?.title} required maxLength={200} placeholder={t("titlePlaceholder")} />
      </Field>
      <Field label={t("description")} htmlFor="description">
        <Textarea id="description" name="description" defaultValue={task?.description ?? ""} maxLength={4000} rows={3} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("assignTo")} htmlFor="assignedTo">
          <Select id="assignedTo" name="assignedTo" required defaultValue={task?.assignedTo ?? defaultAssignee ?? ""}>
            <option value="" disabled>
              —
            </option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("priority")} htmlFor="priority">
          <Select id="priority" name="priority" defaultValue={task?.priority ?? "medium"}>
            {(["low", "medium", "high", "urgent"] as const).map((p) => (
              <option key={p} value={p}>
                {tp(p)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={repeat === "none" ? t("dueDate") : t("startDate")} htmlFor="dueDate">
          <Input id="dueDate" name="dueDate" type="date" defaultValue={task ? (task.dueDate ?? "") : today} />
        </Field>
        <Field label={t("dueTime")} htmlFor="dueTime" hint={t("dueTimeHint")}>
          <Input id="dueTime" name="dueTime" type="time" defaultValue={task ? (task.dueTime ?? "") : "18:00"} />
        </Field>
      </div>

      {!task && (
        <fieldset className="space-y-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
          <Field label={t("repeat")} htmlFor="repeat">
            <Select id="repeat" name="repeat" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
              <option value="none">{t("repeatNone")}</option>
              <option value="daily">{t("repeatDaily")}</option>
              <option value="weekly">{t("repeatWeekly")}</option>
              <option value="monthly">{t("repeatMonthly")}</option>
            </Select>
          </Field>
          {repeat === "weekly" && (
            <div className="flex flex-wrap gap-3">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label key={d} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="weekdays" value={d} className="size-4 rounded border-slate-300" />
                  {tw(String(d))}
                </label>
              ))}
            </div>
          )}
          {repeat === "monthly" && (
            <Field label={t("monthDay")} htmlFor="monthDay" hint={t("monthDayHint")}>
              <Input id="monthDay" name="monthDay" type="number" min={1} max={31} defaultValue={1} className="max-w-28" />
            </Field>
          )}
          {repeat !== "none" && <p className="text-xs text-slate-500">{t("repeatHint")}</p>}
        </fieldset>
      )}

      <FormMessage state={state} />
      <SubmitButton>{task ? t("save") : t("create")}</SubmitButton>
    </form>
  );
}
