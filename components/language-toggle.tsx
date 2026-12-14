import { getLocale } from "next-intl/server";
import { setLanguage } from "@/app/actions";
import { cn } from "@/lib/cn";

/** `onDark` frames it in white for use on a black band. */
export async function LanguageToggle({ onDark = false }: { onDark?: boolean }) {
  const locale = await getLocale();
  return (
    <form action={setLanguage} className={cn("flex bg-white text-xs font-semibold ring-2", onDark ? "ring-white" : "ring-inset ring-slate-900")}>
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
            "h-8 min-w-10 px-2.5",
            locale === code ? "bg-slate-900 text-white" : "text-slate-900 hover:bg-slate-100",
          )}
        >
          {label}
        </button>
      ))}
    </form>
  );
}
