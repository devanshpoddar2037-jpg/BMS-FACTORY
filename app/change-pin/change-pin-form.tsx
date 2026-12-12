"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Card, Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { changePinAction } from "./actions";

export function ChangePinForm() {
  const t = useTranslations("changePin");
  const [state, action] = useActionState(changePinAction, undefined);
  const pinProps = {
    type: "password",
    inputMode: "numeric",
    pattern: "[0-9]{4,6}",
    maxLength: 6,
    required: true,
    className: "tracking-[0.5em]",
  } as const;
  return (
    <Card className="p-5">
      <form action={action} className="space-y-4">
        <Field label={t("current")} htmlFor="current">
          <Input id="current" name="current" autoComplete="current-password" {...pinProps} />
        </Field>
        <Field label={t("new")} htmlFor="next" hint={t("hint")}>
          <Input id="next" name="next" autoComplete="new-password" {...pinProps} />
        </Field>
        <Field label={t("confirm")} htmlFor="confirm">
          <Input id="confirm" name="confirm" autoComplete="new-password" {...pinProps} />
        </Field>
        <FormMessage state={state} />
        <SubmitButton size="lg" className="w-full">
          {t("submit")}
        </SubmitButton>
      </form>
    </Card>
  );
}
