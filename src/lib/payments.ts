import { createHmac, timingSafeEqual } from "node:crypto";
import type { Gateway } from "./shop-core";
// Cashfree and Razorpay over their REST APIs. Keys come only from server environment
// variables (never the database or the browser). Nothing a browser or redirect says about a
// payment is trusted: status is always read back from the gateway with the secret key.

const TIMEOUT = 15_000;

export function cashfreeConfig() {
  const appId = process.env.CASHFREE_APP_ID?.trim();
  const secret = process.env.CASHFREE_SECRET_KEY?.trim();
  if (!appId || !secret) return null;
  const production = process.env.CASHFREE_ENV === "production";
  return {
    appId,
    secret,
    production,
    base: production
      ? "https://api.cashfree.com/pg"
      : "https://sandbox.cashfree.com/pg",
  };
}
export function razorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !secret) return null;
  return {
    keyId,
    secret,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "",
    live: keyId.startsWith("rzp_live_"),
  };
}
export const configuredGateways = (): Record<Gateway, boolean> => ({
  cashfree: !!cashfreeConfig(),
  razorpay: !!razorpayConfig(),
});
/** For the admin: which gateways have keys and whether they are live or test keys. */
export const gatewayModes = () => ({
  cashfree: cashfreeConfig()
    ? cashfreeConfig()!.production
      ? "live"
      : "test"
    : "not configured",
  razorpay: razorpayConfig()
    ? razorpayConfig()!.live
      ? "live"
      : "test"
    : "not configured",
});

export class GatewayError extends Error {
  /** True when the gateway never answered, so the request may or may not have happened. */
  constructor(
    message: string,
    readonly uncertain = false,
  ) {
    super(message);
  }
}

async function call(
  url: string,
  init: RequestInit & { headers: Record<string, string> },
) {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
  } catch {
    throw new GatewayError("The payment gateway did not respond.", true);
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      (body.message as string) ||
      ((body.error as Record<string, string>)?.description ?? "") ||
      "Payment gateway error " + res.status;
    throw new GatewayError(String(message).slice(0, 200));
  }
  return body;
}

// ---------- Cashfree (Orders API + hosted checkout through the JS SDK) ----------
const cfHeaders = (c: NonNullable<ReturnType<typeof cashfreeConfig>>) => ({
  "x-client-id": c.appId,
  "x-client-secret": c.secret,
  "x-api-version": "2025-01-01",
});
function cf() {
  const c = cashfreeConfig();
  if (!c) throw new GatewayError("Cashfree is not configured.");
  return c;
}

export type CreateInput = {
  ref: string;
  orderId: string;
  amountPaise: number;
  name: string;
  phone: string;
  email: string;
  description: string;
  returnUrl: string;
  notifyUrl?: string;
};

export async function cashfreeCreate(x: CreateInput) {
  const c = cf();
  const body = await call(c.base + "/orders", {
    method: "POST",
    headers: cfHeaders(c),
    body: JSON.stringify({
      order_id: x.ref,
      order_amount: x.amountPaise / 100,
      order_currency: "INR",
      customer_details: {
        customer_id: "C" + x.orderId,
        customer_name: x.name,
        customer_email: x.email,
        customer_phone: x.phone,
      },
      order_meta: {
        return_url: x.returnUrl,
        ...(x.notifyUrl ? { notify_url: x.notifyUrl } : {}),
      },
      order_expiry_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      order_note: x.description.slice(0, 200),
    }),
  });
  const session = body.payment_session_id;
  if (typeof session !== "string" || !session)
    throw new GatewayError("Cashfree did not return a payment session.");
  return {
    gatewayId: String(body.cf_order_id ?? ""),
    sessionId: session,
    mode: c.production ? ("production" as const) : ("sandbox" as const),
  };
}

export type PaymentCheck =
  | { state: "paid"; paidPaise: number; paymentId: string }
  | { state: "failed" }
  | { state: "pending" };

export async function cashfreeCheck(ref: string): Promise<PaymentCheck> {
  const c = cf();
  const order = await call(c.base + "/orders/" + encodeURIComponent(ref), {
    method: "GET",
    headers: cfHeaders(c),
  });
  const status = order.order_status;
  if (status === "PAID") {
    const payments = (await call(
      c.base + "/orders/" + encodeURIComponent(ref) + "/payments",
      { method: "GET", headers: cfHeaders(c) },
    )) as unknown as Record<string, unknown>[];
    const ok = (Array.isArray(payments) ? payments : []).find(
      (p) => p.payment_status === "SUCCESS",
    );
    if (!ok) return { state: "pending" };
    return {
      state: "paid",
      paidPaise: Math.round(Number(ok.payment_amount) * 100),
      paymentId: String(ok.cf_payment_id ?? ""),
    };
  }
  if (status === "EXPIRED" || status === "TERMINATED") return { state: "failed" };
  return { state: "pending" };
}

export type RefundState = "pending" | "processed" | "failed";
const cfRefundState = (s: unknown): RefundState =>
  s === "SUCCESS"
    ? "processed"
    : s === "CANCELLED" || s === "REJECTED"
      ? "failed"
      : "pending";

