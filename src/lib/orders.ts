import { randomBytes, randomInt } from "node:crypto";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "./db";
import { digest } from "./security";
import {
  cashfreeCheck,
  cashfreeCreate,
  cashfreeRefund,
  cashfreeRefundStatus,
  GatewayError,
  razorpayCheck,
  razorpayCreate,
  razorpayRefund,
  razorpayRefundStatus,
  type PaymentCheck,
  type RefundState,
} from "./payments";
import type { Gateway, PaymentMethod, Quote } from "./shop-core";
import { notifyOrder, type OrderNotice } from "./mail";

export type OrderStatus =
  | "new"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled";
export type PaymentStatus =
  | "awaiting"
  | "paid"
  | "failed"
  | "cod_pending"
  | "cod_collected"
  | "partially_refunded"
  | "refunded";
export type Order = {
  id: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  productId: string;
  productTitle: string;
  unitLabel: string;
  quantity: number;
  unitPaise: number;
  gstRate: number;
  subtotalPaise: number;
  gstPaise: number;
  shippingPaise: number;
  totalPaise: number;
  refundedPaise: number;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  note: string;
  rxRequired: boolean;
  hasPrescription: boolean;
  paidAt: string | null;
  createdAt: string;
};
/** Admin wording for order and payment states. */
export const statusLabel: Record<string, string> = {
  new: "New",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  awaiting: "Awaiting payment",
  paid: "Paid online",
  failed: "Payment failed",
  cod_pending: "COD – to collect",
  cod_collected: "COD – collected",
  partially_refunded: "Partly refunded",
  refunded: "Refunded",
};
export type Refund = {
  id: string;
  amountPaise: number;
  status: "initiated" | "pending" | "processed" | "failed" | "manual";
  reason: string;
  gatewayRefundId: string | null;
  createdAt: string;
};
export type OrderEvent = { actor: string; message: string; createdAt: string };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = (n: number) =>
  Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
    "",
  );
// NP + yymmdd + 6 random characters: letters and digits only, which every gateway accepts.
function newOrderId() {
  const d = new Date();
  const ymd =
    String(d.getUTCFullYear()).slice(2) +
    String(d.getUTCMonth() + 1).padStart(2, "0") +
    String(d.getUTCDate()).padStart(2, "0");
  return "NP" + ymd + code(6);
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
function toOrder(r: RowDataPacket): Order {
  return {
    id: r.id,
    status: r.status,
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    productId: r.product_id,
    productTitle: r.product_title,
    unitLabel: r.unit_label,
    quantity: Number(r.quantity),
    unitPaise: Number(r.unit_paise),
    gstRate: Number(r.gst_rate),
    subtotalPaise: Number(r.subtotal_paise),
    gstPaise: Number(r.gst_paise),
    shippingPaise: Number(r.shipping_paise),
    totalPaise: Number(r.total_paise),
    refundedPaise: Number(r.refunded_paise),
    customerName: r.customer_name,
    phone: r.phone,
    email: r.email,
    address: r.address,
    city: r.city,
    state: r.state,
    pincode: r.pincode,
    note: r.note,
    rxRequired: !!r.rx_required,
    hasPrescription: !!r.has_file,
    paidAt: iso(r.paid_at),
    createdAt: iso(r.created_at)!,
  };
}
const ORDER_SQL =
  "SELECT o.*, EXISTS(SELECT 1 FROM order_files f WHERE f.order_id=o.id) AS has_file FROM orders o";

async function event(
  conn: PoolConnection | ReturnType<typeof db>,
  orderId: string,
  actor: string,
  message: string,
) {
  await conn.execute(
    "INSERT INTO order_events(order_id,actor,message) VALUES (?,?,?)",
    [orderId, actor.slice(0, 120), message.slice(0, 400)],
  );
}

async function inTransaction<T>(fn: (conn: PoolConnection) => Promise<T>) {
  const conn = await db().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback().catch(() => {});
    throw e;
  } finally {
    conn.release();
  }
}

