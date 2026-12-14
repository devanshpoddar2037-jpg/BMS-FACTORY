import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDb } from "@/db";
import { attendance, leaveRequests } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { isManager } from "@/lib/permissions";
import { daysInMonth, formatDate, formatTime, localDate, weekdayOf } from "@/lib/time";
import { Badge, Button, Card, CardHeader, PageHeader, TabLinks } from "@/components/ui";
import { cn } from "@/lib/cn";
import { LeaveForm } from "./leave-form";
import { cancelLeave } from "./actions";

const cellTone = {
  // Present is the normal day, so it stays plain ink; only late and absent get colour.
  present: "bg-slate-900 text-white",
  late: "bg-amber-400 text-slate-900",
  absent: "bg-signal text-white",
  on_leave: "bg-slate-300 text-slate-900",
} as const;

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export default async function AttendancePage({ searchParams }: PageProps<"/attendance">) {
  const me = await requireUser();
  const { month: rawMonth } = await searchParams;
  const today = localDate();
  const month = typeof rawMonth === "string" && /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : today.slice(0, 7);
  const first = `${month}-01`;
  const last = `${month}-${String(daysInMonth(first)).padStart(2, "0")}`;
  const [t, ta, tw, locale] = await Promise.all([
    getTranslations("attendance"),
    getTranslations("attendanceStatus"),
    getTranslations("weekdays"),
    getLocale(),
  ]);
  const db = await getDb();
  const [records, leaves] = await Promise.all([
    db
      .select()
      .from(attendance)
      .where(and(eq(attendance.userId, me.id), gte(attendance.date, first), lte(attendance.date, last))),
    db.select().from(leaveRequests).where(eq(leaveRequests.userId, me.id)).orderBy(desc(leaveRequests.fromDate)).limit(10),
  ]);
  const byDate = new Map(records.map((r) => [r.date, r]));
  const totals = { present: 0, late: 0, absent: 0, on_leave: 0 };
  for (const r of records) totals[r.status]++;

  const days = Array.from({ length: daysInMonth(first) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const lead = (weekdayOf(first) + 6) % 7; // Monday-first grid
  const monthLabel = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(first + "T00:00:00Z"),
  );

  return (
    <>
      <PageHeader title={t("title")} />
      {isManager(me) && (
        <TabLinks
          tabs={[
            { href: "/attendance", label: t("tabMine"), active: true },
            { href: "/attendance/team", label: t("tabTeam"), active: false },
          ]}
        />
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <Link href={`/attendance?month=${shiftMonth(month, -1)}`} className="p-1.5 hover:bg-slate-100" aria-label={t("prevMonth")}>
              <ChevronLeft className="size-5" />
            </Link>
            <h2 className="font-semibold capitalize">{monthLabel}</h2>
            <Link
              href={`/attendance?month=${shiftMonth(month, 1)}`}
              className={cn("p-1.5 hover:bg-slate-100", month >= today.slice(0, 7) && "pointer-events-none opacity-30")}
              aria-label={t("nextMonth")}
            >
              <ChevronRight className="size-5" />
            </Link>
          </div>
          <div className="grid grid-cols-4 gap-2 p-3 text-center sm:grid-cols-4">
            {(Object.keys(totals) as (keyof typeof totals)[]).map((k) => (
              <div key={k} className={cn("px-2 py-2", cellTone[k])}>
                <p className="figure text-2xl">{totals[k]}</p>
                <p className="text-xs font-medium">{ta(k)}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 px-3 pb-3 text-center text-xs">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <div key={d} className="py-1 font-medium text-slate-500">
                {tw(String(d))}
              </div>
            ))}
            {Array.from({ length: lead }).map((_, i) => (
              <div key={`l${i}`} />
            ))}
            {days.map((d) => {
              const r = byDate.get(d);
              return (
                <div
                  key={d}
                  title={r ? ta(r.status) : undefined}
                  className={cn(
                    "flex aspect-square flex-col items-center justify-center",
                    r ? cellTone[r.status] : d > today ? "text-slate-300" : "bg-slate-50 text-slate-500",
                    d === today && "ring-2 ring-slate-900 ring-offset-2",
                  )}
                >
                  <span className="font-semibold">{Number(d.slice(8))}</span>
                  {r?.checkInAt && <span className="hidden text-[10px] leading-tight sm:block">{formatTime(r.checkInAt, locale)}</span>}
                </div>
              );
            })}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("requestLeave")} />
            <LeaveForm today={today} />
          </Card>
          <Card>
            <CardHeader title={t("myLeave")} />
            {leaves.length === 0 ? (
              <p className="px-4 py-4 text-sm text-slate-500">{t("noLeave")}</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {leaves.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <p className="font-medium">
                        {formatDate(l.fromDate, locale)}
                        {l.toDate !== l.fromDate && ` – ${formatDate(l.toDate, locale)}`}
                      </p>
                      {l.reason && <p className="text-xs text-slate-500">{l.reason}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={l.status === "approved" ? "green" : l.status === "rejected" ? "red" : "amber"}>
                        {t(`leaveStatus.${l.status}`)}
                      </Badge>
                      {l.status === "pending" && (
                        <form action={cancelLeave}>
                          <input type="hidden" name="id" value={l.id} />
                          <Button variant="ghost" size="sm">
                            {t("cancel")}
                          </Button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
