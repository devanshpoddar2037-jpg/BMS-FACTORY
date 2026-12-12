import { getTranslations } from "next-intl/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { departments, shifts } from "@/db/schema";
import { supervisorOptions } from "@/lib/queries/people";
import { localDate } from "@/lib/time";
import { Card, CardHeader } from "@/components/ui";
import { UserForm } from "../user-form";

export default async function NewUserPage() {
  const t = await getTranslations("settings.users");
  const db = await getDb();
  const [deps, sups, shiftRows] = await Promise.all([
    db.select({ id: departments.id, name: departments.name }).from(departments).orderBy(asc(departments.name)),
    supervisorOptions(),
    db.select({ id: shifts.id, name: shifts.name }).from(shifts).where(eq(shifts.active, true)).orderBy(asc(shifts.startTime)),
  ]);
  return (
    <Card className="max-w-3xl">
      <CardHeader title={t("add")} />
      <UserForm departments={deps} supervisors={sups} shifts={shiftRows} today={localDate()} />
    </Card>
  );
}
