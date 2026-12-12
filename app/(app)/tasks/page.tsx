import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { isManager } from "@/lib/permissions";
import { myTasks } from "@/lib/queries/tasks";
import { EmptyState, LinkButton, PageHeader, TabLinks } from "@/components/ui";
import { TaskCard } from "@/components/task-bits";

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const me = await requireUser();
  const { view: rawView } = await searchParams;
  const view = rawView === "done" ? "done" : "open";
  const t = await getTranslations("tasks");
  const list = await myTasks(me, view);
  const now = new Date();

  return (
    <>
      <PageHeader
        title={t("myTasks")}
        action={
          isManager(me) && (
            <>
              <LinkButton href="/tasks/recurring" variant="secondary" size="sm">
                {t("recurring")}
              </LinkButton>
              <LinkButton href="/tasks/new" size="sm">
                {t("new")}
              </LinkButton>
            </>
          )
        }
      />
      <TabLinks
        tabs={[
          { href: "/tasks", label: t("tabOpen"), active: view === "open" },
          { href: "/tasks?view=done", label: t("tabDone"), active: view === "done" },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState>{view === "open" ? t("emptyOpen") : t("emptyDone")}</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((task) => (
            <TaskCard key={task.id} task={task} now={now} />
          ))}
        </div>
      )}
    </>
  );
}
