import { getLocale, getTranslations } from "next-intl/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/time";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { markAllRead } from "./actions";

export default async function NotificationsPage() {
  const me = await requireUser();
  const [t, ts, locale] = await Promise.all([getTranslations("notifications"), getTranslations("taskStatus"), getLocale()]);
  const db = await getDb();
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, me.id))
    .orderBy(desc(notifications.createdAt))
    .limit(100);
  const unread = rows.some((r) => !r.readAt);

  function message(type: string, params: Record<string, string | number>) {
    const p = { ...params };
    if (typeof p.status === "string" && ["todo", "in_progress", "blocked", "done"].includes(p.status)) {
      p.status = ts(p.status as "todo");
    }
    return t.has(type as "taskAssigned") ? t(type as "taskAssigned", p) : type;
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        action={
          unread && (
            <form action={markAllRead}>
              <Button variant="secondary" size="sm">
                {t("markAllRead")}
              </Button>
            </form>
          )
        }
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((n) => (
              <li key={n.id}>
                <a href={`/notifications/${n.id}`} className={cn("flex gap-3 px-4 py-3 hover:bg-slate-50", !n.readAt && "bg-brand-50/50")}>
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand-600")} />
                  <span className="min-w-0">
                    <span className={cn("block text-sm", !n.readAt && "font-medium")}>{message(n.type, n.params)}</span>
                    <span className="text-xs text-slate-500">{formatDateTime(n.createdAt, locale)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
