---
name: verify
description: Check a change to Ding end to end, locally and on its Vercel preview, before merging. Use after changing anything under src/, e2e/ or drizzle/, and before merging a PR.
---

# Verify a change

Run from the repo root, with pnpm through corepack on this machine
(`corepack pnpm@10.33.0 <script>`). Show what each step printed, and say plainly
what failed.

## 1. The four checks

`typecheck`, `lint`, `test` (wrapped in `timeout`) and `build`. CI runs the same
on the PR; both must pass.

## 2. End to end

1. `docker compose up -d`, then `db:migrate`.
2. `test:e2e`. Playwright builds the app and serves it on port 3100 with the
   variables in `.env.local`. It covers the landing, a booking from the client's
   phone reaching the front desk, a shared link's picture, an expired demo, and
   the desk booking a new client and charging the visit.
3. For what the change touched, drive it by hand from a separate headless browser
   (`playwright-cli -s=local open`, never Fede's attached Brave). Open a demo from
   the landing, use the changed part, and try one thing that should fail. Take
   screenshots at 1280 px and at phone width, and look at them.

## 3. On the preview

Vercel builds a preview of the PR's branch, and its link is in Vercel's comment on
the PR (`gh api repos/FedeCione/ding/issues/<number>/comments`). Previews sit
behind Vercel's login: a plain request redirects to `vercel.com/sso-api`. To get in,
send `x-vercel-protection-bypass: <secret>` and `x-vercel-set-bypass-cookie: true`
(with curl `-H`, or in the browser through `page.context().setExtraHTTPHeaders()`
in a `run-code` script). The secret is `VERCEL_AUTOMATION_BYPASS_SECRET` in
`.env.local`. A Python step writes it into a temporary script without printing it,
and the script is deleted once it has run. If `.env.local` has no secret yet, say
so and skip this step. Fede generates it in Vercel: the project, then Settings,
Deployment Protection, Protection Bypass for Automation.

Open a demo there and check the part the change touched.

After the merge, check `https://ding-demo.vercel.app` the same way.

## 4. Clean up

Stop everything you started:
- any server on 3100 (find its PID with `netstat -ano | grep :3100`, then
  `taskkill //PID <pid> //T //F`);
- `docker compose stop`;
- `playwright-cli -s=local close`.
