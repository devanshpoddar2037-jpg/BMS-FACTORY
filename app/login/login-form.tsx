"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Card, Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { loginAction } from "./actions";

export function LoginForm() {
  const t = useTranslations("login");
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <Card className="p-5">
      <form action={action} className="space-y-4">
        <Field label={t("employeeId")} htmlFor="employeeId">
          <Input
            id="employeeId"
            name="employeeId"
            autoComplete="username"
            autoCapitalize="characters"
            required
            className="uppercase"
            placeholder="EMP001"
          />
        </Field>
        <Field label={t("pin")} htmlFor="pin">
          <Input
            id="pin"
            name="pin"
            type="password"
            inputMode="numeric"
            pattern="[0-9]{4,6}"
            maxLength={6}
            autoComplete="current-password"
            required
            className="tracking-[0.5em]"
          />
        </Field>
        <FormMessage state={state} />
        <SubmitButton size="lg" className="w-full" pendingLabel={t("signingIn")}>
          {t("submit")}
        </SubmitButton>
      </form>
    </Card>
  );
}
