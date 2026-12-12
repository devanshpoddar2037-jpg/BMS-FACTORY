import { getTranslations } from "next-intl/server";
import { asc, count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { departments, users } from "@/db/schema";
import { Button, Card, CardHeader } from "@/components/ui";
import { deleteDepartment } from "../actions";
import { DepartmentForm } from "./department-form";

export default async function DepartmentsPage() {
  const t = await getTranslations("settings.departments");
  const db = await getDb();
  const rows = await db
    .select({ id: departments.id, name: departments.name, people: count(users.id) })
    .from(departments)
    .leftJoin(users, eq(users.departmentId, departments.id))
    .groupBy(departments.id)
    .orderBy(asc(departments.name));

  return (
    <Card className="max-w-2xl">
      <CardHeader title={t("title")} />
      <ul className="divide-y divide-slate-100">
        {rows.map((d) => (
          <li key={d.id} className="flex items-start gap-2 px-4 py-3">
            <DepartmentForm dep={d} />
            <span className="whitespace-nowrap pt-3 text-xs text-slate-500">{t("people", { count: d.people })}</span>
            {d.people === 0 && (
              <form action={deleteDepartment}>
                <input type="hidden" name="id" value={d.id} />
                <Button variant="ghost" className="text-red-700">
                  {t("delete")}
                </Button>
              </form>
            )}
          </li>
        ))}
        <li className="bg-slate-50/60 px-4 py-3">
          <DepartmentForm />
        </li>
      </ul>
    </Card>
  );
}
