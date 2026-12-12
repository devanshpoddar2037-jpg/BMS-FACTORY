"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Checkbox, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { saveProduct } from "../actions";

export function ProductForm({ product }: { product?: { id: number; name: string; unit: string; active: boolean } }) {
  const t = useTranslations("settings.products");
  const [state, action] = useActionState(saveProduct, undefined);
  return (
    <form action={action} className="space-y-2 px-4 py-3" key={product ? undefined : state?.nonce}>
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid grid-cols-[1fr_6rem] items-end gap-2 sm:grid-cols-[1fr_7rem_auto_auto]">
        <label className="text-xs text-slate-500">
          {t("name")}
          <Input name="name" defaultValue={product?.name} required maxLength={100} className="mt-1" />
        </label>
        <label className="text-xs text-slate-500">
          {t("unit")}
          <Input name="unit" defaultValue={product?.unit} required maxLength={20} list="units" placeholder="L" className="mt-1" />
        </label>
        {product ? (
          <div className="pb-3">
            <Checkbox name="active" defaultChecked={product.active} label={t("active")} />
          </div>
        ) : (
          <input type="hidden" name="active" value="on" />
        )}
        <SubmitButton variant={product ? "secondary" : "primary"}>{product ? t("save") : t("add")}</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
