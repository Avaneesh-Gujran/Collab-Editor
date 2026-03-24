-- Up Migration: Create documents table

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  owner_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_documents_owner_id ON documents (owner_id);
CREATE INDEX idx_documents_updated_at ON documents (updated_at DESC);

---- undo ----

DROP TABLE IF EXISTS documents;
