import { NextResponse } from "next/server";
import { isDemo } from "@/lib/db";
import { getSettings } from "@/lib/content";
import { rateLimit, sameOrigin } from "@/lib/security";
import { configuredGateways, GatewayError } from "@/lib/payments";
import { orderForBuyer, orderForCustomer, startPayment } from "@/lib/orders";
import { currentCustomer } from "@/lib/customers";
import { availableMethods, isGateway } from "@/lib/shop-core";
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });

// Starts an online payment for the buyer's own order (secret token required).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(request)) return fail("Invalid origin.", 403);
  if (isDemo()) return fail("Payments are disabled in this preview.", 503);
  const { id } = await params;
  let body: { t?: unknown; gateway?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 1000) return fail("Invalid request.");
    body = JSON.parse(raw);
  } catch {
    return fail("Invalid request.");
  }
  if (typeof body.t !== "string" || !isGateway(body.gateway))
    return fail("Invalid request.");
  try {
    const customer = await currentCustomer();
    const order =
      (body.t ? await orderForBuyer(id, body.t) : null) ??
      (customer ? await orderForCustomer(id, customer.id) : null);
    if (!order) return fail("Order not found.", 404);
    if (!(await rateLimit("pay:" + order.id, 12, 3600)))
      return fail("Too many attempts. Please try again later.", 429);
    const settings = await getSettings();
    if (!availableMethods(settings.shop, configuredGateways()).includes(body.gateway))
      return fail("This payment method is not available right now.");
    return NextResponse.json(await startPayment(order, body.t, body.gateway));
  } catch (e) {
    return fail(
      e instanceof GatewayError
        ? e.message
        : "The payment could not be started. Please try again.",
      502,
    );
  }
}
