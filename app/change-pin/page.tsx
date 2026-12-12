import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { LanguageToggle } from "@/components/language-toggle";
import { ChangePinForm } from "./change-pin-form";
import Link from "next/link";

export const metadata: Metadata = { title: "Change PIN" };

export default async function ChangePinPage() {
  const me = await requireUser();
  const t = await getTranslations("changePin");
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="absolute right-4 top-4">
        <LanguageToggle />
      </div>
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="mb-6 mt-1 text-sm text-slate-500">
          {me.mustChangePin ? t("firstTime", { name: me.name }) : t("subtitle")}
        </p>
        <ChangePinForm />
        {!me.mustChangePin && (
          <Link href="/account" className="mt-4 block text-center text-sm text-slate-600 underline">
            {t("cancel")}
          </Link>
        )}
      </div>
    </main>
  );
}
