-- NERVIY-NERO: additional durable state domains
-- Apply after 0001_durable_state.sql. This migration is additive and idempotent.
BEGIN;

INSERT INTO nerviy_state_store (namespace, payload, revision)
VALUES
  ('ai_vault', '{}'::jsonb, 1),
  ('memory_evolution', '{"memories":[],"skills":[],"evaluations":[],"experiments":[],"collectiveInsights":[]}'::jsonb, 1),
  ('tasks', '{"items":[]}'::jsonb, 1),
  ('app_rules', '{}'::jsonb, 1),
  ('feature_schedule', '{"version":1,"items":{},"updatedAt":0}'::jsonb, 1)
ON CONFLICT (namespace) DO NOTHING;

COMMIT;
