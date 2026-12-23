-- NERVIY-NERO: durable OTA publication metadata
-- Apply after 0001 and 0002. Idempotent and non-destructive.
BEGIN;

INSERT INTO nerviy_state_store (namespace, payload, revision)
VALUES (
  'ota_releases',
  '{"active":false,"buildVersion":"2.0.2","apkUrl":"/download/nexus","channel":"all","message":"","timestamp":0}'::jsonb,
  1
)
ON CONFLICT (namespace) DO NOTHING;

COMMIT;
