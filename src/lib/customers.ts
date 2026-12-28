import { cookies } from "next/headers";
import { randomBytes, randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { db, isDemo } from "./db";
import { digest } from "./security";
import { hashPassword, verifyPassword } from "./password";
// Customer accounts: sign-up, login, sessions, password reset and order ownership. Sessions
// are random tokens in an HttpOnly cookie; only their SHA-256 hash is stored.

export const CUSTOMER_COOKIE = "np_account";
const SESSION_DAYS = 30;
export type Customer = { id: string; name: string; email: string; phone: string };

export const customerCookieOptions = () => ({
  httpOnly: true,
  secure:
    process.env.COOKIE_SECURE === "true" ||
    (process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false"),
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
});

export async function currentCustomer(): Promise<Customer | null> {
  if (isDemo() || !process.env.DATABASE_URL) return null;
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  try {
    const [rows] = await db().execute<RowDataPacket[]>(
      "SELECT c.id,c.name,c.email,c.phone FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()",
      [digest(token)],
    );
    return rows.length
      ? { id: String(rows[0].id), name: rows[0].name, email: rows[0].email, phone: rows[0].phone }
      : null;
  } catch {
    return null; // tables not created yet: behave as signed out
  }
}

export async function createCustomerSession(customerId: string) {
  const token = randomBytes(32).toString("hex");
  await db().execute("DELETE FROM customer_sessions WHERE expires_at<=UTC_TIMESTAMP()");
  await db().execute(
    "INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? DAY))",
    [digest(token), customerId, SESSION_DAYS],
  );
  return token;
}
export async function endCustomerSession(token: string | undefined) {
  if (token && /^[a-f0-9]{64}$/.test(token))
    await db().execute("DELETE FROM customer_sessions WHERE token_hash=?", [digest(token)]);
}

export class AccountError extends Error {}

export async function registerCustomer(x: {
  name: string;
  email: string;
  phone: string;
  password: string;
}) {
  const id = randomUUID();
  try {
    await db().execute(
      "INSERT INTO customers(id,name,email,phone,password_hash) VALUES (?,?,?,?,?)",
      [id, x.name, x.email.toLowerCase(), x.phone, await hashPassword(x.password)],
    );
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY")
      throw new AccountError("An account with this email already exists. Please log in.");
    throw e;
  }
  return id;
}

// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH =
  "00000000000000000000000000000000:" + "0".repeat(128);
export async function verifyCustomer(email: string, password: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT id,password_hash FROM customers WHERE email=?",
    [email.toLowerCase()],
  );
  const ok = await verifyPassword(password, rows.length ? rows[0].password_hash : DUMMY_HASH);
  return ok && rows.length ? String(rows[0].id) : null;
}

// ---------- Password reset ----------
export async function createPasswordReset(email: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT id,name,email FROM customers WHERE email=?",
    [email.toLowerCase()],
  );
  if (!rows.length) return null;
  const token = randomBytes(32).toString("hex");
  await db().execute("DELETE FROM password_resets WHERE customer_id=? OR expires_at<=UTC_TIMESTAMP()", [
    rows[0].id,
  ]);
  await db().execute(
    "INSERT INTO password_resets(token_hash,customer_id,expires_at) VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 HOUR))",
    [digest(token), rows[0].id],
  );
  return { token, name: String(rows[0].name), email: String(rows[0].email) };
}
export async function resetPassword(token: string, password: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new AccountError("This reset link is invalid.");
  const conn = await db().getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT customer_id FROM password_resets WHERE token_hash=? AND used=FALSE AND expires_at>UTC_TIMESTAMP() FOR UPDATE",
      [digest(token)],
    );
    if (!rows.length) throw new AccountError("This reset link has expired. Please request a new one.");
    const id = String(rows[0].customer_id);
    await conn.execute("UPDATE customers SET password_hash=? WHERE id=?", [
      await hashPassword(password),
      id,
    ]);
    await conn.execute("UPDATE password_resets SET used=TRUE WHERE token_hash=?", [digest(token)]);
    await conn.execute("DELETE FROM customer_sessions WHERE customer_id=?", [id]);
    await conn.commit();
    return id;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// ---------- Orders ----------
export async function linkOrderToCustomer(orderId: string, customerId: string) {
  await db().execute("INSERT IGNORE INTO customer_orders(order_id,customer_id) VALUES (?,?)", [
    orderId,
    customerId,
  ]);
}
export async function customerOwnsOrder(customerId: string, orderId: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT 1 FROM customer_orders WHERE order_id=? AND customer_id=?",
    [orderId, customerId],
  );
  return rows.length > 0;
}
export async function customerOrderIds(customerId: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT order_id FROM customer_orders WHERE customer_id=?",
    [customerId],
  );
  return rows.map((r) => String(r.order_id));
}
