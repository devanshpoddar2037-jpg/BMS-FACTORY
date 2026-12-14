import { getLocale, getTranslations } from "next-intl/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { products } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { teamDay } from "@/lib/queries/attendance";
import { tasksCompletedByDay, teamPerformance } from "@/lib/queries/dashboard";
import { productionByDay } from "@/lib/queries/production";
import { isOverdue, teamTasks } from "@/lib/queries/tasks";
import { addDays, dateRange, localDate } from "@/lib/time";
import { Button, Card, CardHeader, PageHeader, Select } from "@/components/ui";
import { DailyBarChart } from "@/components/daily-bar-chart";
import { cn } from "@/lib/cn";

const RANGES = [7, 14, 30] as const;

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const me = await requireRole("admin", "supervisor");
  const sp = await searchParams;
  const days = RANGES.find((r) => String(r) === sp.days) ?? 14;
  const today = localDate();
  const from = addDays(today, -(days - 1));
  const [t, locale] = await Promise.all([getTranslations("dashboard"), getLocale()]);
  const db = await getDb();
  const now = new Date();

  const [productRows, prodByDay, doneByDay, perf, team, taskList] = await Promise.all([
    db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.name)),
    productionByDay(me, { from, to: today }),
    tasksCompletedByDay(me, from, today),
    teamPerformance(me, from, today),
    teamDay(me, today),
    teamTasks(me),
  ]);

  // Product picker: default to the product with the most output in the range.
  const totalsByProduct = new Map<number, number>();
  for (const r of prodByDay) totalsByProduct.set(r.productId, (totalsByProduct.get(r.productId) ?? 0) + (r.total ?? 0));
  const defaultProduct = [...totalsByProduct.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? productRows[0]?.id;
  const productId = Number(sp.product) || defaultProduct;
  const product = productRows.find((p) => p.id === productId);
  const prodSeries = dateRange(from, today).map((d) => ({
    date: d,
    value: prodByDay.find((r) => r.date === d && r.productId === productId)?.total ?? 0,
  }));

  const scheduled = team.filter((r) => r.status !== "no_shift" && r.status !== "on_leave").length;
  const inToday = team.filter((r) => r.status === "present" || r.status === "late").length;
  const lateToday = team.filter((r) => r.status === "late").length;
  const open = taskList.filter((x) => x.status !== "done");
  const overdue = open.filter((x) => isOverdue(x, now)).length;
  const completed = perf.reduce((a, p) => a + p.tasksDone, 0);
  const onTime = perf.reduce((a, p) => a + p.onTime, 0);
  const onTimePct = completed ? Math.round((onTime / completed) * 100) : null;

  const nf = new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: 1 });
  const dayFmt = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" });
  // Newest first, at most a week, so the list stays short next to the main chart.
  const recentDone = doneByDay.slice(-7).reverse();
  const maxDone = Math.max(0, ...recentDone.map((d) => d.value));

  return (
    <>
      <PageHeader title={t("title")} sub={me.role === "admin" ? t("subAll") : t("subTeam")} />

      {/* Filters: one row above the charts */}
      <form className="mb-8 flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold text-slate-900">
          {t("period")}
          <Select name="days" defaultValue={days} className="mt-1.5 h-10 w-40 font-normal">
            {RANGES.map((r) => (
              <option key={r} value={r}>
                {t("lastDays", { days: r })}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-sm font-semibold text-slate-900">
          {t("product")}
          <Select name="product" defaultValue={productId ?? ""} className="mt-1.5 h-10 w-56 font-normal">
            {productRows.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        <Button variant="secondary" size="sm">
          {t("apply")}
        </Button>
      </form>

      {/* KPI row */}
      <div className="mb-8 grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
        <StatTile label={t("kpiInToday")} value={`${inToday} / ${scheduled}`} sub={lateToday ? t("kpiLate", { count: lateToday }) : t("kpiNoLate")} warn={lateToday > 0} />
        <StatTile label={t("kpiOpen")} value={String(open.length)} sub={t("kpiOverdue", { count: overdue })} warn={overdue > 0} />
        <StatTile label={t("kpiCompleted")} value={String(completed)} sub={t("lastDays", { days })} />
        <StatTile label={t("kpiOnTime")} value={onTimePct == null ? "—" : `${onTimePct}%`} sub={t("kpiOnTimeSub")} />
      </div>

      {/* One main chart (production, today highlighted) and a narrower list beside it */}
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("productionChart", { product: product?.name ?? "—" })}
            sub={product ? t("totalInRange", { total: nf.format(totalsByProduct.get(product.id) ?? 0), unit: product.unit }) : undefined}
          />
          <div className="p-4">
            <DailyBarChart
              data={prodSeries}
              unit={product?.unit}
              locale={locale}
              emptyLabel={t("noData")}
              tableLabel={t("showTable")}
              dateLabel={t("date")}
              valueLabel={t("quantity")}
              highlightLast
              heightClass="h-72"
            />
          </div>
        </Card>
        <Card>
          <CardHeader title={t("tasksChart")} sub={t("lastDays", { days: recentDone.length })} />
          <ul className="space-y-2 p-4">
            {recentDone.map((d) => (
              <li key={d.date} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                <span className="text-slate-500">{dayFmt.format(new Date(d.date + "T00:00:00Z"))}</span>
                <span className="h-3 bg-slate-100">
                  <span
                    className={cn("block h-3", d.date === today ? "bg-signal" : "bg-slate-900")}
                    style={{ width: `${maxDone ? Math.round((d.value / maxDone) * 100) : 0}%` }}
                  />
                </span>
                <span className="figure text-right text-slate-900">{d.value}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("teamTable")} sub={t("lastDays", { days })} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b-2 border-slate-900 text-left text-sm text-slate-900">
              <tr>
                <th className="px-4 py-2.5 font-semibold">{t("person")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colDone")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colOnTime")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colOpen")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colOverdue")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colPresent")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colLate")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colAbsent")}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t("colLeave")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {perf.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-medium">{p.name}</td>
                  <td className="px-3 py-2.5 text-right">{p.tasksDone}</td>
                  <td className="px-3 py-2.5 text-right">{p.tasksDone ? `${Math.round((p.onTime / p.tasksDone) * 100)}%` : "—"}</td>
                  <td className="px-3 py-2.5 text-right">{p.open}</td>
                  <td className={cn("px-3 py-2.5 text-right", p.overdue > 0 && "font-semibold text-signal")}>{p.overdue}</td>
                  <td className="px-3 py-2.5 text-right">{p.present + p.late}</td>
                  <td className={cn("px-3 py-2.5 text-right", p.late > 0 && "font-semibold text-amber-700")}>{p.late}</td>
                  <td className={cn("px-3 py-2.5 text-right", p.absent > 0 && "font-semibold text-signal")}>{p.absent}</td>
                  <td className="px-3 py-2.5 text-right">{p.leave}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function StatTile({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="border-t-[3px] border-slate-900 pt-3">
      <p className="text-sm font-semibold text-slate-700">{label}</p>
      <p className="figure mt-1 text-[2.75rem] leading-none text-slate-900">{value}</p>
      {sub && <p className={cn("mt-2 text-sm", warn ? "font-semibold text-signal" : "text-slate-500")}>{sub}</p>}
    </div>
  );
}
