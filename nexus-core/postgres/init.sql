-- NEXUS CORE — Schema Base PostgreSQL (Infraestrutura Modular)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS integration_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  contract_version TEXT NOT NULL DEFAULT '1.0.0',
  status TEXT NOT NULL DEFAULT 'registered',
  endpoint_url TEXT,
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS memory_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  module_key TEXT NOT NULL DEFAULT 'NEXUS_AXIOM',
  scope TEXT NOT NULL CHECK (scope IN ('preference', 'project', 'task', 'knowledge', 'skill')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_memory_owner_scope ON memory_records(owner_id, scope);

CREATE TABLE IF NOT EXISTS file_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  module_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
  sha256 TEXT NOT NULL,
  storage_ref TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id TEXT NOT NULL,
  module_key TEXT NOT NULL,
  action TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('READ_ONLY', 'LOCAL_REVERSIBLE', 'EXTERNAL_OR_DESTRUCTIVE')),
  approved_by TEXT,
  status TEXT NOT NULL,
  redacted_summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO integration_modules (module_key, display_name, contract_version, status, capabilities)
VALUES
  ('NEXUS_AXIOM', 'NEXUS AXIOM Core App', '1.0.0', 'contract_ready', '["chat","agents","blender_bridge","orbit_track","game_hub"]'::jsonb),
  ('FLOCK', 'FLOCK Social & Store', '1.0.0', 'contract_ready', '["feed","communities","cosmetics"]'::jsonb),
  ('KLYRATALK', 'KlyraTalk Characters', '1.0.0', 'contract_ready', '["characters","personas","rules"]'::jsonb),
  ('VYNTARA', 'VYNTARA Integration', '1.0.0', 'contract_ready', '["identity","sync"]'::jsonb),
  ('SANTRA', 'SANTRA Integration', '1.0.0', 'contract_ready', '["automation","events"]'::jsonb)
ON CONFLICT (module_key) DO NOTHING;
