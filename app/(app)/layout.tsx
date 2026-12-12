import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import { Bell, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { unreadCount } from "@/lib/notifications";
import { bottomNavItems, navItemsFor } from "@/lib/nav-items";
import { BottomNav, SideNav } from "@/components/nav";
import { LanguageToggle } from "@/components/language-toggle";
import { logoutAction } from "@/app/actions";
import { backgroundSweep } from "@/lib/jobs";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireUser();
  if (me.mustChangePin) redirect("/change-pin");
  const [unread, t] = await Promise.all([unreadCount(me.id), getTranslations()]);
  // Keeps overdue alerts / daily jobs going between cron runs (throttled, never blocks the page).
  after(() => backgroundSweep());

  return (
    <div className="min-h-dvh lg:pl-60">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <Link href="/" className="flex items-center gap-2 px-5 py-4">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-700 text-xs font-semibold text-white">BMS</span>
          <span className="font-semibold leading-tight">
            BMS Factory
            <span className="block text-xs font-normal text-slate-500">{t(`roles.${me.role}`)}</span>
          </span>
        </Link>
        <div className="flex-1 overflow-y-auto px-3">
          <SideNav items={navItemsFor(me.role)} />
        </div>
        <form action={logoutAction} className="border-t border-slate-100 p-3">
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
            <LogOut className="size-5" aria-hidden />
            {t("nav.logout")}
          </button>
        </form>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur">
        <Link href="/" className="flex items-center gap-2 lg:hidden">
          <span className="flex size-8 items-center justify-center rounded-lg bg-brand-700 text-xs font-semibold text-white">BMS</span>
          <span className="font-semibold">BMS Factory</span>
        </Link>
        <p className="hidden truncate text-sm text-slate-600 lg:block">
          {t("common.hello", { name: me.name })} · <span className="text-slate-400">{me.employeeId}</span>
        </p>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Link
            href="/notifications"
            className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
            aria-label={t("nav.notifications")}
          >
            <Bell className="size-5" />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-semibold leading-none text-white figure">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 lg:pb-10 lg:pt-6">{children}</main>

      <BottomNav items={bottomNavItems} />
    </div>
  );
}
