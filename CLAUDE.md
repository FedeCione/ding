@AGENTS.md

# Ding

Bookings, clients and the till for appointment businesses, built as a
demo: each visitor gets a sample business that expires 3 days after the
last visit. Read docs/architecture.md before larger changes.

## Commands

On this Windows machine run pnpm through corepack:
`corepack pnpm@10.33.0 <script>`.

- `dev` (port 3000) · `build` · `start`
- `test` (Vitest + PGlite; wrap in `timeout` when scripting) · `typecheck`
  (runs `next typegen` first, so route types exist) · `lint`
- `test:e2e` (Playwright; builds and serves on port 3100; needs the
  database from `docker compose up -d`)
- `db:generate` after editing `src/server/db/schema.ts`, then `db:migrate`

To check a change end to end, locally and on its preview, use the `verify`
skill (`.claude/skills/verify/SKILL.md`). CI runs typecheck, lint, test and
build on every PR.

## Rules that bite in this Next.js version

- Cache Components is on. Cookies, headers, params of dynamic segments,
  searchParams and uncached reads go inside `<Suspense>`; call
  `await io()` (from `next/cache`) before `new Date()` in server code.
- A `'use server'` file may only export async functions.
- `refresh()` from `next/cache` works only inside server actions.
- `proxy.ts` replaces middleware.

## Conventions

- Every table is keyed by `workspace_id`; never query without it. Server
  functions take `db` and the workspace id first, and `now` last when time
  matters, so tests can set the time.
- Money is integer cents; `money()` formats it.
- All interface wording lives in `src/i18n/ui.ts`, in Spanish and English.
- Interface copy: plain words, sentence case, neutral Spanish with "tú".
  No contact details anywhere in the demo.
- Tests first for domain and server code; factories in
  `src/server/testing/business.ts`.
- Prettier (single quotes, trailing commas) and LF line endings.
- `vercel.json` migrates before every build, previews included, so read a
  migration before pushing its branch.
