import Link from "next/link";
import { redirect } from "next/navigation";
import { getDict, getLang } from "@/lib/i18n-server";
import { fill, shopDictionaries } from "@/lib/shop-i18n";
import { currentCustomer } from "@/lib/customers";
import { ordersForCustomer } from "@/lib/orders";
import { formatINR } from "@/lib/shop-core";
import { Banner } from "@/components/banner";
import { Icon } from "@/components/icons";
import { LogoutButton } from "@/components/account-forms";
export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false, follow: false } };

// The signed-in customer's dashboard: details and every order placed while logged in.
export default async function Account() {
  const customer = await currentCustomer();
  if (!customer) redirect("/account/login?next=/account");
  const [orders, t, lang] = await Promise.all([
    ordersForCustomer(customer.id),
    getDict(),
    getLang(),
  ]);
  const s = shopDictionaries[lang];
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === "en" ? "en-IN" : lang === "hi" ? "hi-IN" : "ur-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return (
    <main id="main">
      <Banner
        label={s.my_account}
        home={t.home}
        title={fill(s.hello, { name: customer.name.split(" ")[0] })}
        text={s.account_text}
      />
      <section className="np-section">
        <div className="np-wrap np-checkout">
          <div className="np-checkout__main">
            <section className="np-card np-checkout__card">
              <h2 className="np-h3">{s.my_orders}</h2>
              {orders.length ? (
                <ul className="np-myorders">
                  {orders.map((o) => (
                    <li key={o.id}>
                      <Link href={"/orders/" + o.id}>
                        <span className="np-myorders__icon">
                          <Icon name="pill" size={20} />
                        </span>
                        <span className="np-myorders__main">
                          <strong>{o.productTitle}</strong>
                          <small>
                            <bdi>{o.id}</bdi> · {s.ordered_on} {date(o.createdAt)} · {o.quantity}{" "}
                            {o.unitLabel}
                          </small>
                        </span>
                        <span className="np-myorders__side">
                          <b>{formatINR(o.totalPaise)}</b>
                          <span className={"np-status np-status--" + o.paymentStatus}>
                            {o.status === "new"
                              ? s[("ps_" + o.paymentStatus) as keyof typeof s]
                              : s[("st_" + o.status) as keyof typeof s]}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="np-checkout__empty">
                  <p>
                    <strong>{s.no_orders}</strong>
                    <br />
                    {s.no_orders_text}
                  </p>
                  <Link className="np-btn np-btn--primary" href="/products">
                    {s.shop_now} <Icon name="arrow" size={18} />
                  </Link>
                </div>
              )}
            </section>
          </div>
          <aside className="np-card np-checkout__summary">
            <h2 className="np-h3">{s.profile}</h2>
            <p>
              <strong>{customer.name}</strong>
              <br />
              {customer.email}
              <br />
              <bdi>+91 {customer.phone}</bdi>
            </p>
            <Link className="np-btn np-btn--primary" href="/products">
              {s.shop_now} <Icon name="arrow" size={18} />
            </Link>
            <LogoutButton />
          </aside>
        </div>
      </section>
    </main>
  );
}
