import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { isDemo } from "@/lib/db";
import { attemptsFor, eventsFor, orderById, refundsFor, statusLabel } from "@/lib/orders";
import { formatINR } from "@/lib/shop-core";
import { OrderActions, RefundForm } from "@/components/admin/orders";
export const dynamic = "force-dynamic";
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (isDemo()) notFound();
  const { id } = await params;
  const order = await orderById(id);
  if (!order) notFound();
  const [refunds, events, attempts] = await Promise.all([
    refundsFor(id),
    eventsFor(id),
    attemptsFor(id),
  ]);
  const unit = order.unitLabel ? " " + order.unitLabel : "";
  return (
    <>
      <div className="studio-page-head">
        <div>
          <span className="section-kicker">
            <Link href="/admin/orders">Orders</Link> / {order.id}
          </span>
          <h1>{order.customerName}</h1>
          <p>
            Placed {when(order.createdAt)} ·{" "}
            <span className={"badge pay-" + order.paymentStatus}>
              {statusLabel[order.paymentStatus]}
            </span>{" "}
            <span className={"badge order-" + order.status}>{statusLabel[order.status]}</span>
          </p>
        </div>
      </div>
      <div className="editor-columns">
        <section className="studio-card">
          <div className="card-heading">
            <span>01</span>
            <h2>Order</h2>
          </div>
          <dl className="order-facts">
            <dt>Product</dt>
            <dd>
              {order.productTitle} — {order.quantity}
              {unit} × {formatINR(order.unitPaise)}
            </dd>
            <dt>Subtotal</dt>
            <dd>{formatINR(order.subtotalPaise)}</dd>
            <dt>GST ({order.gstRate}%)</dt>
            <dd>{formatINR(order.gstPaise)}</dd>
            <dt>Delivery</dt>
            <dd>{formatINR(order.shippingPaise)}</dd>
            <dt>Total</dt>
            <dd>
              <strong>{formatINR(order.totalPaise)}</strong>
            </dd>
            {order.refundedPaise > 0 && (
              <>
                <dt>Refunded</dt>
                <dd>{formatINR(order.refundedPaise)}</dd>
              </>
            )}
            <dt>Payment</dt>
            <dd>
              {order.paymentMethod === "cod"
                ? "Cash on delivery"
                : order.paymentMethod === "cashfree"
                  ? "Cashfree"
                  : "Razorpay"}
              {order.paidAt && " · paid " + when(order.paidAt)}
            </dd>
            <dt>Prescription</dt>
            <dd>
              {order.hasPrescription ? (
                <a className="inline-link" href={"/admin/prescription/" + order.id}>
                  Download prescription ↓
                </a>
              ) : order.rxRequired ? (
                "Not uploaded — ask the customer"
              ) : (
                "Not required"
              )}
            </dd>
          </dl>
          {order.rxRequired && (
            <p className="form-note">
              Prescription medicine: before dispatch, check a valid prescription from a
              registered medical practitioner (uploaded here or collected when you call to confirm).
            </p>
          )}
          <OrderActions order={order} />
          <RefundForm order={order} />
        </section>
        <aside className="studio-card">
          <div className="card-heading">
            <span>02</span>
            <h2>Customer</h2>
          </div>
          <p>
            <strong>{order.customerName}</strong>
            <br />
            {order.address}
            <br />
            {order.city}, {order.state} – {order.pincode}
          </p>
          <p>
            <a className="inline-link" href={"tel:+91" + order.phone}>
              +91 {order.phone}
            </a>
            <br />
            <a className="inline-link" href={"mailto:" + order.email}>
              {order.email}
            </a>
          </p>
          {order.note && <p className="form-note">Customer note: {order.note}</p>}
          {attempts.length > 0 && (
            <>
              <h3>Payment attempts</h3>
              <ul className="order-log">
                {attempts.map((a) => (
                  <li key={a.ref}>
                    <strong>{a.ref}</strong> · {a.gateway} · {formatINR(a.amountPaise)} ·{" "}
                    {a.status}
                    {a.paymentId && <small>Payment ID {a.paymentId}</small>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {refunds.length > 0 && (
            <>
              <h3>Refunds</h3>
              <ul className="order-log">
                {refunds.map((r) => (
                  <li key={r.id}>
                    <strong>{formatINR(r.amountPaise)}</strong> · {r.status} · {r.reason}
                    <small>
                      {r.id}
                      {r.gatewayRefundId ? " · gateway " + r.gatewayRefundId : ""} ·{" "}
                      {when(r.createdAt)}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>History</h3>
          <ul className="order-log">
            {events.map((e, i) => (
              <li key={i}>
                {e.message}
                <small>
                  {e.actor} · {when(e.createdAt)}
                </small>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
