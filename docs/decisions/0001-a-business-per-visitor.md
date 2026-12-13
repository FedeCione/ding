# 1. A sample business per visitor

Date: 2026-12-12 · Status: accepted

## Context

The demo has to show a working system to people deciding whether to hire
the developer. A shared sample business fills with other visitors' test
bookings and lets one visitor see what another typed.

## Decision

Each visitor who opens the full system gets their own workspace, built
from a fixed seed with eight weeks of history. It expires 3 days after
the last visit and is deleted lazily. Opening demos is limited per
visitor per hour.

## Consequences

Every query is scoped by workspace id. Storage grows with visitors, so
cleanup must keep up; workspaces are small (about a thousand bookings) and the
purge runs on every new demo.
