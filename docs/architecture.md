# Architecture

One Next.js app (App Router) on Vercel and one Postgres database. There
are no accounts: a visitor opens a demo and gets a business of their own.

## Request flow

```
browser ── proxy.ts (picks /es or /en) ── app/[lang]/...
                                            │
            server components ── src/server/* ── Postgres (Drizzle, pg Pool)
            server actions (app/actions.ts) ─┘
            /api/live   polled by the shell every 2.5 s
            /api/export the owner's Excel file
```

- **Landing** (`app/[lang]/page.tsx`, static). The phone and the desk
  run entirely in the browser: `buildSample` generates the same business
  the server would, from the seed `timbre`, and `sample/views.ts` derives
  the agenda and the free times from it. No database load for visitors
  who only look.
- **Open the full system** (`startDemo`). Validates the form with Zod,
  limits demos per visitor per hour (the visitor is an HMAC of their IP,
  never the IP itself), creates the workspace from the same seed in one
  transaction, replays the bookings made on the landing, sets the session
  cookie and redirects to the agenda.
- **System** (`app/[lang]/app/*`). Every page reads the session, loads
  its data inside `<Suspense>` and renders. Writes go through server
  actions that check the role, write, bump the workspace version and call
  `refresh()`.
- **Booking page** (`app/[lang]/r/[slug]`). Public, no session. Books
  with source `online`, limited per workspace per hour.

## Data

Every table carries `workspace_id` and every primary key starts with it,
so one business can never read another's rows. The tables: workspaces,
staff, services, staff_services, shifts, clients, appointments, payments,
closings and follow_ups (`src/server/db/schema.ts`).

- **Workspaces** expire 3 days after the last visit. A visit pushes the
  expiry forward at most once an hour, after the response is sent.
  Expired ones are deleted lazily, a few at a time, when a new demo opens.
- **Appointments** carry the booking number shown on the slip. A
  Postgres exclusion constraint on (workspace, staff member, time range)
  refuses overlaps, except for cancelled bookings and no-shows.
- **Money** is integer cents in the workspace's currency. Sample prices
  are scaled by time zone so they look local.
- **Version.** Each write bumps `workspaces.version` while holding the
  row lock, which also serialises writes within one business.

## Live updates

The shell polls `/api/live` every 2.5 seconds while the tab is visible
and someone has used it in the last 10 minutes.
The route returns the workspace version and the latest online booking.
A new version triggers `router.refresh()`; a new online booking rings the
bell, shows a notice, closes the QR popover and highlights the slip.

## Sessions and roles

The session is a signed JWT (HS256, 7 days) in an httpOnly cookie holding
the workspace id and the role. Roles are owner and front desk;
`domain/permissions.ts` lists what each may do, and every action and
route checks it on the server.

## Security

Content security policy without nonces (pages stay prerendered), no
framing, nosniff, strict referrer policy, HSTS. Input is validated with
Zod at every action and route. Secrets come from the environment.

## Tests

- `src/domain/*.test.ts` pure rules.
- `src/server/*.test.ts` real SQL against PGlite with the migrations
  applied, one database per test file.
- `e2e/` Playwright against a production build and the local database.
