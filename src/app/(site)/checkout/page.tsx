import Link from "next/link";
import { notFound } from "next/navigation";
import { getDict, getLang, siteContent, siteSettings } from "@/lib/i18n-server";
import { shopDictionaries } from "@/lib/shop-i18n";
import { configuredGateways } from "@/lib/payments";
import { availableMethods, isBuyable, MAX_QUANTITY } from "@/lib/shop-core";
import { Banner } from "@/components/banner";
import { CheckoutForm } from "@/components/checkout-form";
import { currentCustomer } from "@/lib/customers";
export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default async function Checkout({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; qty?: string }>;
}) {
  const { product: slug = "", qty } = await searchParams;
  const [products, settings, t, lang, customer] = await Promise.all([
    siteContent("products"),
    siteSettings(),
    getDict(),
    getLang(),
    currentCustomer(),
  ]);
  const s = shopDictionaries[lang];
  const product = products.find((x) => x.slug === slug);
  if (!product) notFound();
  const methods = availableMethods(settings.shop, configuredGateways());
  const requested = Number.parseInt(qty || "", 10);
  const initialQty =
    Number.isInteger(requested) && requested >= product.minQty && requested <= MAX_QUANTITY
      ? requested
      : product.minQty;
  return (
    <main id="main">
      <Banner
        label={s.checkout}
        home={t.home}
        title={s.checkout}
        text={s.checkout_text}
        crumbs={[
          ["/products", t.nav_products],
          ["/products/" + product.slug, product.title],
        ]}
      />
      <section className="np-section">
        <div className="np-wrap">
          {!isBuyable(product) || !methods.length ? (
            <div className="np-card np-checkout__empty">
              <p>{!isBuyable(product) ? s.not_available : s.no_methods}</p>
              <Link className="np-btn np-btn--primary" href="/contact">
                {t.contact_us}
              </Link>
            </div>
          ) : (
            <CheckoutForm
              product={{
                id: product.id,
                title: product.title,
                unitLabel: product.unitLabel,
                sellPrice: product.sellPrice,
                gstRate: product.gstRate,
                minQty: product.minQty,
                rxRequired: product.rxRequired,
              }}
              shop={{
                shippingFee: settings.shop.shippingFee,
                freeShippingAbove: settings.shop.freeShippingAbove,
                codLimit: settings.shop.codLimit,
              }}
              methods={methods}
              initialQty={initialQty}
              customer={customer}
              loginHref={
                "/account/login?next=" +
                encodeURIComponent("/checkout?product=" + product.slug + "&qty=" + initialQty)
              }
            />
          )}
        </div>
      </section>
    </main>
  );
}
