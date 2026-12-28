import { notFound } from "next/navigation";
import { getDict, getLang, siteSettings } from "@/lib/i18n-server";
import { isDemo } from "@/lib/db";
import { shopDictionaries } from "@/lib/shop-i18n";
import { configuredGateways } from "@/lib/payments";
import { attemptsFor, orderForBuyer, orderForCustomer, syncOrder } from "@/lib/orders";
import { currentCustomer } from "@/lib/customers";
import { availableMethods, formatINR, isGateway, type Gateway } from "@/lib/shop-core";
import { Banner } from "@/components/banner";
import { PayButton } from "@/components/pay-button";
import { Icon } from "@/components/icons";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
const steps = ["new", "confirmed", "shipped", "delivered"] as const;

// The buyer's order page. It opens only with the secret token from the order link.
export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string; pay?: string }>;
}) {
  if (isDemo()) notFound();
  const [{ id }, { t: token = "", pay }] = await Promise.all([params, searchParams]);
  // Opens with the secret link from the order email, or for the signed-in customer who placed it.
  const customer = await currentCustomer();
  const load = async () =>
    (token ? await orderForBuyer(id, token) : null) ??
    (customer ? await orderForCustomer(id, customer.id) : null);
  let order = await load();
  if (!order) notFound();
  if (order.paymentStatus === "awaiting" && (await attemptsFor(order.id)).length) {
    await syncOrder(order.id).catch(() => {});
    order = (await load())!;
  }
  const [t, lang, settings] = await Promise.all([getDict(), getLang(), siteSettings()]);
  const s = shopDictionaries[lang];
  const gateways = availableMethods(settings.shop, configuredGateways()).filter(isGateway);
  const needsPayment =
    ["awaiting", "failed"].includes(order.paymentStatus) &&
    order.status !== "cancelled" &&
    order.paymentMethod !== "cod";
  const message =
    order.paymentStatus === "cod_pending"
      ? s.placed_cod
      : order.paymentStatus === "paid"
        ? s.placed_paid
        : order.paymentStatus === "awaiting"
          ? s.awaiting_text
          : order.paymentStatus === "failed"
            ? s.failed_text
            : "";
  const unit = order.unitLabel ? " " + order.unitLabel : "";
  const stepIndex = steps.indexOf(order.status as (typeof steps)[number]);
  return (
    <main id="main">
      <Banner
        label={s.order + " " + order.id}
        home={t.home}
        title={s.order_title}
        text={message}
      />
      <section className="np-section">
        <div className="np-wrap np-checkout">
          <div className="np-checkout__main">
            <section className="np-card np-checkout__card">
              <div className="np-order__head">
                <h2 className="np-h3">
                  {s.order} <bdi>{order.id}</bdi>
                </h2>
                <span className={"np-status np-status--" + order.paymentStatus}>
                  {s[("ps_" + order.paymentStatus) as keyof typeof s]}
                </span>
              </div>
              {order.status === "cancelled" ? (
                <p className="np-status np-status--failed">{s.st_cancelled}</p>
              ) : (
                <ol className="np-steps">
                  {steps.map((x, i) => (
                    <li key={x} className={i <= stepIndex ? "is-done" : ""}>
                      <span>{i <= stepIndex ? "✓" : i + 1}</span>
                      {s[("st_" + x) as keyof typeof s]}
                    </li>
                  ))}
                </ol>
              )}
              {needsPayment && gateways.length > 0 && (
                <PayButton
                  orderId={order.id}
                  token={token}
                  gateways={gateways}
                  current={(isGateway(order.paymentMethod) ? order.paymentMethod : gateways[0]) as Gateway}
                  amount={formatINR(order.totalPaise)}
                  autoStart={pay === "1" && order.paymentStatus === "awaiting"}
                />
              )}
              <p className="np-form__note">
                <Icon name="shield" size={16} /> {s.save_link}
              </p>
            </section>
            <section className="np-card np-checkout__card">
              <h2 className="np-h3">{s.deliver_to}</h2>
              <p>
                <strong>{order.customerName}</strong>
                <br />
                {order.address}
                <br />
                {order.city}, {order.state} – {order.pincode}
                <br />
                <bdi>+91 {order.phone}</bdi> · {order.email}
              </p>
            </section>
          </div>
          <aside className="np-card np-checkout__summary">
            <h2 className="np-h3">{s.summary}</h2>
            <p>
              <strong>{order.productTitle}</strong>
              <br />
              {order.quantity}
              {unit} × {formatINR(order.unitPaise)}
            </p>
            <dl>
              <div>
                <dt>{s.subtotal}</dt>
                <dd>{formatINR(order.subtotalPaise)}</dd>
              </div>
              <div>
                <dt>
                  {s.gst} ({order.gstRate}%)
                </dt>
                <dd>{formatINR(order.gstPaise)}</dd>
              </div>
              <div>
                <dt>{s.delivery}</dt>
                <dd>{order.shippingPaise ? formatINR(order.shippingPaise) : s.free}</dd>
              </div>
              <div className="np-checkout__total">
                <dt>{s.total}</dt>
                <dd>{formatINR(order.totalPaise)}</dd>
              </div>
              {order.refundedPaise > 0 && (
                <div>
                  <dt>{s.refunded_amount}</dt>
                  <dd>{formatINR(order.refundedPaise)}</dd>
                </div>
              )}
            </dl>
            <p className="np-form__note">
              {s.payment}:{" "}
              {order.paymentMethod === "cod"
                ? s.pay_cod
                : order.paymentMethod === "cashfree"
                  ? s.pay_cashfree
                  : s.pay_razorpay}
            </p>
            <p className="np-form__note">
              {s.questions}{" "}
              {settings.contactPhone && <bdi>{settings.contactPhone}</bdi>}
            </p>
          </aside>
        </div>
      </section>
    </main>
  );
}
