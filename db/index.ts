import "server-only";
import { connect, type DB } from "./client";

export type { DB };

type Holder = { db: DB; ready: Promise<void> };
const g = globalThis as unknown as { __bmsDb?: Holder };

function holder(): Holder {
  if (!g.__bmsDb) {
    const conn = connect();
    // Local PGlite is migrated automatically on first use. Production runs `npm run db:migrate` at deploy time.
    const ready = process.env.DATABASE_URL ? Promise.resolve() : conn.migrate();
    g.__bmsDb = { db: conn.db, ready };
  }
  return g.__bmsDb;
}

/** Use in every server-side data access: `const db = await getDb()` */
export async function getDb(): Promise<DB> {
  const h = holder();
  await h.ready;
  return h.db;
}
