# 5. The landing's demo runs in the browser

Date: 2026-12-12 · Status: accepted

## Context

Most visitors only look at the landing. Creating a database business for
each of them would waste storage and slow the first paint.

## Decision

The landing builds the sample business in the browser from the same
seed the server uses, and shows bookings landing on the desk without a
server. Opening the full system creates the real workspace and replays
the bookings made on the landing. A test checks that the browser's
agenda and free times match the server's for the same seed.

## Consequences

The sample generator must stay deterministic and free of server-only
code.
