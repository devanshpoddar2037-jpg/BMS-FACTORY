"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import type { TaskStatus } from "@/db/schema";
import { Textarea } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { PhotoPicker } from "@/components/photo-picker";
import { cn } from "@/lib/cn";
import { addTaskUpdate } from "../actions";

const STATUSES: TaskStatus[] = ["todo", "in_progress", "blocked", "done"];
const activeTone: Record<TaskStatus, string> = {
  todo: "bg-slate-700 text-white",
  in_progress: "bg-brand-700 text-white",
  blocked: "bg-red-600 text-white",
  done: "bg-emerald-600 text-white",
};

export function UpdateForm({ taskId, status }: { taskId: number; status: TaskStatus }) {
  const [state, dispatch] = useActionState(addTaskUpdate, undefined);
  return <Fields key={state?.nonce ?? 0} taskId={taskId} status={status} state={state} dispatch={dispatch} />;
}

function Fields({
  taskId,
  status,
  state,
  dispatch,
}: {
  taskId: number;
  status: TaskStatus;
  state: Awaited<ReturnType<typeof addTaskUpdate>> | undefined;
  dispatch: (fd: FormData) => void;
}) {
  const t = useTranslations("tasks.update");
  const ts = useTranslations("taskStatus");
  const [next, setNext] = useState<TaskStatus>(status);
  const [photos, setPhotos] = useState<File[]>([]);

  return (
    <form
      action={(fd) => {
        fd.delete("photos");
        photos.forEach((f) => fd.append("photos", f));
        dispatch(fd);
      }}
      className="space-y-4 p-4"
    >
      <input type="hidden" name="taskId" value={taskId} />
      <input type="hidden" name="toStatus" value={next} />
      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">{t("status")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setNext(s)}
              aria-pressed={next === s}
              className={cn(
                "h-12 rounded-lg text-sm font-medium ring-1 ring-inset transition",
                next === s ? cn(activeTone[s], "ring-transparent") : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50",
              )}
            >
              {ts(s)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="note" className="mb-1.5 block text-sm font-medium text-slate-700">
          {t("note")}
        </label>
        <Textarea id="note" name="note" maxLength={4000} placeholder={next === "blocked" ? t("blockedPlaceholder") : t("notePlaceholder")} />
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">{t("photos")}</p>
        <PhotoPicker files={photos} onChange={setPhotos} />
      </div>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full sm:w-auto">
        {next !== status ? t("saveWithStatus", { status: ts(next) }) : t("save")}
      </SubmitButton>
    </form>
  );
}
