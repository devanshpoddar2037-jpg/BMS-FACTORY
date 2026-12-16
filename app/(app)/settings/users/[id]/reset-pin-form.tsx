"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { resetUserPin } from "../../actions";

export function ResetPinForm({ userId }: { userId: number }) {
  const t = useTranslations("settings.users");
  const [state, action] = useActionState(resetUserPin, undefined);
  const generatedPin = state?.success === "pinGenerated" ? String(state.params?.pin ?? "") : null;
  return (
    <form action={action} className="space-y-3 p-4" key={state?.nonce}>
      <input type="hidden" name="id" value={userId} />
      {generatedPin ? (
        <div className="border-l-4 border-emerald-700 bg-emerald-50 p-3 text-emerald-950" role="status">
          <p className="text-sm">{t("generatedFor", { name: String(state?.params?.name ?? "") })}</p>
          <p className="figure my-1 text-4xl tracking-[0.2em] text-slate-900">{generatedPin}</p>
          <p className="text-sm">{t("generatedHint")}</p>
        </div>
      ) : (
        <FormMessage state={state} />
      )}
      <Field label={t("tempPin")} htmlFor="reset-pin">
        <Input id="reset-pin" name="pin" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} required autoComplete="off" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="secondary">{t("resetPin")}</SubmitButton>
        <SubmitButton variant="primary" name="generate" value="1" formNoValidate pendingLabel={t("generating")}>
          {t("generatePin")}
        </SubmitButton>
      </div>
    </form>
  );
}
