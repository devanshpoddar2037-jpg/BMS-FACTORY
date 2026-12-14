"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input, Select } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { logProduction, updateProduction } from "./actions";

type Product = { id: number; name: string; unit: string };
type Shift = { id: number; name: string };
type Entry = { id: number; productId: number; quantity: number; date: string; shiftId: number | null; notes: string | null };

export function EntryForm({
  products,
  shifts,
  today,
  minDate,
  defaultShiftId,
  entry,
}: {
  products: Product[];
  shifts: Shift[];
  today: string;
  minDate?: string;
  defaultShiftId?: number | null;
  entry?: Entry;
}) {
  const t = useTranslations("production.form");
  const [state, action] = useActionState(entry ? updateProduction : logProduction, undefined);
  const [productId, setProductId] = useState<string>(entry ? String(entry.productId) : "");
  const unit = products.find((p) => String(p.id) === productId)?.unit;

  return (
    <form action={action} className="space-y-4 p-4" key={entry ? undefined : state?.nonce}>
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <Field label={t("product")} htmlFor="productId">
        <Select id="productId" name="productId" required value={productId} onChange={(e) => setProductId(e.target.value)}>
          <option value="" disabled>
            {t("chooseProduct")}
          </option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.unit})
            </option>
          ))}
        </Select>
      </Field>
      <Field label={unit ? t("quantityIn", { unit }) : t("quantity")} htmlFor="quantity">
        <Input
          id="quantity"
          name="quantity"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          required
          defaultValue={entry?.quantity}
          className="text-lg font-semibold"
        />
      </Field>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <Field label={t("date")} htmlFor="date">
          <Input id="date" name="date" type="date" required defaultValue={entry?.date ?? today} max={today} min={minDate} />
        </Field>
        <Field label={t("shift")} htmlFor="shiftId">
          <Select id="shiftId" name="shiftId" defaultValue={entry ? (entry.shiftId ?? "") : (defaultShiftId ?? "")}>
            <option value="">—</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t("notes")} htmlFor="notes">
        <Input id="notes" name="notes" maxLength={500} defaultValue={entry?.notes ?? ""} placeholder={t("notesPlaceholder")} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full">
        {entry ? t("save") : t("submit")}
      </SubmitButton>
    </form>
  );
}
