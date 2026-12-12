/**
 * Fresh throwaway database for end-to-end tests (PGLITE_DIR=.data/e2e):
 * demo data + factory location set so the GPS check can be exercised.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const dir = path.resolve(process.env.PGLITE_DIR ?? ".data/e2e");
fs.rmSync(dir, { recursive: true, force: true });
execSync("npx tsx scripts/seed-demo.mts", { stdio: "inherit", env: { ...process.env, PGLITE_DIR: dir } });

const { connect } = await import("../../db/client");
const { settings } = await import("../../db/schema");
const conn = connect();
await conn.db.update(settings).set({ factoryLat: 22.5726, factoryLng: 88.3639, geofenceRadiusM: 200, allowGpsFallback: false });
await conn.close();
console.log("✓ e2e database ready");
