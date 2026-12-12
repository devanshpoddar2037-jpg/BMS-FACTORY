import type { NavItem } from "@/components/nav";
import type { Role } from "@/db/schema";

export function navItemsFor(role: Role): NavItem[] {
  const items: NavItem[] = [
    { key: "home", href: "/" },
    { key: "tasks", href: "/tasks" },
    { key: "attendance", href: "/attendance" },
    { key: "production", href: "/production" },
  ];
  if (role !== "worker") {
    items.push({ key: "team", href: "/team" }, { key: "dashboard", href: "/dashboard" }, { key: "reports", href: "/reports" });
  }
  if (role === "admin") items.push({ key: "settings", href: "/settings" });
  items.push({ key: "account", href: "/account" });
  return items;
}

export const bottomNavItems: NavItem[] = [
  { key: "home", href: "/" },
  { key: "tasks", href: "/tasks" },
  { key: "attendance", href: "/attendance" },
  { key: "production", href: "/production" },
  { key: "menu", href: "/menu" },
];
