import type { RowDataPacket } from "mysql2/promise";
import { db } from "./db";
// Table changes applied automatically at server start (instrumentation.ts), so a deploy
// never waits for a manual `npm run db:migrate`. Every statement is idempotent; versions are
// recorded in schema_migrations together with the files in database/ (same names).
const migrations: [string, string[]][] = [
  [
    "003-customers.sql",
    [
      `CREATE TABLE IF NOT EXISTS customers (
        id VARCHAR(64) PRIMARY KEY, name VARCHAR(100) NOT NULL, email VARCHAR(254) NOT NULL UNIQUE,
        phone CHAR(10) NOT NULL, password_hash VARCHAR(300) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS customer_sessions (
        token_hash CHAR(64) PRIMARY KEY, customer_id VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL,
        KEY customer_session_expiry(expires_at),
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE)`,
      `CREATE TABLE IF NOT EXISTS customer_orders (
        order_id VARCHAR(20) PRIMARY KEY, customer_id VARCHAR(64) NOT NULL, KEY customer_order(customer_id),
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE)`,
      `CREATE TABLE IF NOT EXISTS password_resets (
        token_hash CHAR(64) PRIMARY KEY, customer_id VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL,
        used BOOLEAN NOT NULL DEFAULT FALSE, KEY reset_customer(customer_id),
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE)`,
    ],
  ],
];

export async function runSchemaMigrations() {
  const pool = db();
  for (const [version, statements] of migrations) {
    const [done] = await pool.query<RowDataPacket[]>(
      "SELECT version FROM schema_migrations WHERE version=?",
      [version],
    );
    if (done.length) continue;
    try {
      for (const sql of statements) await pool.query(sql);
      await pool.query("INSERT IGNORE INTO schema_migrations(version) VALUES (?)", [version]);
      console.log("Applied " + version);
    } catch (e) {
      console.error("Schema migration " + version + " failed", e);
      return; // later migrations may depend on this one
    }
  }
}
