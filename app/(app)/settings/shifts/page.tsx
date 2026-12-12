import { getTranslations } from "next-intl/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { shiftAssignments, shifts, users } from "@/db/schema";
import { activeAssignment } from "@/lib/attendance-rules";
import { localDate } from "@/lib/time";
import { Card, CardHeader } from "@/components/ui";
import { ShiftRowForm } from "./shift-row-form";
import { AssignShiftForm } from "./assign-shift-form";

export default async function ShiftsPage() {
  const t = await getTranslations("settings.shifts");
  const db = await getDb();
  const today = localDate();
  const [shiftRows, people, assignments] = await Promise.all([
    db.select().from(shifts).orderBy(asc(shifts.startTime)),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
    db.select().from(shiftAssignments),
  ]);

  // Today's roster: who is on which shift
  const roster = new Map<number, string[]>();
  let unassigned: string[] = [];
  for (const p of people) {
    const a = activeAssignment(
      assignments.filter((x) => x.userId === p.id),
      today,
    );
    if (!a) unassigned.push(p.name);
    else roster.set(a.shiftId, [...(roster.get(a.shiftId) ?? []), p.name]);
  }
  unassigned = unassigned.sort();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title={t("title")} sub={t("hint")} />
        <div className="divide-y divide-slate-100">
          {shiftRows.map((s) => (
            <ShiftRowForm key={s.id} shift={s} />
          ))}
          <div className="bg-slate-50/60">
            <ShiftRowForm />
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader title={t("assignTitle")} sub={t("assignHint")} />
          <AssignShiftForm shifts={shiftRows.filter((s) => s.active)} people={people} today={today} />
        </Card>
        <Card>
          <CardHeader title={t("rosterToday")} />
          <ul className="divide-y divide-slate-100 text-sm">
            {shiftRows.map((s) => (
              <li key={s.id} className="px-4 py-2.5">
                <p className="font-medium">
                  {s.name} <span className="font-normal text-slate-500">({s.startTime}–{s.endTime})</span>
                </p>
                <p className="text-slate-600">{(roster.get(s.id) ?? []).join(", ") || "—"}</p>
              </li>
            ))}
            {unassigned.length > 0 && (
              <li className="px-4 py-2.5">
                <p className="font-medium text-amber-700">{t("noShift")}</p>
                <p className="text-slate-600">{unassigned.join(", ")}</p>
              </li>
            )}
          </ul>
        </Card>
      </div>
    </div>
  );
}
