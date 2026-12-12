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
    <nav className="space-y-1">
      {items.map(({ key, href }) => {
        const Icon = icons[key];
        const active = isActive(pathname, href);
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
              active ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100",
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
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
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
                "flex flex-col items-center gap-1 py-2 text-xs font-medium",
                active ? "text-brand-700" : "text-slate-500",
              )}
            >
              <Icon className="size-6" aria-hidden />
              {t(key)}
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
    <ul className="divide-y divide-slate-100">
      {items.map(({ key, href }) => {
        const Icon = icons[key];
        return (
          <li key={key}>
            <Link href={href} className="flex items-center gap-3 px-4 py-3.5 text-slate-800 hover:bg-slate-50">
              <Icon className="size-5 text-slate-500" aria-hidden />
              {t(key)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
