import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { departments, shiftAssignments, shifts, users } from "@/db/schema";
import { supervisorOptions } from "@/lib/queries/people";
import { formatDate, localDate } from "@/lib/time";
import { Alert, Badge, Button, Card, CardHeader } from "@/components/ui";
import { UserForm } from "../user-form";
import { ResetPinForm } from "./reset-pin-form";
import { RemovePerson } from "./remove-person";
import { removalInfo } from "@/lib/queries/user-removal";
import { requireRole } from "@/lib/auth";
import { AssignShiftForm } from "../../shifts/assign-shift-form";
import { deleteShiftAssignment } from "../../actions";

export default async function EditUserPage({ params, searchParams }: PageProps<"/settings/users/[id]">) {
  const { id } = await params;
  const { created } = await searchParams;
  const userId = Number(id);
  if (!Number.isInteger(userId)) notFound();
  const me = await requireRole("admin");
  const t = await getTranslations();
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) notFound();

  const [deps, sups, shiftRows, assignments, removal] = await Promise.all([
    db.select({ id: departments.id, name: departments.name }).from(departments).orderBy(asc(departments.name)),
    supervisorOptions(),
    db.select().from(shifts).where(eq(shifts.active, true)).orderBy(asc(shifts.startTime)),
    db
      .select({
        id: shiftAssignments.id,
        fromDate: shiftAssignments.fromDate,
        toDate: shiftAssignments.toDate,
        shift: shifts.name,
        start: shifts.startTime,
        end: shifts.endTime,
      })
      .from(shiftAssignments)
      .innerJoin(shifts, eq(shifts.id, shiftAssignments.shiftId))
      .where(eq(shiftAssignments.userId, userId))
      .orderBy(desc(shiftAssignments.fromDate)),
    removalInfo(userId, db),
  ]);
  const today = localDate();
  const locale = u.language;

  return (
    <div className="space-y-4">
      {created && <Alert tone="green">{t("success.userCreated", { name: u.name })}</Alert>}
      <Card className="max-w-3xl">
        <CardHeader title={u.name} sub={u.employeeId} />
        <UserForm
          key={`${u.active}`}
          user={{ ...u, role: u.role }}
          departments={deps}
          supervisors={sups}
          today={today}
        />
      </Card>

      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={t("settings.users.shifts")} />
          <ul className="divide-y divide-slate-100 text-sm">
            {assignments.length === 0 && <li className="px-4 py-3 text-slate-500">{t("settings.users.noShift")}</li>}
            {assignments.map((a) => {
              const current = a.fromDate <= today && (!a.toDate || a.toDate >= today);
              return (
                <li key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div>
                    <p className="font-medium">
                      {a.shift} <span className="font-normal text-slate-500">({a.start}–{a.end})</span>{" "}
                      {current && <Badge tone="green">{t("settings.users.current")}</Badge>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(a.fromDate, locale)} → {a.toDate ? formatDate(a.toDate, locale) : t("settings.users.ongoing")}
                    </p>
                  </div>
                  <form action={deleteShiftAssignment}>
                    <input type="hidden" name="id" value={a.id} />
                    <Button variant="ghost" size="sm" className="text-red-700">
                      {t("common.delete")}
                    </Button>
                  </form>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-slate-100">
            <AssignShiftForm shifts={shiftRows} people={[{ id: u.id, name: u.name }]} fixedUser today={today} />
          </div>
        </Card>

        <Card>
          <CardHeader title={t("settings.users.resetPin")} sub={t("settings.users.resetPinHint")} />
          <ResetPinForm userId={u.id} />
        </Card>
      </div>

      <Card className="max-w-3xl">
        <CardHeader title={t("settings.users.remove.title")} />
        <RemovePerson
          userId={u.id}
          employeeId={u.employeeId}
          name={u.name}
          active={u.active}
          isSelf={u.id === me.id}
          info={removal}
        />
      </Card>
    </div>
  );
}
