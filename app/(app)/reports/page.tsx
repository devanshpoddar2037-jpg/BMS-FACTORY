import { getTranslations } from "next-intl/server";
import { CalendarCheck, Factory, ListChecks } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { addDays, isValidDateStr, localDate } from "@/lib/time";
import { Button, Card, CardHeader, Input, PageHeader } from "@/components/ui";
import { buttonClass } from "@/components/ui";

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const me = await requireRole("admin", "supervisor");
  const sp = await searchParams;
  const today = localDate();
  const monthStart = today.slice(0, 8) + "01";
  const from = typeof sp.from === "string" && isValidDateStr(sp.from) ? sp.from : monthStart;
  const to = typeof sp.to === "string" && isValidDateStr(sp.to) ? sp.to : today;
  const t = await getTranslations("reports");
  const q = `from=${from}&to=${to}`;
  const items = [
    { type: "attendance", icon: CalendarCheck },
    { type: "tasks", icon: ListChecks },
    { type: "production", icon: Factory },
  ] as const;

  const presets = [
    { label: t("thisMonth"), from: monthStart, to: today },
    { label: t("last7"), from: addDays(today, -6), to: today },
    { label: t("last30"), from: addDays(today, -29), to: today },
  ];

  return (
    <>
      <PageHeader title={t("title")} sub={me.role === "admin" ? t("subAll") : t("subTeam")} />
      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-2 p-3">
          <label className="text-xs text-slate-500">
            {t("from")}
            <Input type="date" name="from" defaultValue={from} max={today} className="mt-1 h-9" />
          </label>
          <label className="text-xs text-slate-500">
            {t("to")}
            <Input type="date" name="to" defaultValue={to} max={today} className="mt-1 h-9" />
          </label>
          <Button variant="secondary" size="sm">
            {t("apply")}
          </Button>
          <div className="flex flex-wrap gap-1">
            {presets.map((p) => (
              <a key={p.label} href={`/reports?from=${p.from}&to=${p.to}`} className={buttonClass("ghost", "sm")}>
                {p.label}
              </a>
            ))}
          </div>
        </form>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        {items.map(({ type, icon: Icon }) => (
          <Card key={type}>
            <CardHeader title={t(`${type}.title`)} />
            <div className="space-y-3 p-4">
              <Icon className="size-8 text-brand-700" aria-hidden />
              <p className="text-sm text-slate-600">{t(`${type}.desc`)}</p>
              <a href={`/api/export/${type}?${q}`} className={buttonClass("primary", "md", "w-full")} download>
                {t("download")}
              </a>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
