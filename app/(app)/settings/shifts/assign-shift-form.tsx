"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input, Select } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { assignShift } from "../actions";

type Opt = { id: number; name: string };

export function AssignShiftForm({
  shifts,
  people,
  fixedUser = false,
  today,
}: {
  shifts: (Opt & { startTime?: string; endTime?: string })[];
  people: Opt[];
  fixedUser?: boolean;
  today: string;
}) {
  const t = useTranslations("settings.shifts");
  const [state, action] = useActionState(assignShift, undefined);
  return (
    <form action={action} className="space-y-3 p-4" key={state?.nonce}>
      {fixedUser && people[0] && <input type="hidden" name="userId" value={people[0].id} />}
      <div className="grid gap-3 min-[360px]:grid-cols-2">
        <Field label={t("shift")} htmlFor={`as-shift-${fixedUser}`} className="col-span-full">
          <Select id={`as-shift-${fixedUser}`} name="shiftId" required defaultValue="">
            <option value="" disabled>
              —
            </option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.startTime ? ` (${s.startTime}–${s.endTime})` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("fromDate")} htmlFor={`as-from-${fixedUser}`}>
          <Input id={`as-from-${fixedUser}`} name="fromDate" type="date" defaultValue={today} required />
        </Field>
        <Field label={t("toDate")} htmlFor={`as-to-${fixedUser}`} hint={t("toDateHint")}>
          <Input id={`as-to-${fixedUser}`} name="toDate" type="date" />
        </Field>
      </div>
      {!fixedUser && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">{t("people")}</legend>
          <div className="grid max-h-56 gap-1.5 overflow-y-auto p-2 ring-1 ring-slate-200 sm:grid-cols-2">
            {people.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="userId" value={p.id} className="size-4 rounded border-slate-300" />
                {p.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <FormMessage state={state} />
      <SubmitButton variant={fixedUser ? "secondary" : "primary"}>{t("assign")}</SubmitButton>
    </form>
  );
}
