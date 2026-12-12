import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { navItemsFor } from "@/lib/nav-items";
import { MenuList } from "@/components/nav";
import { Card, PageHeader } from "@/components/ui";
import { logoutAction } from "@/app/actions";

export default async function MenuPage() {
  const me = await requireUser();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={me.name} sub={`${me.employeeId} · ${t(`roles.${me.role}`)}`} />
      <Card className="overflow-hidden">
        <MenuList items={navItemsFor(me.role)} />
        <form action={logoutAction} className="border-t border-slate-100">
          <button className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-red-700 hover:bg-red-50">
            <LogOut className="size-5" aria-hidden />
            {t("nav.logout")}
          </button>
        </form>
      </Card>
    </>
  );
}
