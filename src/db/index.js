const fs = require('node:fs');
const path = require('node:path');
const { config } = require('../config/env');

let pgPool = null;
let sqliteDb = null;
let initialized = false;
let initPromise = null;

function safeErrorCode(err) {
  return typeof err?.code === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(err.code)
    ? err.code
    : 'DATABASE_ERROR';
}

/**
 * Converts PostgreSQL-style $1, $2 placeholders to SQLite positional ? placeholders,
 * expanding parameter occurrences in exact order so repeated $N references work.
 */
function adaptSqlForSqlite(sql, params = []) {
  const expandedParams = [];
  const adaptedSql = sql.replace(/\$(\d+)/g, (_, idxStr) => {
    const idx = Number(idxStr) - 1;
    expandedParams.push(params[idx]);
    return '?';
  });
  return { adaptedSql, expandedParams };
}

function getDbMode() {
  return config.databaseUrl ? 'postgres' : 'sqlite';
}

function getPostgresSslOptions(sslRequired, caCertificate) {
  if (!sslRequired) return undefined;
  return caCertificate ? { ca: caCertificate, rejectUnauthorized: true } : true;
}

const SQLITE_SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  auth_provider_id TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_id ON admin_sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS queries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  query_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Read', 'Replied', 'Resolved')),
  is_read INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_queries_status ON queries(status);
CREATE INDEX IF NOT EXISTS idx_queries_category ON queries(category);
CREATE INDEX IF NOT EXISTS idx_queries_is_archived ON queries(is_archived);
CREATE INDEX IF NOT EXISTS idx_queries_created_at ON queries(created_at DESC);

CREATE TABLE IF NOT EXISTS replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reply_id TEXT NOT NULL UNIQUE,
  query_id TEXT NOT NULL REFERENCES queries(query_id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL DEFAULT 'admin' CHECK (sender_type IN ('admin', 'visitor')),
  message TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sent', 'failed', 'not_configured')),
  delivery_provider TEXT,
  delivery_error TEXT,
  provider_message_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  sent_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_replies_query_id ON replies(query_id);
CREATE INDEX IF NOT EXISTS idx_replies_created_at ON replies(created_at ASC);

CREATE TABLE IF NOT EXISTS public_qna (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qna_id TEXT NOT NULL UNIQUE,
  original_query_id TEXT UNIQUE REFERENCES queries(query_id) ON DELETE SET NULL,
  public_question TEXT NOT NULL,
  public_answer TEXT NOT NULL,
  category TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  is_published INTEGER NOT NULL DEFAULT 0,
  approved_by TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_public_qna_published ON public_qna(is_published);
CREATE INDEX IF NOT EXISTS idx_public_qna_category ON public_qna(category);
CREATE INDEX IF NOT EXISTS idx_public_qna_published_at ON public_qna(published_at DESC);
`;

async function initDb() {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (config.isProduction && !config.databaseUrl) {
      const err = new Error('DATABASE_URL is required when NODE_ENV=production.');
      err.status = 503;
      throw err;
    }
    if (getDbMode() === 'postgres') {
      const { Pool } = require('pg');
      const sslRequired = config.isProduction || config.databaseSsl;
      let connectionString = config.databaseUrl;
      if (sslRequired) {
        const connectionUrl = new URL(connectionString);
        for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) {
          connectionUrl.searchParams.delete(key);
        }
        connectionString = connectionUrl.toString();
      }
      pgPool = new Pool({
        connectionString,
        ssl: getPostgresSslOptions(
          sslRequired || /sslmode=require/i.test(config.databaseUrl),
          config.databaseSslCa
        ),
        max: 1,
        connectionTimeoutMillis: 5000,
        idleTimeoutMillis: 10000,
        allowExitOnIdle: true
      });
      pgPool.on('error', (err) => {
        console.error('[Database Pool Error]', { code: safeErrorCode(err) });
      });
      await pgPool.query('SELECT 1');
    } else {
      const { DatabaseSync } = require('node:sqlite');
      const dir = path.dirname(config.sqlitePath);
      fs.mkdirSync(dir, { recursive: true });
      sqliteDb = new DatabaseSync(config.sqlitePath);
      sqliteDb.exec(SQLITE_SCHEMA);
    }
    initialized = true;
  })().catch(async (err) => {
    initialized = false;
    if (getDbMode() === 'postgres' && !err.status) {
      err.status = 503;
    }
    if (pgPool) {
      const failedPool = pgPool;
      pgPool = null;
      try {
        await failedPool.end();
      } catch (closeError) {
        console.error('[Database Pool Close Error]', { code: safeErrorCode(closeError) });
      }
    }
    if (sqliteDb) {
      sqliteDb.close();
      sqliteDb = null;
    }
    initPromise = null;
    throw err;
  });

  return initPromise;
}

async function migrateDb() {
  await initDb();
  if (getDbMode() !== 'postgres') return;

  const migrationSql = fs.readFileSync(
    path.resolve(__dirname, '../../db/migrations/001_init.sql'),
    'utf8'
  );
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [74192, 1]);
    await client.query(migrationSql);
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[Database Migration Rollback Error]', {
        code: safeErrorCode(rollbackError)
      });
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Executes a parameterized SQL statement and returns `{ rows, rowCount }`.
 */
async function query(sql, params = []) {
  await initDb();

  if (getDbMode() === 'postgres') {
    const result = await pgPool.query(sql, params);
    return { rows: result.rows || [], rowCount: result.rowCount || 0 };
  }

  const { adaptedSql, expandedParams } = adaptSqlForSqlite(sql, params);
  const normalizedParams = expandedParams.map((val) => {
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (val instanceof Date) return val.toISOString();
    return val;
  });

  const stmt = sqliteDb.prepare(adaptedSql);
  const trimmed = adaptedSql.trim().toUpperCase();
  const hasReturning = /\bRETURNING\b/i.test(adaptedSql);

  if (trimmed.startsWith('SELECT') || hasReturning) {
    const rows = stmt.all(...normalizedParams);
    return { rows, rowCount: rows.length };
  }

  const info = stmt.run(...normalizedParams);
  return { rows: [], rowCount: Number(info.changes || 0) };
}

async function queryOne(sql, params = []) {
  const { rows } = await query(sql, params);
  return rows[0] || null;
}

async function closeDb() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  initialized = false;
  initPromise = null;
}

module.exports = {
  initDb,
  migrateDb,
  query,
  queryOne,
  closeDb,
  getDbMode,
  getPostgresSslOptions
};
