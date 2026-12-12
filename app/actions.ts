"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser, logout, setLocaleCookie } from "@/lib/auth";

/** Switch interface language; remembered on the user's profile when signed in. */
export async function setLanguage(formData: FormData) {
  const lang = formData.get("lang") === "hi" ? "hi" : "en";
  const store = await cookies();
  setLocaleCookie(store, lang);
  const me = await getCurrentUser();
  if (me) {
    const db = await getDb();
    await db.update(users).set({ language: lang }).where(eq(users.id, me.id));
  }
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
