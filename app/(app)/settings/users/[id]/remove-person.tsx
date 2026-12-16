"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import type { RemovalInfo } from "@/lib/queries/user-removal";
import { deleteUser, setUserActive } from "../../actions";

export function RemovePerson({
  userId,
  employeeId,
  name,
  active,
  isSelf,
  info,
}: {
  userId: number;
  employeeId: string;
  name: string;
  active: boolean;
  isSelf: boolean;
  info: RemovalInfo;
}) {
  const t = useTranslations("settings.users.remove");
  const [activeState, activeAction] = useActionState(setUserActive, undefined);
  const [deleteState, deleteAction] = useActionState(deleteUser, undefined);
  const [confirming, setConfirming] = useState(false);

  if (isSelf) return <p className="p-4 text-sm text-slate-600">{t("self")}</p>;

  const own = Object.entries(info.own).filter(([, v]) => v > 0);
  const blockers = Object.entries(info.blockers).filter(([, v]) => v > 0);

  return (
    <div className="divide-y divide-slate-200">
      <form action={activeAction} className="space-y-3 p-4">
        <input type="hidden" name="id" value={userId} />
        <input type="hidden" name="active" value={active ? "0" : "1"} />
        <h3 className="font-semibold text-slate-900">{active ? t("deactivateTitle") : t("reactivateTitle")}</h3>
        <p className="text-sm text-slate-600">{active ? t("deactivateHint") : t("reactivateHint")}</p>
        <FormMessage state={activeState} />
        <SubmitButton variant="secondary">{active ? t("deactivate") : t("reactivate")}</SubmitButton>
      </form>

      <div className="space-y-3 p-4">
        <h3 className="font-semibold text-slate-900">{t("deleteTitle")}</h3>
        {info.blocked ? (
          <>
            <Alert tone="amber">
              <p>{t("blocked", { name })}</p>
              <ul className="mt-2 list-disc pl-5">
                {blockers.map(([k, v]) => (
                  <li key={k}>{t(`blockers.${k}`, { count: v })}</li>
                ))}
              </ul>
            </Alert>
            <p className="text-sm text-slate-600">{t("blockedHint")}</p>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600">{t("deleteHint")}</p>
            {own.length > 0 && (
              <ul className="list-disc pl-5 text-sm text-slate-700">
                {own.map(([k, v]) => (
                  <li key={k}>{t(`own.${k}`, { count: v })}</li>
                ))}
              </ul>
            )}
            {!confirming ? (
              <Button type="button" variant="danger" onClick={() => setConfirming(true)}>
                {t("delete")}
              </Button>
            ) : (
              <form action={deleteAction} className="space-y-3">
                <input type="hidden" name="id" value={userId} />
                <Field label={t("confirmLabel", { employeeId })} htmlFor="delete-confirm">
                  <Input id="delete-confirm" name="confirm" autoComplete="off" autoCapitalize="characters" required />
                </Field>
                <FormMessage state={deleteState} />
                <div className="flex flex-wrap gap-2">
                  <SubmitButton variant="danger" pendingLabel={t("deleting")}>
                    {t("deleteConfirm", { name })}
                  </SubmitButton>
                  <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
                    {t("cancel")}
                  </Button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
