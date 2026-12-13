# 4. No accounts: a signed cookie holds the session

Date: 2026-12-12 · Status: accepted

## Context

Asking a prospective client to sign up before seeing the demo loses
most of them, and storing their emails brings obligations.

## Decision

Opening the demo sets a signed JWT cookie with the workspace id and the
role. Switching between owner and front desk re-signs it. Nothing
personal is stored about the visitor; the hourly limit uses an HMAC of
the IP address.

## Consequences

Losing the cookie means losing the demo, which is acceptable for sample
data. A real deployment would add accounts and per-staff logins.
