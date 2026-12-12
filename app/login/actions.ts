"use server";

import { redirect } from "next/navigation";
import { login } from "@/lib/auth";
import { fail, type ActionState } from "@/lib/action-state";

export async function loginAction(_prev: ActionState | undefined, formData: FormData): Promise<ActionState> {
  const employeeId = String(formData.get("employeeId") ?? "").trim();
  const pin = String(formData.get("pin") ?? "").trim();
  if (!employeeId || !pin) return fail("loginMissing");

  const result = await login(employeeId, pin);
  if (!result.ok) {
    return result.error === "locked" ? fail("loginLocked", { minutes: result.minutes ?? 15 }) : fail("loginInvalid");
  }
  redirect("/");
}
