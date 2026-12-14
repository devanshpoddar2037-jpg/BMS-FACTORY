import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { buildExport, type ExportType } from "@/lib/export";
import { canExport } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { isValidDateStr } from "@/lib/time";

const TYPES: ExportType[] = ["tasks", "attendance", "production"];

export async function GET(req: Request, ctx: RouteContext<"/api/export/[type]">) {
  const me = await getCurrentUser();
  if (!me) return new Response("Unauthorized", { status: 401 });
  if (!canExport(me)) return new Response("Forbidden", { status: 403 });
  const { type } = await ctx.params;
  if (!TYPES.includes(type as ExportType)) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!isValidDateStr(from) || !isValidDateStr(to) || to < from) return new Response("Invalid date range", { status: 400 });
  const days = (Date.parse(to) - Date.parse(from)) / 86400000;
  if (days > 366) return new Response("Date range too long (max 1 year)", { status: 400 });

  const t = await getTranslations("exports");
  const buf = await buildExport(me, type as ExportType, from, to, (k) => t(k as "title"));
  await audit(me.id, "export", null, type, { from, to });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="poddar-${type}-${from}-to-${to}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
