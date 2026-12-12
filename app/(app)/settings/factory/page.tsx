import { getTranslations } from "next-intl/server";
import { getSettings } from "@/lib/settings";
import { Card, CardHeader } from "@/components/ui";
import { FactoryForm } from "./factory-form";
import { RunJobs } from "./run-jobs";

export default async function FactorySettingsPage() {
  const t = await getTranslations("settings.factory");
  const s = await getSettings();
  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader title={t("title")} />
        <FactoryForm s={s} />
      </Card>
      <Card>
        <CardHeader title={t("jobsTitle")} sub={s.lastDailyJobDate ? t("jobsLast", { date: s.lastDailyJobDate }) : undefined} />
        <RunJobs />
      </Card>
    </div>
  );
}
