"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import {
  saveContent,
  deleteContent,
  saveSettings,
  saveGstRates,
  testEmail,
  updateEnquiry,
} from "@/app/admin/actions";
import { socialNetworks } from "@/lib/types";
import type { Content, Settings, Enquiry } from "@/lib/types";
import type { GstRate } from "@/lib/shop-core";
const initial = {};
const dosageForms = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Suspension",
  "Injection",
  "Cream",
  "Ointment",
  "Gel",
  "Drops",
  "Sachet",
];
const socialLabels: Record<string, string> = {
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X (Twitter)",
  youtube: "YouTube",
};
export function Field({
  label,
  name,
  value = "",
  area = false,
  required = false,
  type = "text",
  hint,
}: {
  label: string;
  name: string;
  value?: string | number;
  area?: boolean;
  required?: boolean;
  type?: string;
  hint?: string;
}) {
  return (
    <label className="field">
      {label}
      {area ? (
        <textarea
          name={name}
          defaultValue={value}
          rows={name.endsWith("body") ? 12 : 3}
          required={required}
        />
      ) : (
        <input
          name={name}
          defaultValue={value}
          type={type}
          required={required}
        />
      )}{" "}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function ShopToggle({
  name,
  on,
  title,
  text,
}: {
  name: string;
  on: boolean;
  title: string;
  text: string;
}) {
  return (
    <label className="toggle-field">
      <input type="checkbox" name={name} defaultChecked={on} />
      <span>
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
    </label>
  );
}
function Result({ state }: { state: { error?: string; success?: string } }) {
  return (
    <div role="status">
      {state.error && <p className="error-message">{state.error}</p>}
      {state.success && <p className="success-message">{state.success}</p>}
    </div>
  );
}
export function Editor({
  item,
  gstRates = [],
}: {
  item: Content;
  gstRates?: GstRate[];
}) {
  const [state, action, pending] = useActionState(saveContent, initial);
  const [delState, delAction, deleting] = useActionState(
    deleteContent,
    initial,
  );
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <form action={action} className="editor-form">
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="collection" value={item.collection} />
        <div className="editor-columns">
          <section className="studio-card">
            <div className="card-heading">
              <span>01</span>
              <h2>The story</h2>
            </div>
            <Field label="Title" name="title" value={item.title} required />
            <Field
              label="URL slug"
              name="slug"
              value={item.slug}
              required
              hint="Lowercase words separated by hyphens. Changing this changes the public URL."
            />
            <Field
              label="Short description"
              name="summary"
              value={item.summary}
              area
            />
            <Field
              label="Full content"
              name="body"
              value={item.body}
              area
              hint="Plain text. Separate paragraphs with a blank line; HTML is never executed."
            />
          </section>
          <aside className="studio-card editor-options">
            <div className="card-heading">
              <span>02</span>
              <h2>Details & publishing</h2>
            </div>
            <Field
              label={
                item.collection === "products"
                  ? "Therapy area"
                  : "Category / eyebrow"
              }
              name="category"
              value={item.category}
              hint={
                item.collection === "products"
                  ? "Used for the filter on the products page, e.g. Cardiology."
                  : undefined
              }
            />
            {item.collection === "products" ? (
              <>
                <Field
                  label="Composition"
                  name="composition"
                  value={item.composition}
                  area
                />
                <div className="form-row">
                  <label className="field">
                    Dosage form
                    <select name="dosageForm" defaultValue={item.dosageForm}>
                      <option value="">Select form</option>
                      {dosageForms.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Pack size"
                    name="packSize"
                    value={item.packSize}
                  />
                </div>
                <div className="form-row">
                  <Field
                    label="Price (shown publicly, e.g. ₹70 per box)"
                    name="price"
                    value={item.price}
                  />
                  <Field
                    label="Minimum order (MOQ, e.g. 300 boxes)"
                    name="moq"
                    value={item.moq}
                  />
                </div>
                <h3 className="editor-subhead">Buy Now</h3>
                <div className="form-row">
                  <Field
                    label="Selling price per unit (₹, before GST)"
                    name="sellPrice"
                    value={item.sellPrice || ""}
                    type="number"
                    hint="Charged at checkout. Leave empty to hide Buy Now."
                  />
                  <label className="field">
                    GST (from GST master)
                    <select name="gstId" defaultValue={item.gstId || "gst-5"}>
                      {gstRates.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} — {r.rate}%{r.hsn ? " · HSN " + r.hsn : ""}
                        </option>
                      ))}
                    </select>
                    <small>
                      Manage rates in <Link href="/admin/gst">GST master</Link>.
                    </small>
                  </label>
                  <input type="hidden" name="gstRate" value={item.gstRate} />
                </div>
                <div className="form-row">
                  <Field
                    label="Unit (e.g. box, bottle)"
                    name="unitLabel"
                    value={item.unitLabel}
                  />
                  <Field
                    label="Minimum quantity per order"
                    name="minQty"
                    value={item.minQty}
                    type="number"
                  />
                </div>
                <label className="toggle-field">
                  <input
                    type="checkbox"
                    name="buyEnabled"
                    defaultChecked={item.buyEnabled}
                  />
                  <span>
                    <strong>Show Buy Now</strong>
                    <small>Customers can order and pay on the website</small>
                  </span>
                </label>
                <label className="toggle-field">
                  <input
                    type="checkbox"
                    name="rxRequired"
                    defaultChecked={item.rxRequired}
                  />
                  <span>
                    <strong>Prescription medicine</strong>
                    <small>Schedule H/H1: checkout offers an optional prescription upload</small>
                  </span>
                </label>
              </>
            ) : (
              <>
                <input name="composition" type="hidden" value="" />
                <input name="dosageForm" type="hidden" value="" />
                <input name="packSize" type="hidden" value="" />
                <input name="price" type="hidden" value="" />
                <input name="moq" type="hidden" value="" />
                <input name="sellPrice" type="hidden" value="0" />
                <input name="gstRate" type="hidden" value="0" />
                <input name="gstId" type="hidden" value="" />
                <input name="unitLabel" type="hidden" value="" />
                <input name="minQty" type="hidden" value="1" />
              </>
            )}
            <Field
              label={
                item.collection === "products"
                  ? "Product image URL (optional)"
                  : "Image URL"
              }
              name="imageUrl"
              value={item.imageUrl}
              hint="HTTPS image URL or a site path such as /illustrations/lab.svg"
            />
            <Field
              label="Display order"
              name="sortOrder"
              value={item.sortOrder}
              type="number"
            />
            {item.collection === "careers" ? (
              <>
                <Field label="Location" name="location" value={item.location} />
                <label className="field">
                  Employment type
                  <select
                    name="employmentType"
                    defaultValue={item.employmentType}
                  >
                    <option value="">Select type</option>
                    {["Full-time", "Part-time", "Contract", "Internship"].map(
                      (x) => (
                        <option key={x}>{x}</option>
                      ),
                    )}
                  </select>
                </label>
              </>
            ) : (
              <>
                <input name="location" type="hidden" value="" />
                <input name="employmentType" type="hidden" value="" />
              </>
            )}
            <label className="toggle-field">
              <input
                type="checkbox"
                name="published"
                defaultChecked={item.published}
              />
              <span>
                <strong>Published</strong>
                <small>Visible to website visitors</small>
              </span>
            </label>
            <Result state={state} />
            <button className="studio-button" disabled={pending}>
              {pending ? "Saving…" : "Save content ↗"}
            </button>
            <Link
              className="studio-secondary"
              href={"/admin/content?collection=" + item.collection}
            >
              Cancel
            </Link>
          </aside>
        </div>
      </form>
      {item.id && (
        <div className="danger-zone">
          <button className="danger-link" onClick={() => setConfirm(!confirm)}>
            Delete this item
          </button>
          {confirm && (
            <form action={delAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="collection" value={item.collection} />
              <p>Delete “{item.title}” permanently? This cannot be undone.</p>
              <button className="danger-button" disabled={deleting}>
                Confirm permanent deletion
              </button>
              <Result state={delState} />
            </form>
          )}
        </div>
      )}
    </>
  );
}
export function SettingsForm({
  settings: s,
  gateways,
}: {
  settings: Settings;
  gateways: Record<"cashfree" | "razorpay", string>;
}) {
  const [state, action, pending] = useActionState(saveSettings, initial);
  const fields = (names: [string, string, boolean?][]) =>
    names.map(([key, label, area]) => (
      <Field
        key={key}
        name={key}
        label={label}
        value={String(s[key as keyof Settings])}
        area={area}
      />
    ));
  return (
    <form action={action} className="settings-form">
      <section className="studio-card">
        <div className="card-heading">
          <span>01</span>
          <h2>Brand & search</h2>
        </div>
        <div className="form-row">
          {fields([
            ["brand", "Brand name"],
            ["tagline", "Brand tagline"],
          ])}
        </div>
        {fields([
          ["logoUrl", "Logo image URL (symbol, shown on a white tile)"],
          ["wordmarkUrl", "Full logo image URL (symbol and name, header and footer)"],
          ["productsNote", "Products note (catalogue and product pages)", true],
        ])}
        <p className="form-note">
          The logo and icons follow the brand name; the Android app picks it up
          on its next build. Write {"{brand}"} in any text or page to show the
          current brand name there.
        </p>
        {fields([
          ["seoTitle", "Homepage SEO title"],
          ["seoDescription", "Search description", true],
          ["footerText", "Footer description", true],
        ])}
      </section>
      <section className="studio-card">
        <div className="card-heading">
          <span>02</span>
          <h2>Homepage hero</h2>
        </div>
        {fields([
          ["heroEyebrow", "Eyebrow"],
          ["heroTitle", "Main headline"],
          ["heroAccent", "Accent headline"],
          ["heroDescription", "Introduction", true],
          ["heroCta", "Button label"],
          ["heroImage", "Hero image URL"],
        ])}
        <div className="form-row">
          {fields([
            ["established", "Established year"],
            ["purpose", "Purpose"],
          ])}
        </div>
      </section>
      <section className="studio-card">
        <div className="card-heading">
          <span>03</span>
          <h2>At a glance</h2>
        </div>
        <p className="studio-muted">
          Verify company figures before official publication.
        </p>
        {s.metrics.map((m, i) => (
          <div className="form-row" key={i}>
            <Field
              label={"Metric " + (i + 1)}
              name={"metrics." + i + ".value"}
              value={m.value}
            />
            <Field
              label="Label"
              name={"metrics." + i + ".label"}
              value={m.label}
            />
          </div>
        ))}
      </section>
      <section className="studio-card">
        <div className="card-heading">
          <span>04</span>
          <h2>Homepage sections</h2>
        </div>
        <p className="studio-muted">
          Edit section headings here. Edit full page text in Pages.
        </p>
        {Object.entries(s.sections).map(([key, sec]) => (
          <details className="settings-section" key={key}>
            <summary>{key.charAt(0).toUpperCase() + key.slice(1)}</summary>
            <Field
              label="Eyebrow"
              name={"sections." + key + ".eyebrow"}
              value={sec.eyebrow}
            />
            <Field
              label="Heading"
              name={"sections." + key + ".title"}
              value={sec.title}
            />
            <Field
              label="Description"
              name={"sections." + key + ".description"}
              value={sec.description}
              area
            />
            <Field
              label="Image URL"
              name={"sections." + key + ".imageUrl"}
              value={sec.imageUrl}
            />
          </details>
        ))}
      </section>
      <section className="studio-card">
        <div className="card-heading">
          <span>05</span>
          <h2>Contact information</h2>
        </div>
        {fields([
          ["contactEmail", "Public email address"],
          ["contactPhone", "Public phone number"],
          ["contactAddress", "Public address", true],
        ])}
        <p className="studio-muted">
          Leave blank to hide. Phone and email also appear in the top bar.
        </p>
      </section>
      <section className="studio-card">
        <div className="card-heading">
          <span>₹</span>
          <h2>Shop & payments</h2>
        </div>
        <ShopToggle
          name="shop.codEnabled"
          on={s.shop.codEnabled}
          title="Cash on delivery"
          text="Customers pay in cash when the order arrives"
        />
        <ShopToggle
          name="shop.onlineEnabled"
          on={s.shop.onlineEnabled}
          title="Online payment"
          text="UPI, cards, net banking and wallets through the gateways below"
        />
        <div className="form-row">
          <ShopToggle
            name="shop.cashfreeEnabled"
            on={s.shop.cashfreeEnabled}
            title="Cashfree"
            text={"Keys: " + gateways.cashfree}
          />
          <ShopToggle
            name="shop.razorpayEnabled"
            on={s.shop.razorpayEnabled}
            title="Razorpay"
            text={"Keys: " + gateways.razorpay}
          />
        </div>
        <div className="form-row">
          <Field
            label="Delivery charge per order (₹)"
            name="shop.shippingFee"
            value={s.shop.shippingFee}
            type="number"
            hint="0 = free delivery"
          />
          <Field
            label="Free delivery from order value (₹)"
            name="shop.freeShippingAbove"
            value={s.shop.freeShippingAbove}
            type="number"
            hint="0 = no threshold"
          />
        </div>
        <Field
          label="Largest cash-on-delivery order (₹)"
          name="shop.codLimit"
          value={s.shop.codLimit}
          type="number"
          hint="Larger orders must pay online. 0 = no limit."
        />
        <p className="studio-muted">
          Gateway keys are never stored here. Set them as environment variables on the
          server (CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_ENV, RAZORPAY_KEY_ID,
          RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET) and restart the site. A gateway
          appears at checkout only when it is switched on here and its keys are set.
        </p>
      </section>
      <section className="studio-card">
        <div className="card-heading">
          <span>06</span>
          <h2>Social links</h2>
        </div>
        <div className="form-row">
          {socialNetworks.map((k) => (
            <Field
              key={k}
              label={socialLabels[k]}
              name={"social." + k}
              value={s.social[k]}
              type="url"
            />
          ))}
        </div>
        <p className="studio-muted">
          Paste full https:// links to your profiles. Icons show in the top bar
          and footer; leave blank to hide a network.
        </p>
      </section>
      <div className="sticky-save">
        <Result state={state} />
        <button className="studio-button" disabled={pending}>
          {pending ? "Saving…" : "Save website settings ↗"}
        </button>
      </div>
    </form>
  );
}
export function EnquiryActions({ item }: { item: Enquiry }) {
  const [state, action, pending] = useActionState(updateEnquiry, initial);
  const [confirm, setConfirm] = useState(false);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={item.id} />
      <label className="field">
        Status
        <select name="status" defaultValue={item.status}>
          <option value="new">New</option>
          <option value="read">Read</option>
          <option value="resolved">Resolved</option>
          {confirm && <option value="delete">Permanently delete</option>}
        </select>
      </label>
      <div className="action-row">
        <button className="studio-button" disabled={pending}>
          Update
        </button>
        <button
          type="button"
          className="danger-link"
          onClick={() => setConfirm(!confirm)}
        >
          Allow deletion
        </button>
      </div>
      {confirm && (
        <p className="form-note">
          Choose “Permanently delete” above and click Update to confirm.
        </p>
      )}
      <Result state={state} />
    </form>
  );
}

