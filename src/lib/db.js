import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Pool } from "pg";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

const DEFAULT_PREFS = {
  pageSize: "a4",
  orientation: "portrait",
  margin: "normal",
  theme: "modern",
  includeFooter: true,
  includeWebImages: true
};

// ---------------- Local Fallback Store (when DATABASE_URL is empty) ----------------
function readLocalStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const init = { secret: crypto.randomBytes(32).toString("hex"), users: [], exports: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(init, null, 2), "utf8");
    return init;
  }
  try {
    const data = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
    if (!data.secret) data.secret = crypto.randomBytes(32).toString("hex");
    if (!Array.isArray(data.users)) data.users = [];
    if (!Array.isArray(data.exports)) data.exports = [];
    return data;
  } catch {
    const init = { secret: crypto.randomBytes(32).toString("hex"), users: [], exports: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(init, null, 2), "utf8");
    return init;
  }
}

function writeLocalStore(store) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

export function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 8) {
    return process.env.SESSION_SECRET.trim();
  }
  return readLocalStore().secret;
}

// ---------------- PostgreSQL Pool (when DATABASE_URL is set) ----------------
export function isPostgresConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

let pool;
let schemaReady = false;

function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL.trim();
    const needsSsl =
      url.includes("sslmode=require") ||
      url.includes("neon.tech") ||
      url.includes("supabase.") ||
      url.includes("render.com");
    pool = new Pool({
      connectionString: url,
      ssl: needsSsl ? { rejectUnauthorized: false } : false,
      max: 8,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000
    });
  }
  return pool;
}

async function ensureSchema() {
  if (!isPostgresConfigured() || schemaReady) return;
  const p = getPool();
  await p.query(`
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
  `);
  await p.query(`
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
  `);
  await p.query(`
    CREATE INDEX IF NOT EXISTS idx_pdf_exports_user_created
    ON pdf_exports (user_id, created_at DESC);
  `);
  schemaReady = true;
}

function mapPgUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role || "Developer",
    bio: row.bio || "",
    accent: row.accent || "#0d9488",
    defaults: row.defaults || DEFAULT_PREFS,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
  };
}

function mapPgExport(row) {
  return {
    id: row.id,
    userId: row.user_id,
    filename: row.filename,
    mode: row.mode,
    pages: row.pages,
    pageSize: row.page_size,
    sourceUrl: row.source_url || "",
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
  };
}

// ---------------- Unified Data Access Layer ----------------
export async function findUserByEmail(email) {
  if (isPostgresConfigured()) {
    await ensureSchema();
    const res = await getPool().query("SELECT * FROM users WHERE email = $1 LIMIT 1", [email]);
    return mapPgUser(res.rows[0]);
  }
  const store = readLocalStore();
  return store.users.find((u) => u.email === email) || null;
}

