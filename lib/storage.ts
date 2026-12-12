import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Photo storage.
 *  - Production: private Supabase Storage bucket (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
 *  - Local dev:  files under ./.data/uploads
 * Files are never public: they're served through /api/photos/[id], which checks permissions.
 */
const bucket = process.env.SUPABASE_STORAGE_BUCKET || "task-photos";
let supabase: SupabaseClient | null = null;

function remote(): SupabaseClient | null {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    // Vercel's filesystem is read-only and wiped between requests: local files would be lost.
    if (process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_UPLOADS_IN_PRODUCTION) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in production for photo storage.");
    }
    return null;
  }
  supabase ??= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  return supabase;
}

const localRoot = () => path.join(process.cwd(), ".data", "uploads");

function safeLocalPath(key: string): string {
  const p = path.resolve(localRoot(), key);
  if (!p.startsWith(localRoot() + path.sep)) throw new Error("Invalid storage key");
  return p;
}

export async function putFile(key: string, data: Buffer, contentType: string): Promise<void> {
  const r = remote();
  if (r) {
    const { error } = await r.storage.from(bucket).upload(key, data, { contentType, upsert: false });
    if (error) throw error;
    return;
  }
  const p = safeLocalPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, data);
}

/** Either the bytes (local) or a short-lived signed URL to redirect to (Supabase). */
export async function getFile(key: string): Promise<{ data: Buffer } | { url: string } | null> {
  const r = remote();
  if (r) {
    const { data, error } = await r.storage.from(bucket).createSignedUrl(key, 120);
    return error || !data ? null : { url: data.signedUrl };
  }
  try {
    return { data: await fs.readFile(safeLocalPath(key)) };
  } catch {
    return null;
  }
}

export async function deleteFiles(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const r = remote();
  if (r) {
    await r.storage.from(bucket).remove(keys);
    return;
  }
  await Promise.all(keys.map((k) => fs.rm(safeLocalPath(k), { force: true })));
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS_PER_UPDATE = 4;

/** Check magic bytes, not just the browser-supplied type. */
export function sniffImageType(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}