// GST master editor: existing rates plus empty rows for new ones.
export function GstMasterForm({
  rates,
  usage,
}: {
  rates: GstRate[];
  usage: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(saveGstRates, initial);
  const [extra, setExtra] = useState(1);
  const rows: (GstRate | null)[] = [...rates, ...Array<null>(extra).fill(null)];
  return (
    <form action={action} className="studio-card gst-master">
      <div className="gst-row gst-row--head">
        <span>Name</span>
        <span>Rate %</span>
        <span>HSN code</span>
        <span>Products</span>
      </div>
      {rows.map((r, i) => (
        <div className="gst-row" key={r?.id ?? "new-" + i}>
          <input type="hidden" name={`gst.${i}.id`} value={r?.id ?? ""} />
          <input
            name={`gst.${i}.name`}
            defaultValue={r?.name ?? ""}
            placeholder={r ? "" : "New rate, e.g. Medicines 12%"}
            maxLength={60}
            aria-label="Name"
          />
          <input
            name={`gst.${i}.rate`}
            type="number"
            min={0}
            max={40}
            step="0.01"
            defaultValue={r?.rate ?? ""}
            aria-label="Rate %"
          />
          <input
            name={`gst.${i}.hsn`}
            defaultValue={r?.hsn ?? ""}
            inputMode="numeric"
            maxLength={8}
            placeholder="3004"
            aria-label="HSN code"
          />
          <span className="gst-usage">
            {r ? (usage[r.id] ?? 0) + " product" + (usage[r.id] === 1 ? "" : "s") : "—"}
          </span>
        </div>
      ))}
      <p className="form-note">
        Clear a row's name and rate to delete it (only when no product uses it). Changing a
        rate updates every product that uses it; orders already placed keep their GST.
      </p>
      <div className="action-row">
        <button
          type="button"
          className="studio-secondary"
          onClick={() => setExtra(extra + 1)}
          disabled={rows.length >= 30}
        >
          + Add rate
        </button>
        <button className="studio-button" disabled={pending}>
          {pending ? "Saving…" : "Save GST master"}
        </button>
      </div>
      <Result state={state} />
    </form>
  );
}

// Website settings → Email notifications: SMTP status and a test send.
export function MailSettings({
  status,
}: {
  status: { configured: boolean; host?: string; port?: number; user?: string; admin?: string };
}) {
  const [state, action, pending] = useActionState(testEmail, initial);
  return (
    <section className="studio-card mail-settings">
      <div className="card-heading">
        <span>@</span>
        <h2>Email notifications</h2>
      </div>
      <ul className="health-list">
        <li>
          <span className={"health-dot health-dot--" + (status.configured ? "ok" : "off")} />
          <span>SMTP</span>
          <em>{status.configured ? status.host + ":" + status.port : "not configured"}</em>
        </li>
        {status.configured && (
          <>
            <li>
              <span className="health-dot health-dot--ok" />
              <span>Sends from</span>
              <em>{status.user}</em>
            </li>
            <li>
              <span className={"health-dot health-dot--" + (status.admin ? "ok" : "warn")} />
              <span>Order alerts to</span>
              <em>{status.admin || "public email (set ADMIN_EMAIL)"}</em>
            </li>
          </>
        )}
      </ul>
      <p className="studio-muted">
        Customers get emails when they order, pay, and when you confirm, ship, deliver, cancel or
        refund. You get new orders, paid orders, payment problems and enquiries. Set SMTP_HOST,
        SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM and ADMIN_EMAIL in hPanel → Environment
        variables, then redeploy.
      </p>
      <form action={action}>
        <button className="studio-button" disabled={pending || !status.configured}>
          {pending ? "Sending…" : "Send test email"}
        </button>
        <Result state={state} />
      </form>
    </section>
  );
}