// ---------- Creating an order ----------
export type NewOrder = {
  product: { id: string; title: string; unitLabel: string; rxRequired: boolean };
  quote: Quote;
  method: PaymentMethod;
  customer: {
    name: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    note: string;
  };
  prescription?: { mime: string; name: string; bytes: Buffer };
};
export async function createOrder(x: NewOrder) {
  const token = randomBytes(24).toString("base64url");
  for (let tries = 0; ; tries++) {
    const id = newOrderId();
    try {
      await inTransaction(async (conn) => {
        await conn.execute(
          `INSERT INTO orders(id,token_hash,payment_method,payment_status,product_id,product_title,unit_label,quantity,unit_paise,gst_rate,
            subtotal_paise,gst_paise,shipping_paise,total_paise,customer_name,phone,email,address,city,state,pincode,note,rx_required)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            id,
            digest(token),
            x.method,
            x.method === "cod" ? "cod_pending" : "awaiting",
            x.product.id,
            x.product.title.slice(0, 180),
            x.product.unitLabel.slice(0, 40),
            x.quote.quantity,
            x.quote.unitPaise,
            x.quote.gstRate,
            x.quote.subtotalPaise,
            x.quote.gstPaise,
            x.quote.shippingPaise,
            x.quote.totalPaise,
            x.customer.name,
            x.customer.phone,
            x.customer.email,
            x.customer.address,
            x.customer.city,
            x.customer.state,
            x.customer.pincode,
            x.customer.note,
            x.product.rxRequired,
          ],
        );
        if (x.prescription)
          await conn.execute(
            "INSERT INTO order_files(order_id,mime,name,bytes) VALUES (?,?,?,?)",
            [id, x.prescription.mime, x.prescription.name, x.prescription.bytes],
          );
        await event(
          conn,
          id,
          "customer",
          x.method === "cod"
            ? "Order placed with cash on delivery."
            : "Order created; waiting for online payment.",
        );
      });
      return { id, token };
    } catch (e) {
      if ((e as { code?: string }).code === "ER_DUP_ENTRY" && tries < 4) continue;
      throw e;
    }
  }
}

// ---------- Reading orders ----------
/** The buyer's view: only with the secret token from their order link. */
export async function orderForBuyer(id: string, token: string) {
  if (!/^NP\d{6}[A-Z0-9]{6}$/.test(id) || !/^[\w-]{20,64}$/.test(token))
    return null;
  const [rows] = await db().execute<RowDataPacket[]>(
    ORDER_SQL + " WHERE o.id=? AND o.token_hash=?",
    [id, digest(token)],
  );
  return rows.length ? toOrder(rows[0]) : null;
}
/** A signed-in customer's own order (placed while logged in), without the link token. */
export async function orderForCustomer(id: string, customerId: string) {
  if (!/^NP\d{6}[A-Z0-9]{6}$/.test(id)) return null;
  const [rows] = await db().execute<RowDataPacket[]>(
    ORDER_SQL + " JOIN customer_orders co ON co.order_id=o.id WHERE o.id=? AND co.customer_id=?",
    [id, customerId],
  );
  return rows.length ? toOrder(rows[0]) : null;
}
export async function ordersForCustomer(customerId: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    ORDER_SQL +
      " JOIN customer_orders co ON co.order_id=o.id WHERE co.customer_id=? ORDER BY o.created_at DESC LIMIT 200",
    [customerId],
  );
  return rows.map(toOrder);
}
export async function orderById(id: string) {
  const [rows] = await db().execute<RowDataPacket[]>(ORDER_SQL + " WHERE o.id=?", [
    id,
  ]);
  return rows.length ? toOrder(rows[0]) : null;
}
export async function listOrders(filter: string) {
  const where: Record<string, string> = {
    open: "o.status IN ('new','confirmed','shipped') AND o.payment_status NOT IN ('awaiting','failed')",
    unpaid: "o.payment_status IN ('awaiting','failed')",
    done: "o.status IN ('delivered','cancelled')",
    all: "1=1",
  };
  const [rows] = await db().query<RowDataPacket[]>(
    ORDER_SQL +
      " WHERE " +
      (where[filter] ?? where.open) +
      " ORDER BY o.created_at DESC LIMIT 500",
  );
  return rows.map(toOrder);
}
/** Dashboard figures. Revenue counts settled orders this calendar month (IST), net of refunds. */
export async function shopStats() {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT
       COALESCE(SUM(CASE WHEN payment_status IN ('paid','cod_collected','partially_refunded','refunded')
         AND DATE_FORMAT(DATE_ADD(paid_at, INTERVAL 330 MINUTE),'%Y-%m') = DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE),'%Y-%m')
         THEN total_paise - refunded_paise END),0) AS revenue,
       COALESCE(SUM(DATE(DATE_ADD(created_at, INTERVAL 330 MINUTE)) = DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE))),0) AS today,
       COALESCE(SUM(status IN ('new','confirmed') AND payment_status IN ('paid','cod_pending','cod_collected','partially_refunded')),0) AS to_fulfil,
       COALESCE(SUM(status='shipped'),0) AS in_transit,
       COALESCE(SUM(payment_status IN ('awaiting','failed') AND status<>'cancelled'),0) AS unpaid
     FROM orders`,
  );
  const [recent] = await db().query<RowDataPacket[]>(
    ORDER_SQL + " ORDER BY o.created_at DESC LIMIT 6",
  );
  const r = rows[0];
  return {
    revenuePaise: Number(r.revenue),
    today: Number(r.today),
    toFulfil: Number(r.to_fulfil),
    inTransit: Number(r.in_transit),
    unpaid: Number(r.unpaid),
    recent: recent.map(toOrder),
  };
}
export async function refundsFor(orderId: string): Promise<Refund[]> {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT * FROM refunds WHERE order_id=? ORDER BY created_at",
    [orderId],
  );
  return rows.map((r) => ({
    id: r.id,
    amountPaise: Number(r.amount_paise),
    status: r.status,
    reason: r.reason,
    gatewayRefundId: r.gateway_refund_id,
    createdAt: iso(r.created_at)!,
  }));
}
export async function eventsFor(orderId: string): Promise<OrderEvent[]> {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT actor,message,created_at FROM order_events WHERE order_id=? ORDER BY id",
    [orderId],
  );
  return rows.map((r) => ({
    actor: r.actor,
    message: r.message,
    createdAt: iso(r.created_at)!,
  }));
}
export async function attemptsFor(orderId: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT ref,gateway,gateway_id,payment_id,amount_paise,status,created_at FROM payment_attempts WHERE order_id=? ORDER BY created_at",
    [orderId],
  );
  return rows.map((r) => ({
    ref: String(r.ref),
    gateway: r.gateway as Gateway,
    gatewayId: r.gateway_id as string | null,
    paymentId: r.payment_id as string | null,
    amountPaise: Number(r.amount_paise),
    status: r.status as "created" | "paid" | "failed",
    createdAt: iso(r.created_at)!,
  }));
}
export async function prescriptionFor(orderId: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT mime,name,bytes FROM order_files WHERE order_id=?",
    [orderId],
  );
  return rows.length
    ? {
        mime: String(rows[0].mime),
        name: String(rows[0].name),
        bytes: rows[0].bytes as Buffer,
      }
    : null;
}

