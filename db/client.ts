import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import path from "node:path";
import fs from "node:fs";
import * as schema from "./schema";

/**
 *  - DATABASE_URL set  -> real Postgres (Supabase in production)
 *  - not set (local)   -> embedded PGlite stored in ./.data/pglite
 * Both expose the same Drizzle query API.
 */
export type DB = PostgresJsDatabase<typeof schema>;

export type Connection = { db: DB; migrate: () => Promise<void>; close: () => Promise<void> };

const migrationsFolder = path.join(process.cwd(), "db", "migrations");

export function connect(): Connection {
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url, {
      // Required by Supabase's transaction pooler.
      prepare: false,
      max: 5,
      // One query per connection at a time. Pipelining several queries on one socket
      // through the Supabase pooler left server connections stuck mid-query and
      // requests hanging until Vercel's 300 s timeout.
      max_pipeline: 1,
      // Vercel suspends idle function instances, which silently kills their sockets.
      // Close idle connections early and recycle old ones so a resumed instance opens
      // fresh connections instead of waiting forever on dead ones.
      idle_timeout: 10,
      max_lifetime: 60 * 5,
      connect_timeout: 10,
      keep_alive: 30,
    });
    const db = drizzlePg(client, { schema });
    return {
      db,
      migrate: () => migratePg(db, { migrationsFolder }),
      close: () => client.end(),
    };
  }
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_PGLITE_IN_PRODUCTION) {
    throw new Error("DATABASE_URL is not set. Configure it before running in production.");
  }
  // PGLITE_DIR lets tests use their own throwaway database.
  const dir = process.env.PGLITE_DIR ? path.resolve(process.env.PGLITE_DIR) : path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzlePglite(client, { schema });
  return {
    db: db as unknown as DB,
    migrate: () => migratePglite(db, { migrationsFolder }),
    close: () => client.close(),
  };
}

export { schema };
