import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { isDemo } from "@/lib/db";
import { listOrders, statusLabel } from "@/lib/orders";
import { formatINR } from "@/lib/shop-core";
export const dynamic = "force-dynamic";
const filters = [
  ["open", "To fulfil"],
  ["unpaid", "Awaiting payment"],
  ["done", "Completed & cancelled"],
  ["all", "All"],
] as const;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";

export default async function Orders({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  await requireAdmin();
  const { filter = "open" } = await searchParams;
  const items = isDemo() ? [] : await listOrders(filter);
  return (
    <>
      <div className="studio-page-head">
        <div>
          <span className="section-kicker">Shop</span>
          <h1>Orders</h1>
          <p>Buy Now orders from the website. Showing the latest 500.</p>
        </div>
      </div>
      <nav className="order-filters" aria-label="Order filters">
        {filters.map(([key, label]) => (
          <Link
            key={key}
            href={"/admin/orders?filter=" + key}
            className={filter === key ? "active" : ""}
            aria-current={filter === key ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!items.length ? (
        <section className="studio-card empty-state">
          <span>🛒</span>
          <h2>No orders here</h2>
          <p>New Buy Now orders will appear in “To fulfil”.</p>
        </section>
      ) : (
        <div className="order-table studio-card">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Product</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link className="inline-link" href={"/admin/orders/" + o.id}>
                      {o.id}
                    </Link>
                    <small>{when(o.createdAt)}</small>
                  </td>
                  <td>
                    {o.customerName}
                    <small>
                      {o.city}, {o.state}
                    </small>
                  </td>
                  <td>
                    {o.productTitle}
                    <small>
                      × {o.quantity} {o.unitLabel}
                      {o.rxRequired ? " · Rx" : ""}
                    </small>
                  </td>
                  <td>{formatINR(o.totalPaise)}</td>
                  <td>
                    <span className={"badge pay-" + o.paymentStatus}>
                      {statusLabel[o.paymentStatus]}
                    </span>
                  </td>
                  <td>
                    <span className={"badge order-" + o.status}>{statusLabel[o.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
