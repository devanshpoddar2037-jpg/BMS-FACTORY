import { getTranslations } from "next-intl/server";
import { asc, eq, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { recurringTemplates, users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { Alert, Badge, Button, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { PriorityBadge } from "@/components/task-bits";
import { deleteTemplate, toggleTemplate } from "../actions";

export default async function RecurringPage({ searchParams }: PageProps<"/tasks/recurring">) {
  const me = await requireRole("admin", "supervisor");
  const { created } = await searchParams;
  const [t, tw] = await Promise.all([getTranslations("recurring"), getTranslations("weekdays")]);
  const db = await getDb();
  const assignee = alias(users, "assignee");
  const rows = await db
    .select({ tpl: recurringTemplates, assigneeName: assignee.name })
    .from(recurringTemplates)
    .innerJoin(assignee, eq(assignee.id, recurringTemplates.assignedTo))
    .where(
      me.role === "admin"
        ? undefined
        : or(eq(recurringTemplates.createdBy, me.id), eq(assignee.supervisorId, me.id), eq(assignee.id, me.id)),
    )
    .orderBy(asc(recurringTemplates.title));

  function rule(tpl: (typeof rows)[number]["tpl"]) {
    const time = tpl.dueTime ? t("byTime", { time: tpl.dueTime }) : "";
    if (tpl.frequency === "daily") return `${t("daily")} ${time}`;
    if (tpl.frequency === "weekly")
      return `${t("weekly")}: ${(tpl.weekdays ?? [])
        .slice()
        .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
        .map((d) => tw(String(d)))
        .join(", ")} ${time}`;
    return `${t("monthly", { day: tpl.monthDay ?? 1 })} ${time}`;
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        sub={t("sub")}
        action={
          <LinkButton href="/tasks/new" size="sm">
            {t("new")}
          </LinkButton>
        }
      />
      {created && (
        <div className="mb-4">
          <Alert tone="green">{t("createdMsg")}</Alert>
        </div>
      )}
      <Card>
        {rows.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map(({ tpl, assigneeName }) => (
              <li key={tpl.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {tpl.title} {!tpl.active && <Badge>{t("paused")}</Badge>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <PriorityBadge priority={tpl.priority} />
                    <span>{assigneeName}</span>·<span>{rule(tpl)}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <form action={toggleTemplate}>
                    <input type="hidden" name="id" value={tpl.id} />
                    <Button variant="secondary" size="sm">
                      {tpl.active ? t("pause") : t("resume")}
                    </Button>
                  </form>
                  <form action={deleteTemplate}>
                    <input type="hidden" name="id" value={tpl.id} />
                    <Button variant="ghost" size="sm" className="text-red-700">
                      {t("delete")}
                    </Button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
