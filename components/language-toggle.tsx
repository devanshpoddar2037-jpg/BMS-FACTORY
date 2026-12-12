import { getLocale } from "next-intl/server";
import { setLanguage } from "@/app/actions";
import { cn } from "@/lib/cn";

export async function LanguageToggle() {
  const locale = await getLocale();
  return (
    <form action={setLanguage} className="flex rounded-lg bg-slate-200/70 p-0.5 text-xs font-medium">
      {(
        [
          ["en", "EN"],
          ["hi", "हिं"],
        ] as const
      ).map(([code, label]) => (
        <button
          key={code}
          name="lang"
          value={code}
          aria-pressed={locale === code}
          className={cn(
            "rounded-md px-2.5 py-1",
            locale === code ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
          )}
        >
          {label}
        </button>
      ))}
    </form>
  );
}