// ---------- Online payment ----------
const appUrl = () =>
  new URL(process.env.APP_URL || "http://localhost:3000").origin;

/** Starts (or retries) an online payment: a fresh attempt at the gateway for the exact total. */
export async function startPayment(order: Order, token: string, gateway: Gateway) {
  if (!["awaiting", "failed"].includes(order.paymentStatus) || order.status === "cancelled")
    throw new GatewayError("This order does not need a payment.");
  const ref = await inTransaction(async (conn) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT COUNT(*) AS n FROM payment_attempts WHERE order_id=? FOR UPDATE",
      [order.id],
    );
    const n = Number(rows[0].n);
    if (n >= 10)
      throw new GatewayError(
        "Too many payment attempts for this order. Please contact us.",
      );
    const ref = order.id + "P" + (n + 1);
    await conn.execute(
      "INSERT INTO payment_attempts(ref,order_id,gateway,amount_paise) VALUES (?,?,?,?)",
      [ref, order.id, gateway, order.totalPaise],
    );
    await conn.execute(
      "UPDATE orders SET payment_method=?, payment_status='awaiting' WHERE id=? AND payment_status IN ('awaiting','failed')",
      [gateway, order.id],
    );
    return ref;
  });
  const base = appUrl();
  const input = {
    ref,
    orderId: order.id,
    amountPaise: order.totalPaise,
    name: order.customerName,
    phone: order.phone,
    email: order.email,
    description: "Order " + order.id + " · " + order.productTitle,
    returnUrl:
      base +
      "/api/orders/" +
      order.id +
      "/return?t=" +
      encodeURIComponent(token),
    notifyUrl: base.startsWith("https://")
      ? base + "/api/payments/cashfree"
      : undefined,
  };
  try {
    if (gateway === "cashfree") {
      const r = await cashfreeCreate(input);
      await db().execute("UPDATE payment_attempts SET gateway_id=? WHERE ref=?", [
        r.gatewayId || ref,
        ref,
      ]);
      return { gateway, sessionId: r.sessionId, mode: r.mode };
    }
    const r = await razorpayCreate(input);
    await db().execute("UPDATE payment_attempts SET gateway_id=? WHERE ref=?", [
      r.gatewayId,
      ref,
    ]);
    return { gateway, url: r.url };
  } catch (e) {
    await db().execute(
      "UPDATE payment_attempts SET status='failed' WHERE ref=? AND status='created'",
      [ref],
    );
    throw e;
  }
}

