import { cashfreeConfig, cashfreeSignatureOk } from "@/lib/payments";
import { orderIdForAttempt, syncOrder } from "@/lib/orders";

// Cashfree server-to-server notifications (payment and refund). Only a correctly signed
// request is read, and even then only to learn which order to re-check with the API.
export async function POST(request: Request) {
  const config = cashfreeConfig();
  if (!config) return new Response("Not configured", { status: 404 });
  const raw = await request.text();
  if (raw.length > 100_000) return new Response("Too large", { status: 413 });
  if (
    !cashfreeSignatureOk(
      raw,
      request.headers.get("x-webhook-timestamp"),
      request.headers.get("x-webhook-signature"),
      config.secret,
    )
  )
    return new Response("Invalid signature", { status: 401 });
  try {
    const data = (JSON.parse(raw)?.data ?? {}) as Record<
      string,
      Record<string, unknown> | undefined
    >;
    const ref = String(data.order?.order_id ?? data.refund?.order_id ?? "");
    const orderId = ref ? await orderIdForAttempt(ref) : null;
    if (orderId) await syncOrder(orderId);
  } catch {
    // Ask Cashfree to retry later.
    return new Response("Retry", { status: 500 });
  }
  return new Response("OK");
}
