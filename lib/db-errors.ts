/** Postgres unique_violation (works for both postgres-js and PGlite, wrapped or not). */
export function isUniqueViolation(e: unknown): boolean {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    if ((cur as { code?: string }).code === "23505") return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}

/** Postgres foreign_key_violation: a row elsewhere still points at the one being deleted. */
export function isForeignKeyViolation(e: unknown): boolean {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    if ((cur as { code?: string }).code === "23503") return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}
