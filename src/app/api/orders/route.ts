import { NextResponse } from "next/server";
import { isDemo } from "@/lib/db";
import { getContent, getSettings } from "@/lib/content";
import { orderSchema } from "@/lib/validation";
import { clientKey, rateLimit, sameOrigin } from "@/lib/security";
import { configuredGateways } from "@/lib/payments";
import { createOrder } from "@/lib/orders";
import { notifyOrder } from "@/lib/mail";
import { currentCustomer, linkOrderToCustomer } from "@/lib/customers";
import {
  availableMethods,
  isBuyable,
  MAX_ORDER_PAISE,
  MAX_PRESCRIPTION_BYTES,
  quote,
  resolveGst,
  rupeesToPaise,
  sniffPrescription,
} from "@/lib/shop-core";
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });

// Places an order. The browser sends only the product, quantity, delivery details and the
// chosen method; every amount is computed here from the database.
export async function POST(request: Request) {
  // Checkout is a browser form on this site: any other origin (or none) is refused.
  if (!sameOrigin(request)) return fail("Invalid origin.", 403);
  if (isDemo())
    return fail("Ordering is disabled in this read-only preview.", 503);
  if (Number(request.headers.get("content-length") || 0) > MAX_PRESCRIPTION_BYTES + 64_000)
    return fail("The upload is too large. Use a file under 5 MB.", 413);
  try {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return fail("Invalid form.");
    }
    const fields = Object.fromEntries(
      [...form.entries()].filter(([, v]) => typeof v === "string"),
    );
    const parsed = orderSchema.safeParse(fields);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const x = parsed.data;
    if (x.website) return NextResponse.json({ next: "/" }); // honeypot
    if (
      !(await rateLimit("order-ip:" + clientKey(request), 15, 3600)) ||
      !(await rateLimit("order-phone:" + x.phone, 5, 3600))
    )
      return fail("Too many orders. Please try again in an hour.", 429);

    const [products, settings] = await Promise.all([
      getContent("products"),
      getSettings(),
    ]);
    const found = products.find((p) => p.id === x.product);
    // The GST master decides the rate charged, never the stored copy.
    const product = found && resolveGst(found, settings.gstRates);
    if (!product || !isBuyable(product))
      return fail("This product is not available to buy online.");
    if (x.quantity < product.minQty)
      return fail(`The minimum order is ${product.minQty} ${product.unitLabel}.`.trim());
    const methods = availableMethods(settings.shop, configuredGateways());
    if (!methods.includes(x.method))
      return fail("This payment method is not available.");

    const q = quote(product.sellPrice, product.gstRate, x.quantity, settings.shop);
    if (q.totalPaise > MAX_ORDER_PAISE)
      return fail("This order is too large to place online. Please contact us.");
    if (
      x.method === "cod" &&
      settings.shop.codLimit > 0 &&
      q.totalPaise > rupeesToPaise(settings.shop.codLimit)
    )
      return fail(
        `Cash on delivery is available up to ₹${settings.shop.codLimit}. Choose online payment or a smaller quantity.`,
      );

    // A prescription is optional; when one is attached to a prescription medicine it is
    // checked (size and real file type) and kept for the pharmacist.
    let prescription;
    const file = form.get("prescription");
    if (product.rxRequired && file instanceof File && file.size) {
      if (file.size > MAX_PRESCRIPTION_BYTES)
        return fail("The prescription must be under 5 MB.", 413);
      const bytes = Buffer.from(await file.arrayBuffer());
      const kind = sniffPrescription(bytes);
      if (!kind)
        return fail("Upload the prescription as a JPG, PNG or PDF file.");
      prescription = {
        mime: kind.mime,
        name: "prescription." + kind.ext,
        bytes,
      };
    }

    const { id, token } = await createOrder({
      product: {
        id: product.id,
        title: product.title,
        unitLabel: product.unitLabel,
        rxRequired: product.rxRequired,
      },
      quote: q,
      method: x.method,
      customer: {
        name: x.name,
        phone: x.phone,
        email: x.email.toLowerCase(),
        address: x.address,
        city: x.city,
        state: x.state,
        pincode: x.pincode,
        note: x.note,
      },
      prescription,
    });
    const customer = await currentCustomer();
    if (customer) await linkOrderToCustomer(id, customer.id).catch(() => {});
    notifyOrder(id, { kind: "placed", token });
    const next =
      "/orders/" +
      id +
      "?t=" +
      encodeURIComponent(token) +
      (x.method === "cod" ? "" : "&pay=1");
    return NextResponse.json({ next }, { status: 201 });
  } catch {
    return fail("Your order could not be placed. Please try again later.", 503);
  }
}
