/**
 * Create the first admin account on a fresh (production) database.
 *   npm run create-admin -- --id ADMIN01 --name "Your Name" --pin 482915
 * The admin is asked to choose a new PIN on first login.
 */
import bcrypt from "bcryptjs";
import { connect } from "../db/client";
import { settings, users } from "../db/schema";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}
const id = arg("id")?.toUpperCase();
const name = arg("name");
const pin = arg("pin");
if (!id || !name || !pin || !/^\d{4,6}$/.test(pin)) {
  console.error('Usage: npm run create-admin -- --id ADMIN01 --name "Your Name" --pin 482915   (PIN: 4-6 digits)');
  process.exit(1);
}

const conn = connect();
await conn.migrate();
await conn.db.insert(settings).values({ id: 1 }).onConflictDoNothing();
await conn.db.insert(users).values({ employeeId: id, name, role: "admin", pinHash: bcrypt.hashSync(pin, 10), mustChangePin: true });
console.log(`✓ Admin ${id} created. Sign in and choose a new PIN.`);
await conn.close();
