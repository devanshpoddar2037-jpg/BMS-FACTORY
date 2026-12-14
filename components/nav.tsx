"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BarChart3,
  CalendarCheck,
  Factory,
  FileSpreadsheet,
  Home,
  ListChecks,
  Menu,
  Settings,
  UserCircle,
  Users,
} from "lucide-react";
import { cn } from "@/lib/cn";

const icons = {
  home: Home,
  tasks: ListChecks,
  attendance: CalendarCheck,
  production: Factory,
  team: Users,
  dashboard: BarChart3,
  reports: FileSpreadsheet,
  settings: Settings,
  account: UserCircle,
  menu: Menu,
};
export type NavKey = keyof typeof icons;
export type NavItem = { key: NavKey; href: string };

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  return (
    <nav>
      {items.map(({ key, href }) => {
        const Icon = icons[key];
        const active = isActive(pathname, href);
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 border-l-4 py-2.5 pl-4 pr-3 text-[15px] font-medium",
              active ? "border-signal bg-white/10 text-white" : "border-transparent text-white/70 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  return (
    <nav className="on-dark fixed inset-x-0 bottom-0 z-20 bg-slate-900 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ key, href }) => {
          const Icon = icons[key];
          const active = isActive(pathname, href);
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-col items-center gap-1 border-t-4 pb-2 pt-1.5 text-[11px] font-medium",
                active ? "border-signal text-white" : "border-transparent text-white/60",
              )}
            >
              <Icon className="size-6" aria-hidden />
              <span className="max-w-full truncate">{t(key)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function MenuList({ items }: { items: NavItem[] }) {
  const t = useTranslations("nav");
  return (
    <ul className="divide-y divide-slate-200">
      {items.map(({ key, href }) => {
        const Icon = icons[key];
        return (
          <li key={key}>
            <Link href={href} className="flex items-center gap-3 px-4 py-4 text-[15px] font-medium text-slate-900 hover:bg-slate-50">
              <Icon className="size-5 text-slate-900" aria-hidden />
              {t(key)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
