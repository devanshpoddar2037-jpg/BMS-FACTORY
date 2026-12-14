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
    <div className="mb-5 flex gap-5 overflow-x-auto border-b border-slate-200">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(tab.href + "/");
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "-mb-px whitespace-nowrap border-b-[3px] py-2.5 text-[15px] font-semibold",
              active ? "border-signal text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900",
            )}
          >
            {t(tab.key)}
          </Link>
        );
      })}
    </div>
  );
}
