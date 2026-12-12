"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { resetUserPin } from "../../actions";

export function ResetPinForm({ userId }: { userId: number }) {
  const t = useTranslations("settings.users");
  const [state, action] = useActionState(resetUserPin, undefined);
  return (
    <form action={action} className="space-y-3 p-4" key={state?.nonce}>
      <input type="hidden" name="id" value={userId} />
      <Field label={t("tempPin")} htmlFor="reset-pin">
        <Input id="reset-pin" name="pin" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} required autoComplete="off" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton variant="secondary">{t("resetPin")}</SubmitButton>
    </form>
  );
}
