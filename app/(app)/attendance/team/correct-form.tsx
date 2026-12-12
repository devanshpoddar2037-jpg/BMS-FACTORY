"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Input, Select } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { correctAttendance } from "../actions";

export function CorrectForm({
  userId,
  date,
  status,
  checkIn,
  checkOut,
}: {
  userId: number;
  date: string;
  status: string | null;
  checkIn: string | null;
  checkOut: string | null;
}) {
  const t = useTranslations("attendance.team");
  const ta = useTranslations("attendanceStatus");
  const [state, action] = useActionState(correctAttendance, undefined);
  return (
    <form action={action} className="space-y-2 bg-slate-50 px-4 py-3">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="date" value={date} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="text-xs text-slate-500">
          {t("status")}
          <Select name="status" defaultValue={status ?? "present"} className="mt-1">
            {(["present", "late", "absent", "on_leave"] as const).map((s) => (
              <option key={s} value={s}>
                {ta(s)}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-xs text-slate-500">
          {t("in")}
          <Input name="checkIn" type="time" defaultValue={checkIn ?? ""} className="mt-1" />
        </label>
        <label className="text-xs text-slate-500">
          {t("out")}
          <Input name="checkOut" type="time" defaultValue={checkOut ?? ""} className="mt-1" />
        </label>
        <label className="col-span-2 text-xs text-slate-500 sm:col-span-1">
          {t("reason")}
          <Input name="reason" required minLength={3} maxLength={500} placeholder={t("reasonPlaceholder")} className="mt-1" />
        </label>
      </div>
      <FormMessage state={state} />
      <SubmitButton size="sm" variant="secondary">
        {t("saveCorrection")}
      </SubmitButton>
    </form>
  );
}