export async function findUserById(id) {
  if (isPostgresConfigured()) {
    await ensureSchema();
    const res = await getPool().query("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
    return mapPgUser(res.rows[0]);
  }
  const store = readLocalStore();
  return store.users.find((u) => u.id === id) || null;
}

export async function createUser({ id, name, email, passwordHash, role }) {
  const createdAt = new Date().toISOString();
  const user = {
    id,
    name,
    email,
    passwordHash,
    role: role || "Developer",
    bio: "",
    accent: "#0d9488",
    defaults: { ...DEFAULT_PREFS },
    createdAt
  };
  if (isPostgresConfigured()) {
    await ensureSchema();
    const res = await getPool().query(
      `INSERT INTO users (id, name, email, password_hash, role, bio, accent, defaults, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING *`,
      [id, name, email, passwordHash, user.role, "", user.accent, JSON.stringify(user.defaults), createdAt]
    );
    return mapPgUser(res.rows[0]);
  }
  const store = readLocalStore();
  store.users.push(user);
  writeLocalStore(store);
  return user;
}

export async function updateUser(id, patch) {
  if (isPostgresConfigured()) {
    await ensureSchema();
    const existing = await findUserById(id);
    if (!existing) return null;
    const merged = {
      name: patch.name ?? existing.name,
      role: patch.role ?? existing.role,
      bio: patch.bio ?? existing.bio,
      accent: patch.accent ?? existing.accent,
      defaults: patch.defaults ?? existing.defaults,
      passwordHash: patch.passwordHash ?? existing.passwordHash
    };
    const res = await getPool().query(
      `UPDATE users
       SET name = $2, role = $3, bio = $4, accent = $5, defaults = $6::jsonb, password_hash = $7
       WHERE id = $1
       RETURNING *`,
      [id, merged.name, merged.role, merged.bio, merged.accent, JSON.stringify(merged.defaults), merged.passwordHash]
    );
    return mapPgUser(res.rows[0]);
  }
  const store = readLocalStore();
  const user = store.users.find((u) => u.id === id);
  if (!user) return null;
  if (patch.name !== undefined) user.name = patch.name;
  if (patch.role !== undefined) user.role = patch.role;
  if (patch.bio !== undefined) user.bio = patch.bio;
  if (patch.accent !== undefined) user.accent = patch.accent;
  if (patch.defaults !== undefined) user.defaults = patch.defaults;
  if (patch.passwordHash !== undefined) user.passwordHash = patch.passwordHash;
  writeLocalStore(store);
  return user;
}

export async function listExportsByUser(userId) {
  if (isPostgresConfigured()) {
    await ensureSchema();
    const res = await getPool().query(
      "SELECT * FROM pdf_exports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30",
      [userId]
    );
    return res.rows.map(mapPgExport);
  }
  const store = readLocalStore();
  return store.exports.filter((e) => e.userId === userId).slice(0, 30);
}

export async function createExport({ id, userId, filename, mode, pages, pageSize, sourceUrl }) {
  const createdAt = new Date().toISOString();
  if (isPostgresConfigured()) {
    await ensureSchema();
    const res = await getPool().query(
      `INSERT INTO pdf_exports (id, user_id, filename, mode, pages, page_size, source_url, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [id, userId, filename, mode, pages, pageSize, sourceUrl || "", createdAt]
    );
    return mapPgExport(res.rows[0]);
  }
  const entry = { id, userId, filename, mode, pages, pageSize, sourceUrl: sourceUrl || "", createdAt };
  const store = readLocalStore();
  store.exports.unshift(entry);
  store.exports = store.exports.slice(0, 500);
  writeLocalStore(store);
  return entry;
}

export async function deleteExportById(userId, exportId) {
  if (isPostgresConfigured()) {
    await ensureSchema();
    await getPool().query("DELETE FROM pdf_exports WHERE id = $1 AND user_id = $2", [exportId, userId]);
    return true;
  }
  const store = readLocalStore();
  store.exports = store.exports.filter((e) => !(e.id === exportId && e.userId === userId));
  writeLocalStore(store);
  return true;
}

export async function deleteExportsByUser(userId) {
  if (isPostgresConfigured()) {
    await ensureSchema();
    await getPool().query("DELETE FROM pdf_exports WHERE user_id = $1", [userId]);
    return true;
  }
  const store = readLocalStore();
  store.exports = store.exports.filter((e) => e.userId !== userId);
  writeLocalStore(store);
  return true;
}

export async function getDbHealth() {
  if (isPostgresConfigured()) {
    try {
      await ensureSchema();
      const [uRes, eRes] = await Promise.all([
        getPool().query("SELECT COUNT(*)::int AS cnt FROM users"),
        getPool().query("SELECT COUNT(*)::int AS cnt FROM pdf_exports")
      ]);
      return {
        connected: true,
        driver: "postgresql",
        label: "PostgreSQL Connected",
        users: uRes.rows[0]?.cnt ?? 0,
        exports: eRes.rows[0]?.cnt ?? 0
      };
    } catch (err) {
      return {
        connected: false,
        driver: "postgresql",
        label: "PostgreSQL Error",
        error: err?.message || "Connection failed"
      };
    }
  }
  const store = readLocalStore();
  return {
    connected: true,
    driver: "local-json",
    label: "Local DB (Set DATABASE_URL for Postgres)",
    users: store.users.length,
    exports: store.exports.length
  };
}
