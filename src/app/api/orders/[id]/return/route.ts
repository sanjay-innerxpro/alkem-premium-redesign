import { isDemo } from "@/lib/db";
import { orderForBuyer, orderForCustomer, syncOrder } from "@/lib/orders";
import { currentCustomer } from "@/lib/customers";

// The gateways send the buyer back here after paying. Whatever they append to the URL is
// ignored: the result is read from the gateway itself, then the buyer sees their order.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const token = new URL(request.url).searchParams.get("t") || "";
  const base = new URL(process.env.APP_URL || request.url).origin;
  if (isDemo()) return Response.redirect(base + "/", 303);
  const customer = await currentCustomer();
  const order =
    (token ? await orderForBuyer(id, token).catch(() => null) : null) ??
    (customer ? await orderForCustomer(id, customer.id).catch(() => null) : null);
  if (!order) return Response.redirect(base + "/", 303);
  await syncOrder(order.id).catch(() => {});
  return Response.redirect(
    base + "/orders/" + order.id + (token ? "?t=" + encodeURIComponent(token) : ""),
    303,
  );
}
