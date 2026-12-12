"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Checkbox, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { saveShift } from "../actions";

export function ShiftRowForm({
  shift,
}: {
  shift?: { id: number; name: string; startTime: string; endTime: string; active: boolean };
}) {
  const t = useTranslations("settings.shifts");
  const [state, action] = useActionState(saveShift, undefined);
  return (
    <form action={action} className="space-y-2 px-4 py-3" key={shift ? undefined : state?.nonce}>
      {shift && <input type="hidden" name="id" value={shift.id} />}
      <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_7rem_7rem_auto_auto]">
        <label className="col-span-2 text-xs text-slate-500 sm:col-span-1">
          {t("name")}
          <Input name="name" defaultValue={shift?.name} required placeholder={t("namePlaceholder")} className="mt-1" />
        </label>
        <label className="text-xs text-slate-500">
          {t("start")}
          <Input name="startTime" type="time" defaultValue={shift?.startTime ?? "09:00"} required className="mt-1" />
        </label>
        <label className="text-xs text-slate-500">
          {t("end")}
          <Input name="endTime" type="time" defaultValue={shift?.endTime ?? "18:00"} required className="mt-1" />
        </label>
        {shift ? (
          <div className="pb-3">
            <Checkbox name="active" defaultChecked={shift.active} label={t("active")} />
          </div>
        ) : (
          <input type="hidden" name="active" value="on" />
        )}
        <SubmitButton variant={shift ? "secondary" : "primary"} size="md">
          {shift ? t("save") : t("add")}
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
