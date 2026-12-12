import { sql, type AnyColumn } from "drizzle-orm";
import { TZ } from "./time";

// Inlined as a literal (not a bind parameter) so identical expressions in SELECT and
// GROUP BY match. Validated so it can never carry SQL.
if (!/^[A-Za-z0-9_+\-/]+$/.test(TZ)) throw new Error(`Invalid APP_TIMEZONE: ${TZ}`);
const tzLiteral = sql.raw(`'${TZ}'`);

/** The factory-local calendar day ("YYYY-MM-DD") of a timestamptz column. */
export const localDay = (col: AnyColumn) => sql<string>`to_char(${col} at time zone ${tzLiteral}, 'YYYY-MM-DD')`;