/**
 * Reads every open payment attempt and refund of an order back from its gateway and records
 * the result. Safe to run any number of times and from several places at once (return page,
 * webhooks, admin): each change is a guarded UPDATE inside a locked transaction.
 */
export async function syncOrder(orderId: string) {
  for (const a of await attemptsFor(orderId)) {
    if (a.status !== "created") continue;
    let check: PaymentCheck;
    try {
      check =
        a.gateway === "cashfree"
          ? await cashfreeCheck(a.ref)
          : a.gatewayId
            ? await razorpayCheck(a.gatewayId)
            : { state: "pending" };
    } catch {
      continue; // gateway unreachable: try again on the next sync
    }
    if (check.state === "pending") continue;
    const notice = await inTransaction(async (conn): Promise<OrderNotice | null> => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        "SELECT o.payment_status,o.total_paise,a.status FROM orders o JOIN payment_attempts a ON a.order_id=o.id WHERE a.ref=? FOR UPDATE",
        [a.ref],
      );
      if (!rows.length || rows[0].status !== "created") return null;
      const total = Number(rows[0].total_paise);
      if (check.state === "failed") {
        await conn.execute(
          "UPDATE payment_attempts SET status='failed' WHERE ref=?",
          [a.ref],
        );
        const [open] = await conn.execute<RowDataPacket[]>(
          "SELECT COUNT(*) AS n FROM payment_attempts WHERE order_id=? AND status='created'",
          [orderId],
        );
        if (Number(open[0].n)) return null;
        const [res] = await conn.execute<ResultSetHeader>(
          "UPDATE orders SET payment_status='failed' WHERE id=? AND payment_status='awaiting'",
          [orderId],
        );
        return res.affectedRows ? { kind: "payment_failed" } : null;
      }
      await conn.execute(
        "UPDATE payment_attempts SET status='paid', payment_id=? WHERE ref=?",
        [check.paymentId, a.ref],
      );
      const label = a.gateway === "cashfree" ? "Cashfree" : "Razorpay";
      if (check.paidPaise !== total || a.amountPaise !== total) {
        const message = `${label} payment ${check.paymentId} of ₹${check.paidPaise / 100} does not match the order total ₹${total / 100}. Not marked as paid — check and refund it.`;
        await event(conn, orderId, "system", message);
        return { kind: "alert", message };
      }
      if (["awaiting", "failed"].includes(rows[0].payment_status)) {
        await conn.execute(
          "UPDATE orders SET payment_status='paid', payment_method=?, paid_at=UTC_TIMESTAMP() WHERE id=?",
          [a.gateway, orderId],
        );
        await event(
          conn,
          orderId,
          "system",
          `Payment of ₹${total / 100} received via ${label} (payment ${check.paymentId}).`,
        );
        return { kind: "paid" };
      }
      const message = `A second payment ${check.paymentId} via ${label} was received for an order already paid. Refund it from the gateway dashboard.`;
      await event(conn, orderId, "system", message);
      return { kind: "alert", message };
    });
    if (notice) notifyOrder(orderId, notice);
  }
  await syncRefunds(orderId);
}

