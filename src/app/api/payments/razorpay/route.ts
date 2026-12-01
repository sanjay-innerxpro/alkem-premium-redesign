import { razorpayConfig, razorpaySignatureOk } from "@/lib/payments";
import { orderIdForAttempt, syncOrder } from "@/lib/orders";

// Razorpay webhooks (payment_link.*, refund.*), signed with the webhook secret. The payload
// only tells us which order to re-check; the status itself is fetched from the API.
export async function POST(request: Request) {
  const config = razorpayConfig();
  if (!config?.webhookSecret) return new Response("Not configured", { status: 404 });
  const raw = await request.text();
  if (raw.length > 100_000) return new Response("Too large", { status: 413 });
  if (
    !razorpaySignatureOk(
      raw,
      request.headers.get("x-razorpay-signature"),
      config.webhookSecret,
    )
  )
    return new Response("Invalid signature", { status: 401 });
  try {
    const payload = (JSON.parse(raw)?.payload ?? {}) as Record<
      string,
      { entity?: Record<string, unknown> } | undefined
    >;
    const key = String(
      payload.payment_link?.entity?.id ??
        payload.refund?.entity?.payment_id ??
        payload.payment?.entity?.id ??
        "",
    );
    const orderId = key ? await orderIdForAttempt(key) : null;
    if (orderId) await syncOrder(orderId);
  } catch {
    return new Response("Retry", { status: 500 });
  }
  return new Response("OK");
}
