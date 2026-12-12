import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { teamMembers } from "@/lib/queries/people";
import { isOverdue, teamTasks } from "@/lib/queries/tasks";
import { Badge, Button, Card, EmptyState, LinkButton, PageHeader, Select } from "@/components/ui";
import { TaskCard } from "@/components/task-bits";
import type { TaskStatus } from "@/db/schema";

const COLUMNS: TaskStatus[] = ["todo", "in_progress", "blocked", "done"];

export default async function TeamPage({ searchParams }: PageProps<"/team">) {
  const me = await requireRole("admin", "supervisor");
  const { person } = await searchParams;
  const personId = Number(person) || undefined;
  const [t, ts, people, list] = await Promise.all([
    getTranslations("team"),
    getTranslations("taskStatus"),
    teamMembers(me),
    teamTasks(me, Number(person) || undefined),
  ]);
  const now = new Date();
  const overdueCount = list.filter((x) => isOverdue(x, now)).length;

  // Per-person summary (open / overdue)
  const summary = people
    .map((p) => {
      const mine = list.filter((x) => x.assignedTo === p.id && x.status !== "done");
      return { ...p, open: mine.length, overdue: mine.filter((x) => isOverdue(x, now)).length };
    })
    .filter((p) => !personId || p.id === personId);

  return (
    <>
      <PageHeader
        title={t("title")}
        sub={overdueCount > 0 ? t("overdueSummary", { count: overdueCount }) : t("sub")}
        action={
          <LinkButton href={personId ? `/tasks/new?assignee=${personId}` : "/tasks/new"} size="sm">
            {t("newTask")}
          </LinkButton>
        }
      />

      <form className="mb-4 flex max-w-md items-center gap-2">
        <Select name="person" defaultValue={personId ?? ""} aria-label={t("filterPerson")}>
          <option value="">{t("everyone")}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Button variant="secondary">{t("show")}</Button>
      </form>

      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {summary.map((p) => (
          <a
            key={p.id}
            href={`/team?person=${p.id}`}
            className="min-w-36 rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200 hover:ring-brand-300"
          >
            <p className="truncate text-sm font-medium">{p.name}</p>
            <p className="mt-0.5 flex gap-1.5 text-xs text-slate-500">
              {t("openCount", { count: p.open })}
              {p.overdue > 0 && <Badge tone="red">{t("overdueCount", { count: p.overdue })}</Badge>}
            </p>
          </a>
        ))}
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState>{t("empty")}</EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const items = list.filter((x) => x.status === col);
            return (
              <section key={col} className="rounded-xl bg-slate-100/70 p-2.5">
                <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold text-slate-700">
                  {ts(col)}
                  <span className="text-xs font-normal text-slate-500">{items.length}</span>
                </h2>
                <div className="space-y-2">
                  {items.map((task) => (
                    <TaskCard key={task.id} task={task} now={now} showAssignee />
                  ))}
                  {items.length === 0 && <p className="px-1 py-4 text-center text-xs text-slate-400">—</p>}
                </div>
                {col === "done" && items.length > 0 && <p className="mt-2 px-1 text-xs text-slate-500">{t("doneHint")}</p>}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