async function syncRefunds(orderId: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    `SELECT r.id,r.gateway_refund_id,r.attempt_ref,a.gateway FROM refunds r
     JOIN payment_attempts a ON a.ref=r.attempt_ref WHERE r.order_id=? AND r.status IN ('initiated','pending')`,
    [orderId],
  );
  for (const r of rows) {
    let state: RefundState;
    try {
      state =
        r.gateway === "cashfree"
          ? await cashfreeRefundStatus(r.attempt_ref, r.id)
          : r.gateway_refund_id
            ? await razorpayRefundStatus(r.gateway_refund_id)
            : "pending";
    } catch {
      continue;
    }
    if (state !== "pending") await settleRefund(orderId, r.id, state);
  }
}
async function settleRefund(orderId: string, refundId: string, state: RefundState) {
  const notice = await inTransaction(async (conn): Promise<OrderNotice | null> => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT r.amount_paise,r.status FROM orders o JOIN refunds r ON r.order_id=o.id WHERE r.id=? FOR UPDATE",
      [refundId],
    );
    if (!rows.length || !["initiated", "pending"].includes(rows[0].status)) return null;
    const amount = Number(rows[0].amount_paise);
    await conn.execute("UPDATE refunds SET status=? WHERE id=?", [state, refundId]);
    if (state === "failed") {
      // The amount was reserved when the refund started; release it.
      await conn.execute(
        "UPDATE orders SET refunded_paise=refunded_paise-? WHERE id=?",
        [amount, orderId],
      );
      await recomputeRefundStatus(conn, orderId);
    }
    await event(
      conn,
      orderId,
      "system",
      state === "processed"
        ? `Refund ${refundId} of ₹${amount / 100} completed.`
        : `Refund ${refundId} of ₹${amount / 100} failed at the gateway.`,
    );
    return state === "processed"
      ? { kind: "refund", amountPaise: amount, stage: "completed" }
      : { kind: "alert", message: `Refund ${refundId} of ₹${amount / 100} failed at the gateway. Try again or refund from the gateway dashboard.` };
  });
  if (notice) notifyOrder(orderId, notice);
}
async function recomputeRefundStatus(conn: PoolConnection, orderId: string) {
  await conn.execute(
    `UPDATE orders SET payment_status = CASE
       WHEN refunded_paise >= total_paise THEN 'refunded'
       WHEN refunded_paise > 0 THEN 'partially_refunded'
       WHEN payment_method='cod' THEN 'cod_collected'
       ELSE 'paid' END
     WHERE id=? AND payment_status IN ('paid','cod_collected','partially_refunded','refunded')`,
    [orderId],
  );
}

/** Gateway order reference (webhook payload) → our order id. */
export async function orderIdForAttempt(refOrGatewayId: string) {
  const [rows] = await db().execute<RowDataPacket[]>(
    "SELECT order_id FROM payment_attempts WHERE ref=? OR gateway_id=? OR payment_id=? LIMIT 1",
    [refOrGatewayId, refOrGatewayId, refOrGatewayId],
  );
  return rows.length ? String(rows[0].order_id) : null;
}
// ---------- Admin actions ----------
const transitions: Record<string, { from: OrderStatus[]; to: OrderStatus; label: string }> = {
  confirm: { from: ["new"], to: "confirmed", label: "Order confirmed" },
  ship: { from: ["new", "confirmed"], to: "shipped", label: "Marked as shipped" },
  deliver: { from: ["shipped"], to: "delivered", label: "Marked as delivered" },
  cancel: { from: ["new", "confirmed"], to: "cancelled", label: "Order cancelled" },
};
export async function changeStatus(
  orderId: string,
  action: string,
  admin: string,
  note: string,
) {
  const status = await inTransaction(async (conn): Promise<OrderStatus | null> => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT status,payment_method,payment_status,refunded_paise,total_paise FROM orders WHERE id=? FOR UPDATE",
      [orderId],
    );
    if (!rows.length) throw new GatewayError("Order not found.");
    const o = rows[0];
    if (action === "cod_collected") {
      if (o.payment_method !== "cod" || o.payment_status !== "cod_pending")
        throw new GatewayError("Only an unpaid cash-on-delivery order can be marked as collected.");
      await conn.execute(
        "UPDATE orders SET payment_status='cod_collected', paid_at=UTC_TIMESTAMP() WHERE id=?",
        [orderId],
      );
      await event(conn, orderId, admin, "Cash collected on delivery." + (note ? " " + note : ""));
      return null;
    }
    if (action === "note") {
      if (!note) throw new GatewayError("Write a note first.");
      await event(conn, orderId, admin, "Note: " + note);
      return null;
    }
    const t = transitions[action];
    if (!t) throw new GatewayError("Unknown action.");
    if (!t.from.includes(o.status))
      throw new GatewayError(`An order that is ${o.status} cannot be changed this way.`);
    const settled = ["paid", "cod_pending", "cod_collected", "partially_refunded"].includes(
      o.payment_status,
    );
    if (action !== "cancel" && !settled)
      throw new GatewayError("This order is not paid yet. Wait for the payment before fulfilling it.");
    if (
      action === "cancel" &&
      ["paid", "partially_refunded", "cod_collected"].includes(o.payment_status) &&
      Number(o.refunded_paise) < Number(o.total_paise)
    )
      throw new GatewayError("Refund the full amount first, then cancel the order.");
    await conn.execute("UPDATE orders SET status=? WHERE id=?", [t.to, orderId]);
    await event(conn, orderId, admin, t.label + "." + (note ? " " + note : ""));
    return t.to;
  });
  if (status && status !== "new")
    notifyOrder(orderId, { kind: "status", status, note });
}

