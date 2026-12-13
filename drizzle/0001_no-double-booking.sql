-- Postgres itself refuses two live bookings of one professional that overlap,
-- whatever code writes them. Cancelled and missed ones free their time.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_no_overlap" EXCLUDE USING gist (
  "workspace_id" WITH =,
  "staff_id" WITH =,
  tstzrange("starts_at", "ends_at") WITH &&
) WHERE ("status" NOT IN ('cancelled', 'no_show'));
