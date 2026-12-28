"use client";
import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "./icons";
import { useI18n } from "./i18n-provider";
import { fill, shopDictionaries } from "@/lib/shop-i18n";
import {
  formatINR,
  indianStates,
  MAX_PRESCRIPTION_BYTES,
  MAX_QUANTITY,
  quote,
  type PaymentMethod,
  type ShopSettings,
} from "@/lib/shop-core";

export type CheckoutProduct = {
  id: string;
  title: string;
  unitLabel: string;
  sellPrice: number;
  gstRate: number;
  minQty: number;
  rxRequired: boolean;
};
// The summary here is only a preview; the server recomputes every amount from the database.
export function CheckoutForm({
  product,
  shop,
  methods,
  initialQty,
  customer,
  loginHref,
}: {
  /** Signed-in customer: details are filled in and the order is saved to their account. */
  customer?: { name: string; email: string; phone: string } | null;
  loginHref: string;
  product: CheckoutProduct;
  shop: Pick<ShopSettings, "shippingFee" | "freeShippingAbove" | "codLimit">;
  methods: PaymentMethod[];
  initialQty: number;
}) {
  const { lang } = useI18n();
  const s = shopDictionaries[lang];
  const [qty, setQty] = useState(initialQty);
  const [method, setMethod] = useState<PaymentMethod>(methods[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const valid = Number.isInteger(qty) && qty >= product.minQty && qty <= MAX_QUANTITY;
  const q = useMemo(
    () => quote(product.sellPrice, product.gstRate, valid ? qty : product.minQty, shop),
    [product, qty, valid, shop],
  );
  const unit = product.unitLabel ? " " + product.unitLabel : "";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = form.elements.namedItem("prescription") as HTMLInputElement | null;
    if (file?.files?.[0] && file.files[0].size > MAX_PRESCRIPTION_BYTES) {
      setError(s.prescription_hint);
      return;
    }
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/orders", { method: "POST", body: new FormData(form) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.next !== "string" || !data.next.startsWith("/"))
        throw new Error(data.error || s.order_failed);
      window.location.assign(data.next);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : s.order_failed);
      setPending(false);
    }
  }

  return (
    <form className="np-form np-checkout" onSubmit={submit}>
      <input type="hidden" name="product" value={product.id} />
      <div className="np-checkout__main">
        <section className="np-card np-checkout__card">
          <h2 className="np-h3">{product.title}</h2>
          <p className="np-checkout__price">
            {formatINR(q.unitPaise)} {s.per}
            {unit} · {fill(s.plus_gst, { n: product.gstRate })}
            {product.rxRequired && <span className="np-rx">{s.rx_badge}</span>}
          </p>
          <label>
            {s.quantity}
            <input
              name="quantity"
              type="number"
              inputMode="numeric"
              min={product.minQty}
              max={MAX_QUANTITY}
              step={1}
              value={Number.isNaN(qty) ? "" : qty}
              onChange={(e) => setQty(e.target.valueAsNumber)}
              required
            />
            <small>{fill(s.min_qty, { n: product.minQty + unit })}</small>
          </label>
        </section>

        <section className="np-card np-checkout__card">
          <h2 className="np-h3">{s.your_details}</h2>
          {!customer && (
            <p className="np-checkout__login">
              <Icon name="users" size={16} /> <Link href={loginHref}>{s.login_to_track}</Link>
            </p>
          )}
          <div className="np-form__row">
            <label>
              {s.f_name}
              <input
                name="name"
                autoComplete="name"
                minLength={2}
                maxLength={100}
                required
                defaultValue={customer?.name}
              />
            </label>
            <label>
              {s.f_phone}
              <input
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                pattern="[+0-9 ()-]{10,16}"
                maxLength={16}
                required
                placeholder="98765 43210"
                defaultValue={customer?.phone}
              />
            </label>
          </div>
          <label>
            {s.f_email}
            <input
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              defaultValue={customer?.email}
            />
          </label>
        </section>

        <section className="np-card np-checkout__card">
          <h2 className="np-h3">{s.delivery_address}</h2>
          <label>
            {s.f_address}
            <textarea
              name="address"
              rows={2}
              autoComplete="street-address"
              minLength={8}
              maxLength={300}
              required
            />
          </label>
          <div className="np-form__row np-form__row--3">
            <label>
              {s.f_city}
              <input name="city" autoComplete="address-level2" minLength={2} maxLength={80} required />
            </label>
            <label>
              {s.f_state}
              <select name="state" autoComplete="address-level1" required defaultValue="">
                <option value="" disabled>
                  {s.f_choose_state}
                </option>
                {indianStates.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              {s.f_pincode}
              <input
                name="pincode"
                inputMode="numeric"
                autoComplete="postal-code"
                pattern="[1-9][0-9]{5}"
                maxLength={6}
                required
              />
            </label>
          </div>
          <label>
            {s.f_note}
            <input name="note" maxLength={500} />
          </label>
        </section>

        {product.rxRequired && (
          <section className="np-card np-checkout__card">
            <h2 className="np-h3">{s.prescription}</h2>
            <label>
              <input
                name="prescription"
                type="file"
                accept="image/jpeg,image/png,application/pdf"
              />
              <small>{s.prescription_hint}</small>
            </label>
          </section>
        )}

        <section className="np-card np-checkout__card">
          <h2 className="np-h3">{s.payment}</h2>
          <div className="np-pay-options" role="radiogroup">
            {methods.map((m) => (
              <label key={m} className={"np-pay-option" + (method === m ? " is-active" : "")}>
                <input
                  type="radio"
                  name="method"
                  value={m}
                  checked={method === m}
                  onChange={() => setMethod(m)}
                />
                <span>
                  <strong>
                    {m === "cod" ? s.pay_cod : m === "cashfree" ? s.pay_cashfree : s.pay_razorpay}
                  </strong>
                  <small>{m === "cod" ? s.pay_cod_text : s.pay_online_text}</small>
                </span>
              </label>
            ))}
          </div>
        </section>
      </div>

      <aside className="np-card np-checkout__summary">
        <h2 className="np-h3">{s.summary}</h2>
        <dl>
          <div>
            <dt>
              {s.subtotal} ({valid ? qty : product.minQty}
              {unit})
            </dt>
            <dd>{formatINR(q.subtotalPaise)}</dd>
          </div>
          <div>
            <dt>
              {s.gst} ({product.gstRate}%)
            </dt>
            <dd>{formatINR(q.gstPaise)}</dd>
          </div>
          <div>
            <dt>{s.delivery}</dt>
            <dd>{q.shippingPaise ? formatINR(q.shippingPaise) : s.free}</dd>
          </div>
          <div className="np-checkout__total">
            <dt>{s.total}</dt>
            <dd>{formatINR(q.totalPaise)}</dd>
          </div>
        </dl>
        <label className="np-check">
          <input type="checkbox" name="consent" required />
          <span>
            {s.consent}{" "}
            <Link href="/terms">{s.f_terms}</Link> ·{" "}
            <Link href="/refund-policy">{s.f_refund}</Link> ·{" "}
            <Link href="/shipping-policy">{s.f_shipping}</Link>
          </span>
        </label>
        <div className="np-honeypot" aria-hidden="true">
          <label>
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <button className="np-btn np-btn--primary" disabled={pending || !valid}>
          {pending ? s.placing : method === "cod" ? s.place_order : s.continue_payment}
          <Icon name="arrow" size={18} />
        </button>
        <p role="status" className="np-form__error">
          {error}
        </p>
        <p className="np-form__note">
          <Icon name="shield" size={16} /> {s.secure_note}
        </p>
      </aside>
    </form>
  );
}
