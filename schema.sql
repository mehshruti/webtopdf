-- Vellum — PostgreSQL Database Schema
-- Automatically created on first API request when DATABASE_URL is configured.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(40) NOT NULL DEFAULT 'Developer',
  bio VARCHAR(240) NOT NULL DEFAULT '',
  accent VARCHAR(10) NOT NULL DEFAULT '#0d9488',
  defaults JSONB NOT NULL DEFAULT '{"pageSize":"a4","orientation":"portrait","margin":"normal","theme":"modern","includeFooter":true,"includeWebImages":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pdf_exports (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename VARCHAR(160) NOT NULL,
  mode VARCHAR(24) NOT NULL,
  pages INTEGER NOT NULL DEFAULT 1,
  page_size VARCHAR(48) NOT NULL DEFAULT 'A4 • portrait',
  source_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pdf_exports_user_created
  ON pdf_exports (user_id, created_at DESC);