/**
 * Refunds part or all of a paid order. The amount is reserved inside a locked transaction
 * before the gateway is called, so two clicks can never refund more than was paid.
 */
export async function refundOrder(
  orderId: string,
  amountPaise: number,
  reason: string,
  admin: { id: string; email: string },
) {
  const refundId = "RF" + Date.now().toString(36).toUpperCase() + code(6);
  const reserved = await inTransaction(async (conn) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT payment_method,payment_status,total_paise,refunded_paise FROM orders WHERE id=? FOR UPDATE",
      [orderId],
    );
    if (!rows.length) throw new GatewayError("Order not found.");
    const o = rows[0];
    const left = Number(o.total_paise) - Number(o.refunded_paise);
    if (!["paid", "partially_refunded", "cod_collected"].includes(o.payment_status))
      throw new GatewayError("Only a paid order can be refunded.");
    if (!Number.isInteger(amountPaise) || amountPaise < 100 || amountPaise > left)
      throw new GatewayError(`Refund between ₹1 and ₹${left / 100}.`);
    let attempt: string | null = null;
    if (o.payment_method !== "cod") {
      const [paid] = await conn.execute<RowDataPacket[]>(
        "SELECT ref FROM payment_attempts WHERE order_id=? AND status='paid' ORDER BY created_at LIMIT 1",
        [orderId],
      );
      if (!paid.length) throw new GatewayError("No captured payment found for this order.");
      attempt = String(paid[0].ref);
    }
    await conn.execute(
      "INSERT INTO refunds(id,order_id,attempt_ref,amount_paise,status,reason,admin_id) VALUES (?,?,?,?,?,?,?)",
      [refundId, orderId, attempt, amountPaise, attempt ? "initiated" : "manual", reason, admin.id],
    );
    await conn.execute("UPDATE orders SET refunded_paise=refunded_paise+? WHERE id=?", [
      amountPaise,
      orderId,
    ]);
    await recomputeRefundStatus(conn, orderId);
    await event(
      conn,
      orderId,
      admin.email,
      attempt
        ? `Refund ${refundId} of ₹${amountPaise / 100} started. Reason: ${reason}`
        : `Cash refund ${refundId} of ₹${amountPaise / 100} recorded (paid back outside the website). Reason: ${reason}`,
    );
    return { attempt, method: o.payment_method as PaymentMethod };
  });
  if (!reserved.attempt) {
    notifyOrder(orderId, { kind: "refund", amountPaise, stage: "manual" });
    return { manual: true };
  }
  const [att] = await db().execute<RowDataPacket[]>(
    "SELECT gateway,payment_id FROM payment_attempts WHERE ref=?",
    [reserved.attempt],
  );
  try {
    const r =
      att[0].gateway === "cashfree"
        ? await cashfreeRefund(reserved.attempt, refundId, amountPaise, reason)
        : await razorpayRefund(String(att[0].payment_id), refundId, amountPaise, orderId);
    await db().execute(
      "UPDATE refunds SET gateway_refund_id=?, status='pending' WHERE id=? AND status='initiated'",
      [r.gatewayRefundId, refundId],
    );
    if (r.state !== "pending") await settleRefund(orderId, refundId, r.state);
    else notifyOrder(orderId, { kind: "refund", amountPaise, stage: "started" });
    return { manual: false };
  } catch (e) {
    // No answer: the refund may still have gone through, so keep the amount reserved and
    // let the next sync (or the gateway dashboard) settle it. A refusal releases it.
    if (e instanceof GatewayError && e.uncertain)
      await event(
        db(),
        orderId,
        "system",
        `Refund ${refundId}: the gateway did not answer. Use "Refresh payment" or check the gateway dashboard before retrying.`,
      );
    else await settleRefund(orderId, refundId, "failed");
    throw e;
  }
}
