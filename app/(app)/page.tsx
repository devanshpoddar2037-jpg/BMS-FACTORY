import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { attendanceOn, openAttendance, workDayFor } from "@/lib/attendance";
import { isManager } from "@/lib/permissions";
import { pendingLeaveCount, teamDay } from "@/lib/queries/attendance";
import { isOverdue, myTasks, teamTasks } from "@/lib/queries/tasks";
import { formatDate, formatTime, localDate } from "@/lib/time";
import { Alert, Card, CardHeader, EmptyState, LinkButton } from "@/components/ui";
import { CheckInCard } from "@/components/check-in-card";
import { TaskCard } from "@/components/task-bits";
import { cn } from "@/lib/cn";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const me = await requireUser();
  const { pinChanged } = await searchParams;
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const now = new Date();
  const today = localDate(now);

  const [open, workDay, tasks] = await Promise.all([openAttendance(me.id, now), workDayFor(me.id, now), myTasks(me, "open")]);
  const record = open ?? (await attendanceOn(me.id, workDay.date));
  const state = open ? "in" : record?.checkInAt && record.checkOutAt ? "done" : "out";
  const shift = workDay.shift;

  // Tasks for today: overdue, due today, or no due date.
  const todays = tasks.filter((x) => !x.dueAt || localDate(x.dueAt) <= today).slice(0, 6);
  const later = tasks.length - todays.length;

  const manager = isManager(me);
  const [team, teamTaskList, pendingLeaves] = manager
    ? await Promise.all([teamDay(me, today), teamTasks(me), pendingLeaveCount(me)])
    : [[], [], 0];
  const counts = {
    present: team.filter((r) => r.status === "present").length,
    late: team.filter((r) => r.status === "late").length,
    absent: team.filter((r) => r.status === "absent").length,
    on_leave: team.filter((r) => r.status === "on_leave").length,
    not_in: team.filter((r) => r.status === "not_in").length,
  };
  const overdue = teamTaskList.filter((x) => isOverdue(x, now)).length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold sm:text-2xl">{t("common.today")}</h1>
        <p className="text-sm text-slate-500">{formatDate(today, locale)}</p>
      </div>
      {pinChanged && <Alert tone="green">{t("home.pinChanged")}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <CheckInCard
            state={state}
            shiftLabel={shift ? `${shift.name} · ${shift.startTime}–${shift.endTime}` : null}
            checkInTime={record?.checkInAt ? formatTime(record.checkInAt, locale) : null}
            checkOutTime={record?.checkOutAt ? formatTime(record.checkOutAt, locale) : null}
            status={record?.status ?? null}
          />

          {manager && (
            <Card>
              <CardHeader
                title={t("home.teamToday")}
                action={
                  <Link href="/attendance/team" className="text-sm text-brand-700 hover:underline">
                    {t("common.viewAll")}
                  </Link>
                }
              />
              <div className="grid grid-cols-3 gap-2 p-3 text-center">
                {(
                  [
                    // Only the counts that need action get a color, and only when they are not zero.
                    ["present", "text-slate-900"],
                    ["late", counts.late > 0 ? "text-amber-700" : "text-slate-900"],
                    ["absent", counts.absent > 0 ? "text-red-700" : "text-slate-900"],
                    ["on_leave", "text-slate-900"],
                    ["not_in", "text-slate-900"],
                  ] as const
                ).map(([k, cls]) => (
                  <div key={k} className="rounded-lg bg-slate-50 px-2 py-2">
                    <p className={cn("figure text-2xl font-medium", cls)}>{counts[k]}</p>
                    <p className="text-xs leading-tight text-slate-500">{t(`dayStatus.${k}`)}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-1 border-t border-slate-100 p-2">
                <QuickLink href="/team" label={t("home.overdueTasks")} value={overdue} warn={overdue > 0} />
                <QuickLink href="/attendance/team" label={t("home.pendingLeave")} value={pendingLeaves} warn={pendingLeaves > 0} />
              </div>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader
            title={t("home.myTasksToday")}
            action={
              <Link href="/tasks" className="text-sm text-brand-700 hover:underline">
                {t("common.viewAll")}
              </Link>
            }
          />
          {todays.length === 0 ? (
            <EmptyState>{t("home.noTasks")}</EmptyState>
          ) : (
            <div className="grid gap-2 p-3 xl:grid-cols-2">
              {todays.map((task) => (
                <TaskCard key={task.id} task={task} now={now} />
              ))}
            </div>
          )}
          {later > 0 && <p className="px-4 pb-3 text-xs text-slate-500">{t("home.laterTasks", { count: later })}</p>}
          {manager && (
            <div className="border-t border-slate-100 p-3">
              <LinkButton href="/tasks/new" variant="secondary" size="sm">
                {t("tasks.new")}
              </LinkButton>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function QuickLink({ href, label, value, warn }: { href: string; label: string; value: number; warn: boolean }) {
  return (
    <Link href={href} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-slate-50">
      <span>{label}</span>
      <span className="flex items-center gap-1">
        <span className={cn("font-semibold tabular-nums", warn ? "text-red-700" : "text-slate-500")}>{value}</span>
        <ChevronRight className="size-4 text-slate-400" />
      </span>
    </Link>
  );
}
