# Timbre

Bookings, clients and the till for small businesses that work by
appointment: hair salons, clinics, workshops and vets.

Clients book from their phone: service, person, day and time. The front
desk sees each booking arrive the moment it is made, checks people in,
takes payment and closes the till. The owner sees what sells, who is
busy, which hours fill up and which clients stopped coming, and
downloads all of it as one Excel file.

This repository is a working demo. Every visitor gets their own sample
business with eight weeks of history, priced in what things cost where
they are. It is deleted three days after the last visit.

## What it does

- **Agenda.** One column per person, a pastel slip per booking, the
  week's counts, and the actions on a slip: arrived, take payment,
  reschedule, no-show, cancel. Two bookings can never overlap: the
  database refuses it.
- **Booking page.** A public page and its QR code. A booking made there
  rings at the front desk within seconds.
- **Clients.** Search by name or phone, the history and what each client
  owes, and a list of regulars who stopped coming, sorted by what they
  spent, with a win-back message ready to paste.
- **Till.** What the drawer should hold, takings by method, visits done
  but not paid, cash expenses and the daily close with its difference.
- **Reports** (owner only). Sales, visits, average ticket, occupancy,
  no-shows and new clients against the previous period; weekly sales,
  best sellers, each person's sales and occupancy, payment methods and a
  weekday-by-hour heatmap. Every chart has a table view.
- **Two roles.** Owner and front desk; the desk can't see reports, past
  closings or the export.
- Spanish and English.

## Stack

Next.js 16 (App Router, Cache Components, server actions), React 19,
TypeScript, Tailwind CSS 4, PostgreSQL with Drizzle ORM, Zod, jose
(signed session cookie), Vitest with PGlite, Playwright.

## Run it locally

You need Node 20.9 or later, pnpm 10 and Docker.

```bash
pnpm install
docker compose up -d          # Postgres on port 5435
cp .env.example .env.local    # then set SESSION_SECRET
pnpm db:migrate
pnpm dev                      # http://localhost:3000
```

## Tests

```bash
pnpm test          # unit and database tests (PGlite, no Docker needed)
pnpm typecheck
pnpm lint
pnpm test:e2e      # builds, serves on :3100 and drives the main flows
```

The end-to-end suite needs the database from `compose.yaml` running.

## Deploy

Vercel with a Neon Postgres database from the Vercel Marketplace, both
on free plans. The Neon integration sets `DATABASE_URL` and
`DATABASE_URL_UNPOOLED`; add `SESSION_SECRET` yourself. `vercel.json`
runs the migrations before each build.

## Layout

```
src/domain   pure rules: availability, money, reports, client standing, sample data
src/server   database access, bookings, clients, till, export, sessions
src/ui       shared components: booking flow, agenda board, form kit
src/app      routes, server actions and the two API routes
src/i18n     Spanish and English wording
e2e          Playwright tests
docs         architecture and decision records
```

See [docs/architecture.md](docs/architecture.md) for how it fits
together and [docs/decisions](docs/decisions) for why.
