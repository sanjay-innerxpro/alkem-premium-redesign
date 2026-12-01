import Link from "next/link";
import { getContent, getEnquiries, getSettings } from "@/lib/content";
import { db } from "@/lib/db";
import { collections } from "@/lib/types";
import { Icon } from "@/components/icons";
import { shopStats, statusLabel } from "@/lib/orders";
import { gatewayModes } from "@/lib/payments";
import { formatINR } from "@/lib/shop-core";
import type { RowDataPacket } from "mysql2/promise";
export const dynamic = "force-dynamic";
const collectionIcons: Record<string, string> = {
  pages: "flask",
  products: "pill",
  offerings: "award",
  therapies: "heart",
  news: "globe",
  careers: "users",
};
const istNow = () =>
  new Date(Date.now() + 330 * 60 * 1000); // read with getUTC* to get IST parts
const greeting = () => {
  const h = istNow().getUTCHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default async function Overview() {
  const [content, enquiries, [activity], stats, settings] = await Promise.all([
    getContent(undefined, true),
    getEnquiries(),
    db().query<RowDataPacket[]>(
      "SELECT action,target,created_at FROM audit_log ORDER BY id DESC LIMIT 6",
    ),
    shopStats(),
    getSettings(),
  ]);
  const gateways = gatewayModes();
  const published = content.filter((x) => x.published).length;
  const count = (c: string) => content.filter((x) => x.collection === c).length;
  const buyable = content.filter(
    (x) => x.collection === "products" && x.published && x.buyEnabled && x.sellPrice > 0,
  ).length;
  const today = new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const kpis: [string, string, string, string, string][] = [
    [formatINR(stats.revenuePaise), "Revenue this month", "after refunds", "sparkle", "/admin/orders?filter=all"],
    [String(stats.today), "Orders today", "all payment methods", "truck", "/admin/orders?filter=all"],
    [String(stats.toFulfil), "To fulfil", stats.inTransit + " in transit", "award", "/admin/orders?filter=open"],
    [String(stats.unpaid), "Awaiting payment", "online, not completed", "shield", "/admin/orders?filter=unpaid"],
  ];
  const minor: [string, string, string, string][] = [
    [String(count("products")), "Products", buyable + " with Buy Now", "/admin/content?collection=products"],
    [
      String(enquiries.filter((x) => x.status === "new").length),
      "New enquiries",
      enquiries.length + " total",
      "/admin/enquiries",
    ],
    [String(published), "Published items", "pages, news & more", "/admin/content?collection=pages"],
    [
      String(content.filter((x) => x.collection === "careers" && x.published).length),
      "Open positions",
      "careers",
      "/admin/content?collection=careers",
    ],
  ];
  const payments: [string, string, string][] = [
    ["Cash on delivery", settings.shop.codEnabled ? "on" : "off", settings.shop.codEnabled ? "ok" : "off"],
    [
      "Online payment",
      settings.shop.onlineEnabled ? "on" : "off",
      settings.shop.onlineEnabled ? "ok" : "off",
    ],
    [
      "Cashfree",
      settings.shop.cashfreeEnabled ? gateways.cashfree : "switched off",
      gateways.cashfree === "live" && settings.shop.cashfreeEnabled ? "ok" : gateways.cashfree === "test" ? "warn" : "off",
    ],
    [
      "Razorpay",
      settings.shop.razorpayEnabled ? gateways.razorpay : "switched off",
      gateways.razorpay === "live" && settings.shop.razorpayEnabled ? "ok" : gateways.razorpay === "test" ? "warn" : "off",
    ],
  ];
  return (
    <>
      <div className="studio-page-head studio-hero">
        <div>
          <span className="section-kicker">{today}</span>
          <h1>{greeting()}.</h1>
          <p>Here’s how {settings.brand} is doing today.</p>
        </div>
        <div className="action-row">
          <Link className="studio-secondary" href="/" target="_blank">
            <Icon name="globe" size={16} /> View website
          </Link>
          <Link className="studio-button" href="/admin/content/new?collection=products">
            + Add product
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        {kpis.map(([value, label, sub, icon, href]) => (
          <Link className="kpi-card" key={label} href={href}>
            <span className="kpi-icon">
              <Icon name={icon} size={20} />
            </span>
            <small>{label}</small>
            <strong>{value}</strong>
            <em>{sub}</em>
          </Link>
        ))}
      </div>

      <div className="dashboard-grid dashboard-grid--wide">
        <section className="studio-card">
          <div className="card-heading card-heading--split">
            <h2>Recent orders</h2>
            <Link className="inline-link" href="/admin/orders?filter=all">
              View all →
            </Link>
          </div>
          {stats.recent.length ? (
            <div className="mini-orders">
              {stats.recent.map((o) => (
                <Link key={o.id} href={"/admin/orders/" + o.id} className="mini-order">
                  <span className="avatar">{o.customerName[0]?.toUpperCase()}</span>
                  <div>
                    <strong>{o.customerName}</strong>
                    <small>
                      {o.id} · {o.quantity} {o.unitLabel} · {when(o.createdAt)}
                    </small>
                  </div>
                  <span className={"badge pay-" + o.paymentStatus}>
                    {statusLabel[o.paymentStatus]}
                  </span>
                  <b>{formatINR(o.totalPaise)}</b>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty-state compact">
              <span>
                <Icon name="truck" size={22} />
              </span>
              <h3>No orders yet</h3>
              <p>Buy Now orders from the website appear here.</p>
            </div>
          )}
        </section>
        <section className="studio-card">
          <div className="card-heading card-heading--split">
            <h2>Payments</h2>
            <Link className="inline-link" href="/admin/settings">
              Settings →
            </Link>
          </div>
          <ul className="health-list">
            {payments.map(([name, state, tone]) => (
              <li key={name}>
                <span className={"health-dot health-dot--" + tone} />
                <span>{name}</span>
                <em>{state}</em>
              </li>
            ))}
          </ul>
          <p className="studio-muted">
            Gateways show as <b>test</b> until live keys are set on the server.
          </p>
        </section>
      </div>

      <div className="stat-strip">
        {minor.map(([n, label, sub, href]) => (
          <Link className="stat-mini" key={label} href={href}>
            <strong>{n}</strong>
            <span>
              {label}
              <small>{sub}</small>
            </span>
          </Link>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="studio-card">
          <div className="card-heading">
            <h2>Content</h2>
          </div>
          {collections.map((c) => (
            <Link key={c} className="collection-row" href={"/admin/content?collection=" + c}>
              <span className="collection-icon">
                <Icon name={collectionIcons[c]} size={18} />
              </span>
              <div>
                <strong>{c.charAt(0).toUpperCase() + c.slice(1)}</strong>
                <small>{count(c)} items</small>
              </div>
              <Icon name="arrow" size={16} />
            </Link>
          ))}
        </section>
        <section className="studio-card">
          <div className="card-heading">
            <h2>Recent activity</h2>
          </div>
          {activity.length ? (
            activity.map((x, i) => (
              <div className="activity-row" key={i}>
                <span className="activity-dot" />
                <div>
                  <strong>{x.action.replaceAll(".", " · ")}</strong>
                  <small>{x.target}</small>
                  <time>{when(new Date(x.created_at).toISOString())} IST</time>
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state compact">
              <span>
                <Icon name="sparkle" size={22} />
              </span>
              <h3>No activity yet</h3>
              <p>Your edits will appear here.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
