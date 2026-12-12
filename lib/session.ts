/** Signed, httpOnly session cookie (no session table needed). */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "bms_session";
export const SESSION_DAYS = 30;

export type SessionPayload = { uid: number; ver: number };

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters.");
    }
    // Local development only.
    return new TextEncoder().encode("dev-only-insecure-secret-change-me-0123456789");
  }
  return new TextEncoder().encode(s);
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT({ ver: p.ver })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(p.uid))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    const uid = Number(payload.sub);
    if (!Number.isInteger(uid)) return null;
    return { uid, ver: Number(payload.ver ?? 0) };
  } catch {
    return null;
  }
}
