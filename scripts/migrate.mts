/** Apply database migrations.  npm run db:migrate  (uses DATABASE_URL, or local PGlite when unset) */
import { connect } from "../db/client";

const conn = connect();
await conn.migrate();
await conn.close();
console.log("✓ Migrations applied");
