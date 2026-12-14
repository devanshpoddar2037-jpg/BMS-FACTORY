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
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar: a black column, the red bar marks where you are */}
      <aside className="fixed inset-y-0 left-0 z-20 on-dark hidden w-64 flex-col bg-slate-900 text-white lg:flex">
        <Link href="/" className="block border-b border-white/15 px-5 pb-5 pt-6">
          <Mark />
          <span className="mt-4 block text-sm text-white/60">{t(`roles.${me.role}`)}</span>
        </Link>
        <div className="flex-1 overflow-y-auto py-3">
          <SideNav items={navItemsFor(me.role)} />
        </div>
        <div className="border-t border-white/15 px-5 py-4">
          <p className="truncate text-sm font-semibold">{me.name}</p>
          <p className="figure text-xs font-medium text-white/50">{me.employeeId}</p>
          <form action={logoutAction} className="mt-3">
            <button className="flex items-center gap-2 text-sm font-medium text-white/70 hover:text-white">
              <LogOut className="size-4" aria-hidden />
              {t("nav.logout")}
            </button>
          </form>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b-[3px] border-slate-900 bg-white px-4 lg:px-8">
        <Link href="/" className="lg:hidden" aria-label="Poddar Hydrocarbons">
          <Mark dark />
        </Link>
        <p className="hidden truncate text-sm text-slate-600 lg:block">{t("common.hello", { name: me.name })}</p>
        <div className="flex items-center gap-1">
          <LanguageToggle />
          <Link
            href="/notifications"
            className="relative flex size-11 items-center justify-center text-slate-900 hover:bg-slate-100"
            aria-label={t("nav.notifications")}
          >
            <Bell className="size-5" />
            {unread > 0 && (
              <span className="figure absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center bg-signal px-1 text-[11px] leading-none text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 lg:px-8 lg:pb-12 lg:pt-10">{children}</main>

      <BottomNav items={bottomNavItems} />
    </div>
  );
}

/** Wordmark: "Poddar" in a red block, then "Hydrocarbons" (dropped on narrow phones to leave room for the header controls). */
function Mark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="display flex h-8 items-center bg-signal px-2 text-[15px] leading-none text-white">Poddar</span>
      <span className={`display text-lg ${dark ? "hidden text-slate-900 min-[400px]:inline" : "text-white"}`}>Hydrocarbons</span>
    </span>
  );
}
