import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

export const locales = ["en", "hi"] as const;
export type Locale = (typeof locales)[number];

// No locale in the URL: the language is a per-user preference kept in a cookie
// (set at login from the user's profile, changeable from the header toggle).
export default getRequestConfig(async () => {
  const store = await cookies();
  const raw = store.get("locale")?.value;
  const locale: Locale = raw === "hi" ? "hi" : "en";
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
    timeZone: process.env.APP_TIMEZONE || "Asia/Kolkata",
  };
});
