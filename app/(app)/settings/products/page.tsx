import { getTranslations } from "next-intl/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { products } from "@/db/schema";
import { Card, CardHeader } from "@/components/ui";
import { ProductForm } from "./product-form";

export default async function ProductsPage() {
  const t = await getTranslations("settings.products");
  const db = await getDb();
  const rows = await db.select().from(products).orderBy(asc(products.name));
  return (
    <Card className="max-w-3xl">
      <CardHeader title={t("title")} sub={t("hint")} />
      <datalist id="units">
        {["L", "kg", "drums", "cans", "buckets", "units"].map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <div className="divide-y divide-slate-100">
        {rows.map((p) => (
          <ProductForm key={p.id} product={p} />
        ))}
        <div className="bg-slate-50/60">
          <ProductForm />
        </div>
      </div>
    </Card>
  );
}
