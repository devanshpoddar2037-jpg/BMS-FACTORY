import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { LanguageToggle } from "@/components/language-toggle";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  const t = await getTranslations("login");
  return (
    <main className="relative grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
      {/* Black board with the wordmark: a band on phones, a full column on desktop */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-slate-900 px-5 pb-8 pt-6 text-white sm:px-10 lg:px-14 lg:py-12">
        <div className="absolute inset-x-0 top-0 h-2 bg-signal" aria-hidden />
        <div className="display flex h-10 w-fit items-center bg-signal px-3 text-xl text-white">Poddar</div>
        <div className="absolute right-5 top-7 sm:right-10 lg:right-6 lg:top-6">
          <LanguageToggle onDark />
        </div>
        <div className="mt-10 lg:mt-0">
          <h1 className="display text-[2.75rem] sm:text-6xl lg:text-7xl">{t("title")}</h1>
          <p className="mt-3 max-w-md text-base text-white/70 sm:text-lg">{t("subtitle")}</p>
        </div>
      </section>

      <section className="flex flex-col px-5 py-8 sm:px-10 lg:justify-center lg:px-12">
        <div className="w-full max-w-sm">
          <LoginForm />
          <p className="mt-6 text-sm text-slate-600">{t("forgot")}</p>
        </div>
      </section>
    </main>
  );
}
