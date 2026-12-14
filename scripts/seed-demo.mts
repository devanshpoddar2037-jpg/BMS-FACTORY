/**
 * Demo data for local development and testing.   npm run db:seed
 * Stop `npm run dev` first when using the local PGlite database.
 *
 * Demo logins (TEST VALUES ONLY — never use these in production):
 *   ADMIN01 / 2580   Admin
 *   SUP01   / 1470   Supervisor (team: EMP001-EMP003)
 *   EMP001  / 3690   Worker
 *   EMP002  / 3690   Worker
 *   EMP003  / 3690   Worker (cannot log production)
 */
import bcrypt from "bcryptjs";
import { connect } from "../db/client";
import * as s from "../db/schema";
import { addDays, localDate } from "../lib/time";

const conn = connect();
await conn.migrate();
const db = conn.db;

const existing = await db.select().from(s.users).limit(1);
if (existing.length && !process.argv.includes("--force")) {
  console.log("Database already has users; skipping demo seed. (Use --reset to wipe local data first.)");
  await conn.close();
  process.exit(0);
}

const today = localDate();

await db
  .insert(s.settings)
  .values({ id: 1, factoryName: "Poddar Hydrocarbons", geofenceRadiusM: 200, lateGraceMinutes: 10, weeklyOffDays: [0] })
  .onConflictDoNothing();

const deps = await db
  .insert(s.departments)
  .values([{ name: "Blending" }, { name: "Filling & Packing" }, { name: "Stores" }, { name: "Quality Control" }])
  .returning();
const dep = (n: string) => deps.find((d) => d.name === n)!.id;

const shiftRows = await db
  .insert(s.shifts)
  .values([
    { name: "General", startTime: "09:00", endTime: "18:00" },
    { name: "Morning", startTime: "06:00", endTime: "14:00" },
    { name: "Evening", startTime: "14:00", endTime: "22:00" },
    { name: "Night", startTime: "22:00", endTime: "06:00" },
  ])
  .returning();
const general = shiftRows[0].id;

const h = (pin: string) => bcrypt.hashSync(pin, 10);
const [admin] = await db
  .insert(s.users)
  .values({ employeeId: "ADMIN01", name: "Factory Admin", role: "admin", pinHash: h("2580"), mustChangePin: false })
  .returning();
const [sup] = await db
  .insert(s.users)
  .values({
    employeeId: "SUP01",
    name: "Ramesh Kumar",
    role: "supervisor",
    departmentId: dep("Blending"),
    pinHash: h("1470"),
    mustChangePin: false,
    phone: "9800000001",
  })
  .returning();
const workers = await db
  .insert(s.users)
  .values([
    { employeeId: "EMP001", name: "Suresh Yadav", departmentId: dep("Blending"), supervisorId: sup.id, pinHash: h("3690"), mustChangePin: false },
    { employeeId: "EMP002", name: "Anita Sharma", departmentId: dep("Filling & Packing"), supervisorId: sup.id, pinHash: h("3690"), mustChangePin: false },
    {
      employeeId: "EMP003",
      name: "Mohan Lal",
      departmentId: dep("Stores"),
      supervisorId: sup.id,
      pinHash: h("3690"),
      mustChangePin: false,
      canLogProduction: false,
    },
  ])
  .returning();

await db.insert(s.shiftAssignments).values(
  [sup, ...workers].map((u) => ({ userId: u.id, shiftId: general, fromDate: addDays(today, -30) })),
);

const prods = await db
  .insert(s.products)
  .values([
    { name: "Engine Oil 20W-40", unit: "L" },
    { name: "Hydraulic Oil 68", unit: "L" },
    { name: "Gear Oil EP 90", unit: "L" },
    { name: "Lithium Grease", unit: "kg" },
    { name: "Coolant", unit: "L" },
  ])
  .returning();

// Some tasks in different states
const now = Date.now();
const hrs = (n: number) => new Date(now + n * 3600_000);
const taskRows = await db
  .insert(s.tasks)
  .values([
    { title: "Blend 2,000 L Engine Oil 20W-40 (Tank 3)", priority: "high", status: "in_progress", assignedTo: workers[0].id, createdBy: sup.id, dueAt: hrs(5) },
    { title: "Fill and label 40 drums of Hydraulic Oil 68", priority: "medium", status: "todo", assignedTo: workers[1].id, createdBy: sup.id, dueAt: hrs(26) },
    { title: "Count base oil stock and update register", priority: "low", status: "todo", assignedTo: workers[2].id, createdBy: sup.id, dueAt: hrs(-3) },
    { title: "Clean filling machine nozzles", priority: "medium", status: "done", assignedTo: workers[1].id, createdBy: sup.id, dueAt: hrs(-20), completedAt: hrs(-22) },
    { title: "Prepare weekly QC summary", priority: "medium", status: "todo", assignedTo: sup.id, createdBy: admin.id, dueAt: hrs(48) },
  ])
  .returning();
await db.insert(s.taskUpdates).values([
  { taskId: taskRows[0].id, userId: workers[0].id, fromStatus: "todo", toStatus: "in_progress", note: "Base oil charged, additives next." },
  { taskId: taskRows[3].id, userId: workers[1].id, fromStatus: "todo", toStatus: "done", note: "Done, all 6 nozzles cleaned." },
]);

await db.insert(s.recurringTemplates).values({
  title: "Daily tank area cleaning",
  assignedTo: workers[2].id,
  createdBy: sup.id,
  priority: "medium",
  frequency: "daily",
  dueTime: "17:00",
  startDate: today,
});

// Two weeks of production and attendance history
const prodRows: (typeof s.productionLogs.$inferInsert)[] = [];
const attRows: (typeof s.attendance.$inferInsert)[] = [];
for (let i = 14; i >= 1; i--) {
  const d = addDays(today, -i);
  const dow = new Date(d + "T00:00:00Z").getUTCDay();
  if (dow === 0) continue; // Sunday off
  prods.forEach((p, idx) => {
    if ((i + idx) % 3 === 0) return;
    const base = p.unit === "kg" ? 300 : 1500;
    prodRows.push({ productId: p.id, quantity: base + ((i * 37 + idx * 113) % 900), date: d, shiftId: general, loggedBy: idx % 2 ? workers[0].id : workers[1].id });
  });
  [sup, ...workers].forEach((u, idx) => {
    const late = (i + idx) % 5 === 0;
    const absent = (i + idx) % 11 === 0;
    if (absent) {
      attRows.push({ userId: u.id, date: d, shiftId: general, status: "absent" });
      return;
    }
    const inMin = late ? 9 * 60 + 25 : 8 * 60 + 50;
    const checkIn = new Date(`${d}T${String(Math.floor(inMin / 60)).padStart(2, "0")}:${String(inMin % 60).padStart(2, "0")}:00+05:30`);
    const checkOut = new Date(`${d}T18:05:00+05:30`);
    attRows.push({ userId: u.id, date: d, shiftId: general, status: late ? "late" : "present", checkInAt: checkIn, checkOutAt: checkOut });
  });
}
await db.insert(s.productionLogs).values(prodRows);
await db.insert(s.attendance).values(attRows);

console.log(`✓ Demo data created (${workers.length + 2} users, ${prods.length} products, ${prodRows.length} production entries).`);
console.log("  Demo logins are listed at the top of scripts/seed-demo.mts");
await conn.close();
