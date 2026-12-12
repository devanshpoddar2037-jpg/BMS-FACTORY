"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { saveDepartment } from "../actions";

export function DepartmentForm({ dep }: { dep?: { id: number; name: string } }) {
  const t = useTranslations("settings.departments");
  const [state, action] = useActionState(saveDepartment, undefined);
  return (
    <form action={action} className="flex-1 space-y-2" key={dep ? undefined : state?.nonce}>
      {dep && <input type="hidden" name="id" value={dep.id} />}
      <div className="flex gap-2">
        <Input name="name" defaultValue={dep?.name} required maxLength={80} placeholder={t("placeholder")} aria-label={t("name")} />
        <SubmitButton variant={dep ? "secondary" : "primary"}>{dep ? t("save") : t("add")}</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
