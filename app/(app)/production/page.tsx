import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { products, shifts } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { workDayFor } from "@/lib/attendance";
import { canEditProductionBy, canLogProduction, isManager } from "@/lib/permissions";
import { listProduction, productionTotals } from "@/lib/queries/production";
import { addDays, formatDate, isValidDateStr, localDate } from "@/lib/time";
import { Alert, Button, Card, CardHeader, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import { EntryForm } from "./entry-form";

export default async function ProductionPage({ searchParams }: PageProps<"/production">) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = localDate();
  const from = typeof sp.from === "string" && isValidDateStr(sp.from) ? sp.from : addDays(today, -6);
  const to = typeof sp.to === "string" && isValidDateStr(sp.to) ? sp.to : today;
  const productId = Number(sp.product) || undefined;
  const filter = { from, to, productId };

  const [t, locale] = await Promise.all([getTranslations("production"), getLocale()]);
  const db = await getDb();
  const [productRows, shiftRows, list, totals, workDay] = await Promise.all([
    db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.name)),
    db.select({ id: shifts.id, name: shifts.name }).from(shifts).where(eq(shifts.active, true)).orderBy(asc(shifts.startTime)),
    listProduction(me, filter),
    productionTotals(me, filter),
    workDayFor(me.id, new Date()),
  ]);
  const manager = isManager(me);
  const nf = new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: 2 });

  return (
    <>
      <PageHeader title={t("title")} sub={manager ? t("subManager") : t("subWorker")} />
      {sp.updated && (
        <div className="mb-4">
          <Alert tone="green">{t("updatedMsg")}</Alert>
        </div>
      )}
      {sp.deleted && (
        <div className="mb-4">
          <Alert tone="green">{t("deletedMsg")}</Alert>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        {canLogProduction(me) ? (
          <Card className="self-start">
            <CardHeader title={t("logTitle")} />
            {productRows.length === 0 ? (
              <EmptyState>{t("noProducts")}</EmptyState>
            ) : (
              <EntryForm
                products={productRows}
                shifts={shiftRows}
                today={today}
                minDate={manager ? undefined : addDays(today, -7)}
                defaultShiftId={workDay.shift?.id ?? null}
              />
            )}
          </Card>
        ) : (
          <Card className="self-start p-4 text-sm text-slate-600">{t("notAllowed")}</Card>
        )}

        <div className="space-y-4">
          <Card>
            <form className="flex flex-wrap items-end gap-2 border-b border-slate-100 p-3">
              <label className="text-xs text-slate-500">
                {t("from")}
                <Input type="date" name="from" defaultValue={from} max={today} className="mt-1 h-9" />
              </label>
              <label className="text-xs text-slate-500">
                {t("to")}
                <Input type="date" name="to" defaultValue={to} max={today} className="mt-1 h-9" />
              </label>
              <label className="min-w-40 flex-1 text-xs text-slate-500">
                {t("product")}
                <Select name="product" defaultValue={productId ?? ""} className="mt-1 h-9">
                  <option value="">{t("allProducts")}</option>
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
            <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
              {totals.length === 0 && <p className="col-span-full py-2 text-center text-sm text-slate-500">{t("noEntries")}</p>}
              {totals.map((x) => (
                <div key={x.productId} className="bg-slate-50 px-3 py-2">
                  <p className="truncate text-xs text-slate-500">{x.product}</p>
                  <p className="figure text-lg font-semibold">
                    {nf.format(x.total ?? 0)} <span className="text-xs font-normal text-slate-500">{x.unit}</span>
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("entries")} sub={t("range", { from: formatDate(from, locale), to: formatDate(to, locale) })} />
            {list.length === 0 ? (
              <EmptyState>{t("noEntries")}</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">{t("date")}</th>
                      <th className="px-4 py-2 font-medium">{t("product")}</th>
                      <th className="px-4 py-2 text-right font-medium">{t("quantity")}</th>
                      <th className="hidden px-4 py-2 font-medium sm:table-cell">{t("shift")}</th>
                      {manager && <th className="hidden px-4 py-2 font-medium md:table-cell">{t("loggedBy")}</th>}
                      <th className="px-4 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {list.map((r) => (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap px-4 py-2.5">{formatDate(r.date, locale)}</td>
                        <td className="px-4 py-2.5">
                          {r.product}
                          {r.notes && <p className="text-xs text-slate-500">{r.notes}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums">
                          {nf.format(r.quantity)} <span className="text-xs text-slate-500">{r.unit}</span>
                        </td>
                        <td className="hidden px-4 py-2.5 sm:table-cell">{r.shift ?? "—"}</td>
                        {manager && <td className="hidden px-4 py-2.5 md:table-cell">{r.loggedByName}</td>}
                        <td className="px-4 py-2.5 text-right">
                          {canEditProductionBy(me, { id: r.loggedBy, supervisorId: r.loggedBySupervisor }) && (
                            <Link href={`/production/${r.id}`} className="text-brand-700 hover:underline">
                              {t("edit")}
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
