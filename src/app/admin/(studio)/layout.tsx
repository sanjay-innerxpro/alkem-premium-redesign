import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { StudioNav } from "@/components/admin/nav";
import { Logo, Mark } from "@/components/brand";
import { Icon } from "@/components/icons";
import { getSettings } from "@/lib/content";
import { gatewayModes } from "@/lib/payments";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const s = await getSettings();
  return {
    title: `${s.brand} Content Studio`,
    robots: { index: false, follow: false },
  };
}
export default async function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [admin, s] = await Promise.all([requireAdmin(), getSettings()]);
  // Live when an enabled gateway has live keys; test keys or COD-only show as such.
  const modes = gatewayModes();
  const online = s.shop.onlineEnabled
    ? (["cashfree", "razorpay"] as const)
        .filter((g) => s.shop[`${g}Enabled`] && modes[g] !== "not configured")
        .map((g) => modes[g])
    : [];
  const payLabel = online.includes("live")
    ? "live"
    : online.includes("test")
      ? "test mode"
      : s.shop.codEnabled
        ? "COD only"
        : "off";
  const payTone = online.includes("live") ? "ok" : online.length || s.shop.codEnabled ? "warn" : "off";
  return (
    <div className="studio">
      <aside className="studio-sidebar">
        <div className="studio-sidebar__top">
          <Link href="/admin" className="studio-logo">
            {s.wordmarkUrl ? (
              <div>
                <Logo src={s.wordmarkUrl} alt={s.brand} height={52} />
                <small>Content Studio</small>
              </div>
            ) : (
              <>
                <Mark name={s.brand} logo={s.logoUrl} size={36} />
                <div>
                  <strong>{s.brand}</strong>
                  <small>Content Studio</small>
                </div>
              </>
            )}
          </Link>
          <form
            action="/api/auth/logout"
            method="post"
            className="studio-signout-mobile"
          >
            <button aria-label="Sign out">Sign out</button>
          </form>
        </div>
        <span className="sidebar-label">Workspace</span>
        <Suspense>
          <StudioNav />
        </Suspense>
        <div className="sidebar-bottom">
          <Link href="/" target="_blank">
            <Icon name="globe" size={16} /> Visit website
          </Link>
          <div className="sidebar-user">
            <span className="avatar">{admin.email[0].toUpperCase()}</span>
            <span className="admin-email">{admin.email}</span>
          </div>
          <form action="/api/auth/logout" method="post">
            <button>Sign out</button>
          </form>
        </div>
      </aside>
      <div className="studio-body">
        <header className="studio-topbar">
          <span className="studio-topbar__crumb">
            Content Studio · <b>{s.brand}</b>
          </span>
          <div className="studio-topbar__actions">
            <Link className="env-chip" href="/admin/settings">
              <span className={"health-dot health-dot--" + payTone} />
              Payments: {payLabel}
            </Link>
            <Link className="studio-secondary" href="/" target="_blank">
              <Icon name="globe" size={16} /> View website
            </Link>
          </div>
        </header>
        <main id="main" className="studio-main">
          {children}
        </main>
        <footer className="studio-footer">
          {s.brand} {s.tagline} · Content Studio
        </footer>
      </div>
    </div>
  );
}
