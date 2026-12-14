"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input, Textarea } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { requestLeave } from "./actions";

export function LeaveForm({ today }: { today: string }) {
  const t = useTranslations("leave");
  const [state, action] = useActionState(requestLeave, undefined);
  return (
    <form action={action} className="space-y-3 p-4" key={state?.nonce}>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <Field label={t("from")} htmlFor="lv-from">
          <Input id="lv-from" name="fromDate" type="date" defaultValue={today} required />
        </Field>
        <Field label={t("to")} htmlFor="lv-to">
          <Input id="lv-to" name="toDate" type="date" defaultValue={today} required />
        </Field>
      </div>
      <Field label={t("reason")} htmlFor="lv-reason">
        <Textarea id="lv-reason" name="reason" maxLength={500} rows={2} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton>{t("submit")}</SubmitButton>
    </form>
  );
}
