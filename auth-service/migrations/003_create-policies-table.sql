-- Up Migration: Create resource policies table
-- Policies define who can access which documents and with what permissions.

CREATE TABLE policies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission VARCHAR(50) NOT NULL DEFAULT 'read',
  granted_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(document_id, user_id)
);

CREATE INDEX idx_policies_document_id ON policies (document_id);
CREATE INDEX idx_policies_user_id ON policies (user_id);

-- permission values: 'owner', 'write', 'read'

---- undo ----

DROP TABLE IF EXISTS policies;
