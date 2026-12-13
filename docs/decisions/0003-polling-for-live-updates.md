# 3. Polling for live updates

Date: 2026-12-12 · Status: accepted

## Context

The front desk must see online bookings arrive. The app runs on
serverless functions, which don't hold WebSocket connections, and the
demo must stay on free plans.

## Decision

The shell polls a tiny route every 2.5 seconds while the tab is
visible. The route compares a version number that every write bumps.

## Consequences

Up to 2.5 seconds of delay, which is fine for a front desk. One small
query per open tab every 2.5 seconds; hidden tabs don't poll, and a tab
nobody has touched for 10 minutes pauses until someone moves the mouse
or presses a key, so a forgotten tab doesn't keep the free database
awake. A real front desk would want that pause longer or gone.
