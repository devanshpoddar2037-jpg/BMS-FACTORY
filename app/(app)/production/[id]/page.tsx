import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { asc, eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import { productionLogs, products, shifts } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { canEditProductionBy } from "@/lib/permissions";
import { getPerson } from "@/lib/queries/people";
import { localDate } from "@/lib/time";
import { Button, Card, CardHeader, LinkButton } from "@/components/ui";
import { EntryForm } from "../entry-form";
import { deleteProduction } from "../actions";

export default async function EditProductionPage({ params }: PageProps<"/production/[id]">) {
  const me = await requireUser();
  const { id } = await params;
  const db = await getDb();
  const [row] = await db.select().from(productionLogs).where(eq(productionLogs.id, Number(id)));
  if (!row) notFound();
  const logger = await getPerson(row.loggedBy);
  if (!logger || !canEditProductionBy(me, logger)) notFound();
  const t = await getTranslations("production");
  const [productRows, shiftRows] = await Promise.all([
    db
      .select()
      .from(products)
      .where(or(eq(products.active, true), eq(products.id, row.productId)))
      .orderBy(asc(products.name)),
    db.select({ id: shifts.id, name: shifts.name }).from(shifts).orderBy(asc(shifts.startTime)),
  ]);

  return (
    <div className="max-w-lg space-y-4">
      <Card>
        <CardHeader title={t("editTitle")} sub={t("loggedByName", { name: logger.name })} />
        <EntryForm products={productRows} shifts={shiftRows} today={localDate()} entry={row} />
      </Card>
      <div className="flex justify-between">
        <LinkButton href="/production" variant="ghost">
          {t("back")}
        </LinkButton>
        <form action={deleteProduction}>
          <input type="hidden" name="id" value={row.id} />
          <Button variant="danger">{t("delete")}</Button>
        </form>
      </div>
    </div>
  );
}
