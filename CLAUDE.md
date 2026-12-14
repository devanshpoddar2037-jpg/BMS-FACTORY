# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Next.js **16** (App Router, Turbopack), React 19, TypeScript, Tailwind v4, Drizzle ORM + Postgres, next-intl. Internal factory app for Poddar Hydrocarbons: staff, tasks, GPS attendance, production logs, dashboard and Excel exports, in English and Hindi. Mobile-first.

## Commands

```bash
npm run dev                 # http://localhost:3000 (local DB auto-migrates on first query)
npm run db:reset            # wipe .data/ and seed demo data (stop the dev server first)
npm run db:generate         # after editing db/schema.ts → new SQL in db/migrations/
npm run typecheck           # tsc --noEmit (run `npx next typegen` first if PageProps/LayoutProps are missing)
npm run lint
npm test                    # vitest unit tests (tests/unit)
npx vitest run tests/unit/permissions.test.ts -t "workers can never"   # single file / single test
npm run test:e2e            # Playwright: prepares .data/e2e, runs `next build` + `next start -p 3100`
npx playwright test -g "exports"                                        # single e2e test
```

Demo test logins are in the header comment of `scripts/seed-demo.mts`.

## Gotchas

- **Local DB is PGlite** (embedded Postgres in `.data/pglite`), used when `DATABASE_URL` is unset. Only one process may open it: stop `npm run dev` before running seed/migrate scripts. `PGLITE_DIR` selects another directory (e2e uses `.data/e2e`). Production uses `DATABASE_URL` (Supabase pooler, `prepare: false`). Migrations run at build time via `vercel.json`.
- `db/client.ts` (`connect()`) is shared by app and scripts. `db/index.ts` (`getDb()`) is the app entry and imports `server-only`, so **scripts must import `db/client`**. Scripts are `.mts` and run with `tsx` because they use top-level await.
- `cacheComponents` is **off** on purpose (all pages are per-user and dynamic). Auth redirect lives in `proxy.ts` (Next 16's renamed middleware). It only checks that the cookie exists; real verification is `getCurrentUser()`.
- Files with `"use server"` may only export async functions, and **every export is a publicly callable endpoint**. Keep queries/helpers in `lib/` and always call `requireUser()`/`requireRole()` and a permission check inside each action.
- Don't run `next typegen` while `next dev` is running: both write `.next/dev/types` and can corrupt it (fix: `rm -rf .next/dev/types`).
- Time zone: all calendar logic is in factory local time (`APP_TIMEZONE`, default `Asia/Kolkata`) via `lib/time.ts`, never server time. Dates are `"YYYY-MM-DD"` strings. In SQL, group by local day with `localDay()` from `lib/sql-time.ts`: a bound tz parameter makes Postgres reject the GROUP BY.

## Architecture

- **Auth** (`lib/auth.ts`, `lib/session.ts`): Employee ID + bcrypt-hashed PIN, a signed JWT in the httpOnly cookie `bms_session` holding `{uid, ver}`. `users.sessionVersion` is bumped on PIN reset, PIN change or deactivation to revoke sessions. The `(app)/layout.tsx` redirects users with `mustChangePin` to `/change-pin`.
- **Permissions** (`lib/permissions.ts`) are pure functions over `{id, role, supervisorId}`, with unit tests. "Team" means: admin = everyone, supervisor = self + direct reports (`users.supervisorId`), worker = self. The SQL equivalent is `teamCondition()` in `lib/queries/people.ts`, which applies to the joined `users` table. Use both: SQL for list scoping, pure functions for per-record checks.
- **Pages** live under the `app/(app)/` route group (shared shell: sidebar on desktop, bottom nav on phone). Reads happen in server components through `lib/queries/*`. Mutations are server actions in each route's `actions.ts`.
- **Server action convention:** forms use `useActionState` and return `ActionState` from `lib/action-state.ts` via `fail(key)` / `ok(key)`. `error`/`success` are **translation keys** under `errors.*` / `success.*`, rendered by `<FormMessage>`. `ok()` sets `nonce`, and forms use `key={state?.nonce}` to reset after success. Validate FormData with `parseForm(zodSchema, formData)` from `lib/validation.ts`.
- **i18n:** next-intl **without locale routing**. The locale comes from the `locale` cookie (`i18n/request.ts`), set at login from `users.language` and by the header toggle. All UI text lives in `messages/en.json` and `messages/hi.json`. `tests/unit/messages.test.ts` fails unless both files have identical keys and placeholders, so add every new string to both. Notifications store a `type` + `params`, rendered in the reader's language (`notifications.<type>`).
- **Background work** (`lib/jobs.ts`): `runDailyJobs()` generates recurring tasks (`lib/recurring.ts`; "daily" skips `settings.weeklyOffDays`), marks absences for ended shifts over the last 2 days (night shifts), and sends overdue alerts once (`tasks.overdueNotifiedAt`). Every step is idempotent (unique indexes + `onConflictDoNothing`). It is triggered by Vercel Cron → `app/api/cron/daily` (Bearer `CRON_SECRET`), and also by `backgroundSweep()` via `after()` in the app layout (throttled, and runs the daily job if `settings.lastDailyJobDate` isn't today).
- **Attendance:** pure rules (geofence, late marking, shift lookup) are in `lib/attendance-rules.ts`; DB helpers are in `lib/attendance.ts`. `workDayFor()` assigns post-midnight check-ins to the previous day's night shift. One row per `(userId, date)`; check-in overwrites an auto-marked absent row.
- **Photos** (`lib/storage.ts`): local `.data/uploads` or a private Supabase Storage bucket (when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set). They are never public: they're served by `app/api/photos/[id]`, which checks task permissions. The client compresses images to JPEG (max side 1600 px) in `components/photo-picker.tsx`; the server sniffs magic bytes.
- **Exports:** `lib/export.ts` (ExcelJS), served by `app/api/export/[type]`, scoped to the user's team, with headers from the `exports.*` translations.
- **Settings:** a single row in the `settings` table (`id = 1`), read through `getSettings()`. Sensitive edits write to `audit_log` via `lib/audit.ts`.

## UI

Shared primitives are in `components/ui.tsx` (Button, Field, Card, Badge…) and `components/form-bits.tsx`. The brand color is the Tailwind `brand-*` scale in `app/globals.css`. Charts (`components/daily-bar-chart.tsx`) are single-series on one axis. Products use different units (L, kg), so never plot several products on one axis.
