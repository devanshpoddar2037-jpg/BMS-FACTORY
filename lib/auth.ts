import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import { users, type User } from "@/db/schema";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session";

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
export const PIN_PATTERN = /^\d{4,6}$/;

export type CurrentUser = Pick<
  User,
  "id" | "employeeId" | "name" | "role" | "language" | "supervisorId" | "departmentId" | "canLogProduction" | "mustChangePin"
>;

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, 10);
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, session.uid)).limit(1);
  // Deactivated users and PIN resets (sessionVersion bump) end existing sessions.
  if (!u || !u.active || u.sessionVersion !== session.ver) return null;
  return {
    id: u.id,
    employeeId: u.employeeId,
    name: u.name,
    role: u.role,
    language: u.language,
    supervisorId: u.supervisorId,
    departmentId: u.departmentId,
    canLogProduction: u.canLogProduction,
    mustChangePin: u.mustChangePin,
  };
});

/** For pages and server actions: redirects to /login when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

/** Redirects home if the user's role isn't allowed. */
export async function requireRole(...roles: CurrentUser["role"][]): Promise<CurrentUser> {
  const u = await requireUser();
  if (!roles.includes(u.role)) redirect("/");
  return u;
}

// Compared against for unknown IDs, so they take as long as wrong PINs.
let dummyHash: string | null = null;
const DUMMY_HASH_PROMISE = () => (dummyHash ? Promise.resolve(dummyHash) : bcrypt.hash("no-such-user", 10).then((h) => (dummyHash = h)));

export type LoginResult = { ok: true } | { ok: false; error: "invalid" | "locked"; minutes?: number };

export async function login(employeeId: string, pin: string): Promise<LoginResult> {
  const db = await getDb();
  const id = employeeId.trim().toUpperCase();
  const [u] = await db.select().from(users).where(eq(users.employeeId, id)).limit(1);

  if (!u || !u.active) {
    await bcrypt.compare(pin, await DUMMY_HASH_PROMISE());
    return { ok: false, error: "invalid" };
  }

  const now = new Date();
  if (u.lockedUntil && u.lockedUntil > now) {
    return { ok: false, error: "locked", minutes: Math.ceil((u.lockedUntil.getTime() - now.getTime()) / 60000) };
  }

  const valid = PIN_PATTERN.test(pin) && (await bcrypt.compare(pin, u.pinHash));
  if (!valid) {
    const attempts = u.failedAttempts + 1;
    const lock = attempts >= MAX_FAILED_ATTEMPTS;
    await db
      .update(users)
      .set({
        failedAttempts: lock ? 0 : attempts,
        lockedUntil: lock ? new Date(now.getTime() + LOCK_MINUTES * 60000) : null,
      })
      .where(eq(users.id, u.id));
    return lock ? { ok: false, error: "locked", minutes: LOCK_MINUTES } : { ok: false, error: "invalid" };
  }

  await db.update(users).set({ failedAttempts: 0, lockedUntil: null }).where(eq(users.id, u.id));
  await startSession(u.id, u.sessionVersion, u.language);
  return { ok: true };
}

export async function startSession(uid: number, ver: number, language?: string) {
  const token = await signSession({ uid, ver });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
  if (language) setLocaleCookie(store, language);
}

export async function logout() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export function setLocaleCookie(store: Awaited<ReturnType<typeof cookies>>, language: string) {
  store.set("locale", language === "hi" ? "hi" : "en", {
    path: "/",
    sameSite: "lax",
    maxAge: 365 * 24 * 3600,
  });
}
