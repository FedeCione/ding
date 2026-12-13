# 2. Overlapping bookings are refused by the database

Date: 2026-12-12 · Status: accepted

## Context

Two people can book the same person at the same time from the desk and
the public page within the same second. Checking availability in code
and then inserting leaves a race.

## Decision

A Postgres exclusion constraint (btree_gist) on workspace, staff member
and the booking's time range, ignoring cancelled bookings and no-shows.
The code still checks availability first to give a good message; the
constraint is the guarantee, and its error (23P01) becomes "that time
was just taken".

## Consequences

Needs the btree_gist extension, available on Neon and in PGlite, which
the tests use.
