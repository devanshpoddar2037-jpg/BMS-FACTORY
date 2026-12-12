"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/** Tabs that highlight based on the current path. Labels are translation keys. */
export function PathTabs({ tabs, namespace }: { tabs: { href: string; key: string }[]; namespace: string }) {
  const pathname = usePathname();
  const t = useTranslations(namespace);
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-slate-200/60 p-1">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(tab.href + "/");
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium",
              active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
            )}
          >
            {t(tab.key)}
          </Link>
        );
      })}
    </div>
  );
}
