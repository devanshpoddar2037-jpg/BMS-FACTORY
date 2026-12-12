import { z } from "zod";

/** Turn FormData into a plain object (repeated keys become arrays) and validate it. */
export function parseForm<T extends z.ZodType>(schema: T, formData: FormData): z.infer<T> | null {
  const obj: Record<string, unknown> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v !== "string") continue;
    if (k in obj) obj[k] = ([] as unknown[]).concat(obj[k], v);
    else obj[k] = v;
  }
  const r = schema.safeParse(obj);
  return r.success ? r.data : null;
}

export const zId = z.coerce.number().int().positive();
export const zOptId = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().positive().nullable());
export const zOptText = (max = 2000) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() || null : null), z.string().max(max).nullable());
export const zText = (max = 200) => z.string().trim().min(1).max(max);
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const zOptDate = z.preprocess((v) => (v === "" || v == null ? null : v), zDate.nullable());
export const zHm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const zCheckbox = z.preprocess((v) => v === "on" || v === "true" || v === "1", z.boolean());
