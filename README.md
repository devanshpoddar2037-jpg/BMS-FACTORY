# Poddar Hydrocarbons — staff, tasks, attendance & production

Internal web app for Poddar Hydrocarbons. Works on phones (installable to the home screen) and desktop, in English and Hindi.

| Role | Can do |
|---|---|
| **Worker** | Check in/out (GPS), see & update own tasks (status, notes, photos), log production, request leave |
| **Supervisor** | Everything a worker can, plus assign tasks to their team, team board, approve leave, correct attendance, dashboard & Excel reports for their team |
| **Admin** | Everything, for the whole factory, plus people, departments, shifts, products, factory location & rules |

## Run it locally

Requires Node.js 20+.

```bash
npm install
npm run db:reset      # creates a local database in .data/ with demo data
npm run dev           # http://localhost:3000
```

Demo sign-ins (test values only) are listed at the top of `scripts/seed-demo.mts`.
Locally the database is an embedded Postgres (PGlite) in `.data/pglite` and photos are saved in `.data/uploads`. **Stop `npm run dev` before running `db:reset` / `db:seed`.**

## Tests

```bash
npm test              # unit tests: permissions, geofence, late/absent rules, recurrence, translations
npm run test:e2e      # builds the app and drives it in Chromium against a throwaway database
npm run typecheck && npm run lint
```

First time only for e2e: `npx playwright install chromium`.

## How things work

- **Login:** Employee ID + 4–6 digit PIN. Admin creates accounts with a starting PIN; people must choose their own PIN on first sign-in. 5 wrong tries lock the account for 15 minutes. "Reset PIN" (admin) unlocks it and signs the person out everywhere.
- **Attendance:** the Check in button reads the phone's GPS and the server checks the distance to the factory location (Settings → Factory & rules). Outside the allowed distance, check-in is refused. If GPS is unavailable, check-in is refused, or (if you allow it) accepted and flagged for supervisor review. Check-ins later than shift start + grace minutes are marked **Late**. People with a shift who never check in are marked **Absent** after their shift ends (not on weekly off days; approved leave shows as **On leave**). Night shifts that cross midnight are handled.
- **Tasks:** supervisors/admins assign tasks (one-off or recurring: every working day, chosen weekdays, or a day of the month). Workers move them through To do → In progress → Blocked/Done, adding notes and photos (compressed on the phone before upload). Everyone involved gets an in-app notification. Overdue tasks are highlighted and notified once.
- **Daily job:** `/api/cron/daily` runs every night at 00:05 IST (Vercel Cron, see `vercel.json`): creates the day's recurring tasks, marks absences and sends overdue alerts. It's safe to run repeatedly, and the app also runs it automatically on page loads if it was missed. Admins can trigger it from Settings → Factory & rules.
- **Reports:** Dashboard (KPIs, daily production per product, tasks completed, team performance) and Excel downloads for attendance, tasks and production.
- **Audit log:** edits to people, attendance corrections, production edits/deletes, task edits/deletes and exports are recorded in the `audit_log` table.

## Deploying (Supabase + Vercel)

1. **Supabase** (free tier is plenty): create a project (region: Mumbai). Then:
   - Project Settings → Database → copy the **Transaction pooler** connection string → `DATABASE_URL`.
   - Storage → create a **private** bucket named `task-photos`.
   - Project Settings → API → copy the project URL → `SUPABASE_URL` and the `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server-only, never share it).
2. **Vercel:** import this folder (`bms-factory`) as a project and set these environment variables (see `.env.example`):
   `SESSION_SECRET` (run `openssl rand -base64 32`), `DATABASE_URL`, `CRON_SECRET` (another random string), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=task-photos`, `APP_TIMEZONE=Asia/Kolkata`.
   The build command in `vercel.json` applies database migrations before each build.
3. **Create the first admin**, from your computer with `DATABASE_URL` set to the Supabase string:
   ```bash
   DATABASE_URL="postgres://..." npm run create-admin -- --id ADMIN01 --name "Your Name" --pin 482915
   ```
4. Sign in, then in **Settings**: set the factory location (stand at the factory and tap "Use my current location"), check the allowed distance, add shifts, departments, products and people, and assign shifts.
5. Test check-in on a real phone at the gate and adjust the allowed distance if needed.

## Project layout

```
app/(app)/…         signed-in pages: home, tasks, team, attendance, production, dashboard, reports, settings
app/login, change-pin
app/api/…           cron, Excel export, protected photo serving
db/schema.ts        database tables;  db/migrations/ generated SQL (npm run db:generate after schema changes)
lib/                auth, permissions (pure, unit-tested), attendance rules, recurrence, jobs, storage, queries
messages/en.json, hi.json   all interface text (a test checks both languages have the same keys)
tests/unit, tests/e2e
```

ok
