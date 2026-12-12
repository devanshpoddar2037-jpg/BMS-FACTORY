import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { PathTabs } from "@/components/path-tabs";

export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  await requireRole("admin");
  const t = await getTranslations("settings");
  return (
    <>
      <PageHeader title={t("title")} />
      <PathTabs
        namespace="settings.tabs"
        tabs={[
          { href: "/settings/users", key: "users" },
          { href: "/settings/departments", key: "departments" },
          { href: "/settings/shifts", key: "shifts" },
          { href: "/settings/products", key: "products" },
          { href: "/settings/factory", key: "factory" },
        ]}
      />
      {children}
    </>
  );
}
