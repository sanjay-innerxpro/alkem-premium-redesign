import { isDemo } from "@/lib/db";
import { orderForBuyer, syncOrder } from "@/lib/orders";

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
  const order = await orderForBuyer(id, token).catch(() => null);
  if (!order) return Response.redirect(base + "/", 303);
  await syncOrder(order.id).catch(() => {});
  return Response.redirect(
    base + "/orders/" + order.id + "?t=" + encodeURIComponent(token),
    303,
  );
}
