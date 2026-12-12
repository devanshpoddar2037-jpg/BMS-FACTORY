"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Checkbox, Field, Input, Select } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { createUser, updateUser } from "../actions";

type Opt = { id: number; name: string };
type UserValues = {
  id: number;
  employeeId: string;
  name: string;
  phone: string | null;
  role: "admin" | "supervisor" | "worker";
  departmentId: number | null;
  supervisorId: number | null;
  canLogProduction: boolean;
  active: boolean;
  language: string;
};

export function UserForm({
  user,
  departments,
  supervisors,
  shifts,
  today,
}: {
  user?: UserValues;
  departments: Opt[];
  supervisors: Opt[];
  shifts?: Opt[];
  today: string;
}) {
  const t = useTranslations("settings.users");
  const tr = useTranslations("roles");
  const [state, action] = useActionState(user ? updateUser : createUser, undefined);

  return (
    <form action={action} className="space-y-4 p-4">
      {user && <input type="hidden" name="id" value={user.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("employeeId")} htmlFor="employeeId" hint={t("employeeIdHint")}>
          <Input id="employeeId" name="employeeId" defaultValue={user?.employeeId} required className="uppercase" maxLength={20} />
        </Field>
        <Field label={t("name")} htmlFor="name">
          <Input id="name" name="name" defaultValue={user?.name} required maxLength={100} />
        </Field>
        <Field label={t("phone")} htmlFor="phone">
          <Input id="phone" name="phone" type="tel" defaultValue={user?.phone ?? ""} maxLength={20} />
        </Field>
        <Field label={t("role")} htmlFor="role">
          <Select id="role" name="role" defaultValue={user?.role ?? "worker"}>
            {(["worker", "supervisor", "admin"] as const).map((r) => (
              <option key={r} value={r}>
                {tr(r)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("department")} htmlFor="departmentId">
          <Select id="departmentId" name="departmentId" defaultValue={user?.departmentId ?? ""}>
            <option value="">—</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("supervisor")} htmlFor="supervisorId" hint={t("supervisorHint")}>
          <Select id="supervisorId" name="supervisorId" defaultValue={user?.supervisorId ?? ""}>
            <option value="">—</option>
            {supervisors
              .filter((s) => s.id !== user?.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={t("language")} htmlFor="language">
          <Select id="language" name="language" defaultValue={user?.language ?? "hi"}>
            <option value="en">English</option>
            <option value="hi">हिंदी</option>
          </Select>
        </Field>
        {!user && (
          <Field label={t("initialPin")} htmlFor="pin" hint={t("initialPinHint")}>
            <Input id="pin" name="pin" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} required autoComplete="off" />
          </Field>
        )}
        {!user && shifts && (
          <>
            <Field label={t("shift")} htmlFor="shiftId">
              <Select id="shiftId" name="shiftId" defaultValue="">
                <option value="">—</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("shiftFrom")} htmlFor="shiftFrom">
              <Input id="shiftFrom" name="shiftFrom" type="date" defaultValue={today} />
            </Field>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-6">
        <Checkbox name="canLogProduction" defaultChecked={user?.canLogProduction ?? true} label={t("canLogProduction")} />
        {user ? (
          <Checkbox name="active" defaultChecked={user.active} label={t("activeLabel")} />
        ) : (
          <input type="hidden" name="active" value="on" />
        )}
      </div>
      <FormMessage state={state} />
      <SubmitButton>{user ? t("save") : t("create")}</SubmitButton>
    </form>
  );
}
