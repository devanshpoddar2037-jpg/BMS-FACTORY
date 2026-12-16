import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { departments, users } from "@/db/schema";
import { Alert, Badge, Card, LinkButton } from "@/components/ui";

export default async function UsersPage({ searchParams }: PageProps<"/settings/users">) {
  const { deleted } = await searchParams;
  const t = await getTranslations();
  const db = await getDb();
  const sup = alias(users, "sup");
  const rows = await db
    .select({
      id: users.id,
      employeeId: users.employeeId,
      name: users.name,
      role: users.role,
      active: users.active,
      lockedUntil: users.lockedUntil,
      department: departments.name,
      supervisor: sup.name,
    })
    .from(users)
    .leftJoin(departments, eq(departments.id, users.departmentId))
    .leftJoin(sup, eq(sup.id, users.supervisorId))
    .orderBy(asc(users.name));
  // Active people first, then alphabetical
  rows.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const now = new Date();

  return (
    <div className="space-y-4">
      {typeof deleted === "string" && <Alert tone="green">{t("success.userDeleted", { name: deleted })}</Alert>}
      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <p className="text-sm text-slate-500">{t("settings.users.count", { count: rows.length })}</p>
          <LinkButton href="/settings/users/new" size="sm">
            {t("settings.users.add")}
          </LinkButton>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">{t("common.name")}</th>
                <th className="px-4 py-2 font-medium">{t("settings.users.employeeId")}</th>
                <th className="px-4 py-2 font-medium">{t("settings.users.role")}</th>
                <th className="hidden px-4 py-2 font-medium md:table-cell">{t("settings.users.department")}</th>
                <th className="hidden px-4 py-2 font-medium md:table-cell">{t("settings.users.supervisor")}</th>
                <th className="px-4 py-2 font-medium">{t("common.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((u) => (
                <tr key={u.id} className={u.active ? "" : "text-slate-400"}>
                  <td className="px-4 py-2.5">
                    <Link href={`/settings/users/${u.id}`} className="font-medium text-brand-700 hover:underline">
                      {u.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs">{u.employeeId}</td>
                  <td className="px-4 py-2.5">{t(`roles.${u.role}`)}</td>
                  <td className="hidden px-4 py-2.5 md:table-cell">{u.department ?? "—"}</td>
                  <td className="hidden px-4 py-2.5 md:table-cell">{u.supervisor ?? "—"}</td>
                  <td className="px-4 py-2.5">
                    {!u.active ? (
                      <Badge>{t("common.inactive")}</Badge>
                    ) : u.lockedUntil && u.lockedUntil > now ? (
                      <Badge tone="red">{t("settings.users.locked")}</Badge>
                    ) : (
                      <Badge tone="green">{t("common.active")}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
