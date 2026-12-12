import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { canReviewAttendanceOf } from "@/lib/permissions";
import { pendingLeaves, teamDay, type DayStatus } from "@/lib/queries/attendance";
import { formatDate, formatTime, isValidDateStr, localDate, TZ } from "@/lib/time";
import { Badge, Button, Card, CardHeader, Input, PageHeader, TabLinks, type Tone } from "@/components/ui";
import { reviewLeave, clearFlag } from "../actions";
import { CorrectForm } from "./correct-form";

const tone: Record<DayStatus, Tone> = {
  present: "green",
  late: "amber",
  absent: "red",
  on_leave: "purple",
  not_in: "slate",
  no_shift: "slate",
};

function hm(d: Date | null) {
  if (!d) return null;
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

export default async function TeamAttendancePage({ searchParams }: PageProps<"/attendance/team">) {
  const me = await requireRole("admin", "supervisor");
  const { date: rawDate } = await searchParams;
  const today = localDate();
  const date = typeof rawDate === "string" && isValidDateStr(rawDate) && rawDate <= today ? rawDate : today;
  const [t, tl, ts, locale, rows, leaves] = await Promise.all([
    getTranslations("attendance"),
    getTranslations("leave"),
    getTranslations("dayStatus"),
    getLocale(),
    teamDay(me, date),
    pendingLeaves(me),
  ]);

  return (
    <>
      <PageHeader title={t("title")} />
      <TabLinks
        tabs={[
          { href: "/attendance", label: t("tabMine"), active: false },
          { href: "/attendance/team", label: t("tabTeam"), active: true },
        ]}
      />

      {leaves.length > 0 && (
        <Card className="mb-4">
          <CardHeader title={tl("pendingTitle", { count: leaves.length })} />
          <ul className="divide-y divide-slate-100 text-sm">
            {leaves.map(({ req, name }) => (
              <li key={req.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <p className="font-medium">{name}</p>
                  <p className="text-slate-600">
                    {formatDate(req.fromDate, locale)}
                    {req.toDate !== req.fromDate && ` – ${formatDate(req.toDate, locale)}`}
                    {req.reason && <span className="text-slate-500"> · {req.reason}</span>}
                  </p>
                </div>
                <form action={reviewLeave} className="flex gap-2">
                  <input type="hidden" name="id" value={req.id} />
                  <Button name="decision" value="approve" variant="success" size="sm">
                    {tl("approve")}
                  </Button>
                  <Button name="decision" value="reject" variant="secondary" size="sm">
                    {tl("reject")}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <h2 className="font-semibold">{date === today ? t("team.today") : formatDate(date, locale)}</h2>
          <form className="flex gap-2">
            <Input type="date" name="date" defaultValue={date} max={today} className="h-9" aria-label={t("team.pickDate")} />
            <Button variant="secondary" size="sm">
              {t("team.show")}
            </Button>
          </form>
        </div>
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => {
            const canEdit = canReviewAttendanceOf(me, r);
            return (
              <li key={r.id}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {r.name} <span className="font-mono text-xs text-slate-400">{r.employeeId}</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {r.shift ? `${r.shift.name} ${r.shift.startTime}–${r.shift.endTime}` : t("team.noShift")}
                        {r.record?.checkInAt && ` · ${t("team.in")} ${formatTime(r.record.checkInAt, locale)}`}
                        {r.record?.checkOutAt && ` · ${t("team.out")} ${formatTime(r.record.checkOutAt, locale)}`}
                        {r.record?.checkInDistanceM != null && ` · ${t("team.distance", { m: r.record.checkInDistanceM })}`}
                      </p>
                      {r.record?.editReason && (
                        <p className="text-xs text-slate-500">{t("team.edited", { reason: r.record.editReason })}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {r.record?.flagged && (
                        <Badge tone="amber">
                          <AlertTriangle className="mr-1 size-3" />
                          {t("team.noGps")}
                        </Badge>
                      )}
                      <Badge tone={tone[r.status]}>{ts(r.status)}</Badge>
                    </div>
                  </summary>
                  {canEdit && (
                    <>
                      {r.record?.flagged && (
                        <form action={clearFlag} className="px-4 pb-2">
                          <input type="hidden" name="id" value={r.record.id} />
                          <Button size="sm" variant="secondary">
                            {t("team.markReviewed")}
                          </Button>
                        </form>
                      )}
                      <CorrectForm
                        userId={r.id}
                        date={date}
                        status={r.record?.status ?? null}
                        checkIn={hm(r.record?.checkInAt ?? null)}
                        checkOut={hm(r.record?.checkOutAt ?? null)}
                      />
                    </>
                  )}
                </details>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