export async function cashfreeRefund(
  ref: string,
  refundId: string,
  amountPaise: number,
  note: string,
) {
  const c = cf();
  const body = await call(
    c.base + "/orders/" + encodeURIComponent(ref) + "/refunds",
    {
      method: "POST",
      headers: cfHeaders(c),
      body: JSON.stringify({
        refund_amount: amountPaise / 100,
        refund_id: refundId,
        refund_note: note.padEnd(3, ".").slice(0, 100),
      }),
    },
  );
  return {
    gatewayRefundId: String(body.cf_refund_id ?? refundId),
    state: cfRefundState(body.refund_status),
  };
}
export async function cashfreeRefundStatus(ref: string, refundId: string) {
  const c = cf();
  const body = await call(
    c.base +
      "/orders/" +
      encodeURIComponent(ref) +
      "/refunds/" +
      encodeURIComponent(refundId),
    { method: "GET", headers: cfHeaders(c) },
  );
  return cfRefundState(body.refund_status);
}

// ---------- Razorpay (Payment Links: hosted page, no script on this site) ----------
function rz() {
  const c = razorpayConfig();
  if (!c) throw new GatewayError("Razorpay is not configured.");
  return c;
}
const rzHeaders = (c: NonNullable<ReturnType<typeof razorpayConfig>>) => ({
  Authorization:
    "Basic " + Buffer.from(c.keyId + ":" + c.secret).toString("base64"),
});
const RZ = "https://api.razorpay.com/v1";

export async function razorpayCreate(x: CreateInput) {
  const c = rz();
  const body = await call(RZ + "/payment_links", {
    method: "POST",
    headers: rzHeaders(c),
    body: JSON.stringify({
      amount: x.amountPaise,
      currency: "INR",
      accept_partial: false,
      reference_id: x.ref,
      description: x.description.slice(0, 2000),
      customer: { name: x.name, contact: "+91" + x.phone, email: x.email },
      notify: { sms: false, email: false },
      reminder_enable: false,
      notes: { order_id: x.orderId },
      callback_url: x.returnUrl,
      callback_method: "get",
      expire_by: Math.floor(Date.now() / 1000) + 60 * 60,
    }),
  });
  const url = String(body.short_url ?? "");
  if (!body.id || !isRazorpayUrl(url))
    throw new GatewayError("Razorpay did not return a payment link.");
  return { gatewayId: String(body.id), url };
}
export function isRazorpayUrl(url: string) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      (u.hostname === "rzp.io" ||
        u.hostname.endsWith(".rzp.io") ||
        u.hostname === "razorpay.com" ||
        u.hostname.endsWith(".razorpay.com"))
    );
  } catch {
    return false;
  }
}
export async function razorpayCheck(linkId: string): Promise<PaymentCheck> {
  const c = rz();
  const body = await call(RZ + "/payment_links/" + encodeURIComponent(linkId), {
    method: "GET",
    headers: rzHeaders(c),
  });
  if (body.status === "paid") {
    const payments = (body.payments as Record<string, unknown>[] | null) ?? [];
    const ok = payments.find((p) => p.status === "captured");
    if (!ok) return { state: "pending" };
    return {
      state: "paid",
      paidPaise: Number(body.amount_paid),
      paymentId: String(ok.payment_id),
    };
  }
  if (body.status === "expired" || body.status === "cancelled")
    return { state: "failed" };
  return { state: "pending" };
}
const rzRefundState = (s: unknown): RefundState =>
  s === "processed" ? "processed" : s === "failed" ? "failed" : "pending";
export async function razorpayRefund(
  paymentId: string,
  refundId: string,
  amountPaise: number,
  orderId: string,
) {
  const c = rz();
  const body = await call(
    RZ + "/payments/" + encodeURIComponent(paymentId) + "/refund",
    {
      method: "POST",
      headers: { ...rzHeaders(c), "X-Refund-Idempotency": refundId },
      body: JSON.stringify({
        amount: amountPaise,
        receipt: refundId,
        notes: { order_id: orderId },
      }),
    },
  );
  return {
    gatewayRefundId: String(body.id ?? ""),
    state: rzRefundState(body.status),
  };
}
export async function razorpayRefundStatus(gatewayRefundId: string) {
  const c = rz();
  const body = await call(RZ + "/refunds/" + encodeURIComponent(gatewayRefundId), {
    method: "GET",
    headers: rzHeaders(c),
  });
  return rzRefundState(body.status);
}

// ---------- Webhook signatures (constant-time comparison) ----------
function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
/** Cashfree: Base64 HMAC-SHA256 of timestamp + raw body, keyed with the secret key. */
export function cashfreeSignatureOk(
  rawBody: string,
  timestamp: string | null,
  signature: string | null,
  secret: string,
) {
  if (!timestamp || !signature || !secret) return false;
  const expected = createHmac("sha256", secret)
    .update(timestamp + rawBody)
    .digest("base64");
  return same(expected, signature);
}
/** Razorpay: hex HMAC-SHA256 of the raw body, keyed with the webhook secret. */
export function razorpaySignatureOk(
  rawBody: string,
  signature: string | null,
  secret: string,
) {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return same(expected, signature);
}
