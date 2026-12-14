import "server-only";
import ExcelJS from "exceljs";
import { and, asc, eq, gte, lte, or } from "drizzle-orm";
import { localDay } from "@/lib/sql-time";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { attendance, productionLogs, products, shifts, tasks, users } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";
import { teamCondition } from "@/lib/queries/people";
import { TZ } from "@/lib/time";

export type ExportType = "tasks" | "attendance" | "production";
type T = (key: string) => string;

/** Excel stores no timezone: write local wall-clock time as a naive date so it displays correctly. */
function local(d: Date | null): Date | null {
  if (!d) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute));
}
const dateOnly = (s: string) => new Date(s + "T00:00:00Z");

function sheet(wb: ExcelJS.Workbook, name: string, columns: { header: string; key: string; width?: number; fmt?: string }[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 16, style: c.fmt ? { numFmt: c.fmt } : {} }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF5FF" } };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return ws;
}

export async function buildExport(me: CurrentUser, type: ExportType, from: string, to: string, t: T): Promise<Buffer> {
  const db = await getDb();
  const wb = new ExcelJS.Workbook();
  wb.creator = "Poddar Hydrocarbons";
  wb.created = new Date();
  const DT = "dd-mmm-yyyy hh:mm";
  const D = "dd-mmm-yyyy";

  if (type === "tasks") {
    const assignee = users;
    const creator = alias(users, "creator");
    const day = localDay;
    const rows = await db
      .select({ task: tasks, assigneeName: assignee.name, assigneeEmp: assignee.employeeId, creatorName: creator.name })
      .from(tasks)
      .innerJoin(assignee, eq(assignee.id, tasks.assignedTo))
      .innerJoin(creator, eq(creator.id, tasks.createdBy))
      .where(
        and(
          teamCondition(me),
          or(
            and(gte(day(tasks.createdAt), from), lte(day(tasks.createdAt), to)),
            and(gte(day(tasks.completedAt), from), lte(day(tasks.completedAt), to)),
          ),
        ),
      )
      .orderBy(asc(tasks.createdAt));
    const ws = sheet(wb, t("sheetTasks"), [
      { header: "ID", key: "id", width: 8 },
      { header: t("title"), key: "title", width: 40 },
      { header: t("employeeId"), key: "emp", width: 12 },
      { header: t("assignedTo"), key: "assignee", width: 22 },
      { header: t("createdBy"), key: "creator", width: 22 },
      { header: t("priority"), key: "priority", width: 10 },
      { header: t("status"), key: "status", width: 12 },
      { header: t("created"), key: "created", fmt: DT, width: 18 },
      { header: t("due"), key: "due", fmt: DT, width: 18 },
      { header: t("completed"), key: "completed", fmt: DT, width: 18 },
      { header: t("onTime"), key: "onTime", width: 10 },
      { header: t("recurring"), key: "recurring", width: 10 },
    ]);
    for (const r of rows) {
      const x = r.task;
      ws.addRow({
        id: x.id,
        title: x.title,
        emp: r.assigneeEmp,
        assignee: r.assigneeName,
        creator: r.creatorName,
        priority: t(`p_${x.priority}`),
        status: t(`s_${x.status}`),
        created: local(x.createdAt),
        due: local(x.dueAt),
        completed: local(x.completedAt),
        onTime: x.completedAt ? (!x.dueAt || x.completedAt <= x.dueAt ? t("yes") : t("no")) : "",
        recurring: x.templateId ? t("yes") : "",
      });
    }
  }

  if (type === "attendance") {
    const rows = await db
      .select({ a: attendance, name: users.name, emp: users.employeeId, shift: shifts.name })
      .from(attendance)
      .innerJoin(users, eq(users.id, attendance.userId))
      .leftJoin(shifts, eq(shifts.id, attendance.shiftId))
      .where(and(teamCondition(me), gte(attendance.date, from), lte(attendance.date, to)))
      .orderBy(asc(attendance.date), asc(users.name));
    const ws = sheet(wb, t("sheetAttendance"), [
      { header: t("date"), key: "date", fmt: D, width: 13 },
      { header: t("employeeId"), key: "emp", width: 12 },
      { header: t("name"), key: "name", width: 22 },
      { header: t("shift"), key: "shift", width: 12 },
      { header: t("status"), key: "status", width: 12 },
      { header: t("checkIn"), key: "in", fmt: DT, width: 18 },
      { header: t("checkOut"), key: "out", fmt: DT, width: 18 },
      { header: t("hours"), key: "hours", fmt: "0.00", width: 9 },
      { header: t("distance"), key: "dist", width: 12 },
      { header: t("noGps"), key: "flag", width: 10 },
      { header: t("correction"), key: "reason", width: 30 },
    ]);
    const summary = new Map<string, { emp: string; name: string; present: number; late: number; absent: number; leave: number; hours: number }>();
    for (const r of rows) {
      const a = r.a;
      const hours = a.checkInAt && a.checkOutAt ? (a.checkOutAt.getTime() - a.checkInAt.getTime()) / 3600000 : null;
      ws.addRow({
        date: dateOnly(a.date),
        emp: r.emp,
        name: r.name,
        shift: r.shift ?? "",
        status: t(`a_${a.status}`),
        in: local(a.checkInAt),
        out: local(a.checkOutAt),
        hours: hours != null ? Math.round(hours * 100) / 100 : null,
        dist: a.checkInDistanceM,
        flag: a.flagged ? t("yes") : "",
        reason: a.editReason ?? "",
      });
      const s = summary.get(r.emp) ?? { emp: r.emp, name: r.name, present: 0, late: 0, absent: 0, leave: 0, hours: 0 };
      if (a.status === "present") s.present++;
      if (a.status === "late") s.late++;
      if (a.status === "absent") s.absent++;
      if (a.status === "on_leave") s.leave++;
      s.hours += hours ?? 0;
      summary.set(r.emp, s);
    }
    const ss = sheet(wb, t("sheetSummary"), [
      { header: t("employeeId"), key: "emp", width: 12 },
      { header: t("name"), key: "name", width: 22 },
      { header: t("a_present"), key: "present", width: 10 },
      { header: t("a_late"), key: "late", width: 10 },
      { header: t("a_absent"), key: "absent", width: 10 },
      { header: t("a_on_leave"), key: "leave", width: 10 },
      { header: t("hours"), key: "hours", fmt: "0.0", width: 10 },
    ]);
    [...summary.values()].sort((a, b) => a.name.localeCompare(b.name)).forEach((s) => ss.addRow(s));
  }

  if (type === "production") {
    const rows = await db
      .select({
        log: productionLogs,
        product: products.name,
        unit: products.unit,
        shift: shifts.name,
        name: users.name,
        emp: users.employeeId,
      })
      .from(productionLogs)
      .innerJoin(products, eq(products.id, productionLogs.productId))
      .innerJoin(users, eq(users.id, productionLogs.loggedBy))
      .leftJoin(shifts, eq(shifts.id, productionLogs.shiftId))
      .where(and(teamCondition(me), gte(productionLogs.date, from), lte(productionLogs.date, to)))
      .orderBy(asc(productionLogs.date), asc(products.name));
    const ws = sheet(wb, t("sheetProduction"), [
      { header: t("date"), key: "date", fmt: D, width: 13 },
      { header: t("product"), key: "product", width: 26 },
      { header: t("quantity"), key: "qty", fmt: "#,##0.00", width: 12 },
      { header: t("unit"), key: "unit", width: 8 },
      { header: t("shift"), key: "shift", width: 12 },
      { header: t("loggedBy"), key: "name", width: 22 },
      { header: t("employeeId"), key: "emp", width: 12 },
      { header: t("notes"), key: "notes", width: 30 },
      { header: t("loggedAt"), key: "at", fmt: DT, width: 18 },
    ]);
    const totals = new Map<string, Map<string, number>>();
    const productUnits = new Map<string, string>();
    for (const r of rows) {
      ws.addRow({
        date: dateOnly(r.log.date),
        product: r.product,
        qty: r.log.quantity,
        unit: r.unit,
        shift: r.shift ?? "",
        name: r.name,
        emp: r.emp,
        notes: r.log.notes ?? "",
        at: local(r.log.createdAt),
      });
      productUnits.set(r.product, r.unit);
      const byProduct = totals.get(r.log.date) ?? new Map();
      byProduct.set(r.product, (byProduct.get(r.product) ?? 0) + r.log.quantity);
      totals.set(r.log.date, byProduct);
    }
    const names = [...productUnits.keys()].sort();
    const ts = sheet(wb, t("sheetDaily"), [
      { header: t("date"), key: "date", fmt: D, width: 13 },
      ...names.map((n, i) => ({ header: `${n} (${productUnits.get(n)})`, key: `p${i}`, fmt: "#,##0.00", width: 18 })),
    ]);
    for (const [date, byProduct] of [...totals.entries()].sort()) {
      const row: Record<string, unknown> = { date: dateOnly(date) };
      names.forEach((n, i) => (row[`p${i}`] = byProduct.get(n) ?? 0));
      ts.addRow(row);
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
