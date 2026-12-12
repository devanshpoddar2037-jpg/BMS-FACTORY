"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { runDailyJobsNow } from "../actions";

export function RunJobs() {
  const t = useTranslations("settings.factory");
  const [state, action] = useActionState(runDailyJobsNow, undefined);
  return (
    <form action={action} className="space-y-3 p-4">
      <p className="text-sm text-slate-600">{t("jobsHint")}</p>
      <FormMessage state={state} />
      <SubmitButton variant="secondary" pendingLabel={t("jobsRunning")}>
        {t("jobsRun")}
      </SubmitButton>
    </form>
  );
}
