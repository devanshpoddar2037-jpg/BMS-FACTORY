import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { teamMembers } from "@/lib/queries/people";
import { localDate } from "@/lib/time";
import { Card, CardHeader } from "@/components/ui";
import { TaskForm } from "../task-form";

export default async function NewTaskPage({ searchParams }: PageProps<"/tasks/new">) {
  const me = await requireRole("admin", "supervisor");
  const { assignee } = await searchParams;
  const t = await getTranslations("tasks");
  const people = await teamMembers(me);
  return (
    <Card className="max-w-2xl">
      <CardHeader title={t("new")} />
      <TaskForm people={people} today={localDate()} defaultAssignee={Number(assignee) || undefined} />
    </Card>
  );
}
