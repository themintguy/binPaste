import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL || process.env.DB_URL;

export const pool = new Pool({
  connectionString,
  ...(connectionString?.includes("sslmode=require") ||
  connectionString?.includes("neon.tech") ||
  process.env.NODE_ENV === "production"
    ? { ssl: { rejectUnauthorized: false } }
    : {}),
});

let initialized = false;

export async function initDb(): Promise<void> {
  if (initialized) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pastes (
      id VARCHAR(16) PRIMARY KEY,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NULL,
      max_views INTEGER NULL,
      view_count INTEGER NOT NULL DEFAULT 0
    );
  `);
  initialized = true;
}
