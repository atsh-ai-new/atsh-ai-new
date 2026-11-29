BEGIN;
SELECT pg_advisory_xact_lock(hashtext('unified-journey-message-dispatch-schema'));
CREATE TABLE IF NOT EXISTS unified_journey_message_dispatch (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES customer_journey_projects(id) ON DELETE CASCADE,
  actor_id text NOT NULL,
  results jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS unified_journey_dispatch_project_time ON unified_journey_message_dispatch(project_id,created_at DESC);
CREATE INDEX IF NOT EXISTS unified_journey_dispatch_actor_time ON unified_journey_message_dispatch(actor_id,created_at DESC);
COMMIT;
