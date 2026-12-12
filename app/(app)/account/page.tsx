import { getTranslations } from "next-intl/server";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/db";
import { departments, users } from "@/db/schema";
import { Card, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { LanguageToggle } from "@/components/language-toggle";

export default async function AccountPage() {
  const me = await requireUser();
  const t = await getTranslations();
  const db = await getDb();
  const [row] = await db
    .select({ phone: users.phone, department: departments.name })
    .from(users)
    .leftJoin(departments, eq(departments.id, users.departmentId))
    .where(eq(users.id, me.id));
  const [sup] = me.supervisorId
    ? await db.select({ name: users.name }).from(users).where(eq(users.id, me.supervisorId))
    : [];

  const rows: [string, string][] = [
    [t("account.employeeId"), me.employeeId],
    [t("account.role"), t(`roles.${me.role}`)],
    [t("account.department"), row?.department ?? "—"],
    [t("account.supervisor"), sup?.name ?? "—"],
    [t("account.phone"), row?.phone ?? "—"],
  ];

  return (
    <>
      <PageHeader title={t("account.title")} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={me.name} />
          <dl className="divide-y divide-slate-100 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-slate-500">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card>
          <CardHeader title={t("account.preferences")} />
          <div className="space-y-4 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-700">{t("account.language")}</span>
              <LanguageToggle />
            </div>
            <LinkButton href="/change-pin" variant="secondary" className="w-full">
              {t("account.changePin")}
            </LinkButton>
          </div>
        </Card>
      </div>
    </>
  );
}
