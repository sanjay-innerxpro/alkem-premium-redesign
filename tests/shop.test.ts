import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  availableMethods,
  normalizePhone,
  parsePriceText,
  parseQuantity,
  quote,
  sniffPrescription,
} from "../src/lib/shop-core";
import { orderSchema, contentSchema, settingsSchema } from "../src/lib/validation";
import { defaultContent, defaultSettings } from "../src/lib/defaults";
import {
  cashfreeSignatureOk,
  isRazorpayUrl,
  razorpaySignatureOk,
} from "../src/lib/payments";

const shop = { shippingFee: 0, freeShippingAbove: 0 };

test("totals are computed in whole paise: price × quantity + GST + delivery", () => {
  const q = quote(70, 5, 300, shop);
  assert.equal(q.subtotalPaise, 21_000_00);
  assert.equal(q.gstPaise, 1_050_00);
  assert.equal(q.totalPaise, 22_050_00);
  // Fractional prices round per unit, GST rounds once on the subtotal.
  const r = quote(12.35, 12, 3, { shippingFee: 49.5, freeShippingAbove: 0 });
  assert.equal(r.subtotalPaise, 3705);
  assert.equal(r.gstPaise, 445);
  assert.equal(r.totalPaise, 3705 + 445 + 4950);
});

test("free delivery applies from the threshold, incl. GST", () => {
  const settings = { shippingFee: 100, freeShippingAbove: 1050 };
  assert.equal(quote(100, 5, 10, settings).shippingPaise, 0);
  assert.equal(quote(100, 5, 9, settings).shippingPaise, 10000);
});

test("payment methods need both the setting and server keys", () => {
  const s = {
    ...defaultSettings.shop,
    onlineEnabled: true,
  };
  assert.deepEqual(availableMethods(s, { cashfree: false, razorpay: true }), [
    "cod",
    "razorpay",
  ]);
  assert.deepEqual(
    availableMethods({ ...s, onlineEnabled: false }, { cashfree: true, razorpay: true }),
    ["cod"],
  );
  assert.deepEqual(
    availableMethods({ ...s, codEnabled: false, razorpayEnabled: false }, {
      cashfree: true,
      razorpay: true,
    }),
    ["cashfree"],
  );
});

test("Indian mobile numbers are normalised to 10 digits", () => {
  assert.equal(normalizePhone("+91 99354 03144"), "9935403144");
  assert.equal(normalizePhone("09935403144"), "9935403144");
  assert.equal(normalizePhone("919935403144"), "9935403144");
  assert.equal(normalizePhone("9123456789"), "9123456789");
  assert.equal(normalizePhone("12345"), "");
  assert.equal(normalizePhone("5935403144"), "");
});

test("the checkout form never accepts prices and validates every field", () => {
  const good = {
    product: "product-0",
    quantity: "300",
    name: "Asha Verma",
    phone: "+91 99354 03144",
    email: "asha@example.com",
    address: "12 Station Road, Civil Lines",
    city: "Lucknow",
    state: "Uttar Pradesh",
    pincode: "226001",
    method: "cod",
    consent: "on",
    total: "1",
    unitPrice: "0.01",
  };
  const r = orderSchema.safeParse(good);
  assert.ok(r.success);
  assert.equal(r.data.phone, "9935403144");
  assert.equal("total" in r.data, false);
  assert.equal("unitPrice" in r.data, false);
  for (const [k, v] of [
    ["pincode", "026001"],
    ["state", "Atlantis"],
    ["method", "bitcoin"],
    ["quantity", "-5"],
    ["quantity", "2.5"],
    ["consent", ""],
  ])
    assert.equal(orderSchema.safeParse({ ...good, [k]: v }).success, false, k);
});

test("prescriptions are recognised by content, not by name", () => {
  assert.equal(sniffPrescription(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.mime, "image/jpeg");
  assert.equal(
    sniffPrescription(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime,
    "image/png",
  );
  assert.equal(sniffPrescription(Buffer.from("%PDF-1.7"))?.mime, "application/pdf");
  assert.equal(sniffPrescription(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(sniffPrescription(Buffer.from("<html><script>")), null);
});

test("Cashfree webhooks: base64 HMAC of timestamp + raw body, constant-time check", () => {
  const body = '{"data":{"order":{"order_id":"NP261201ABCDEFP1"}}}';
  const ts = "1764576000000";
  const sig = createHmac("sha256", "secret").update(ts + body).digest("base64");
  assert.ok(cashfreeSignatureOk(body, ts, sig, "secret"));
  assert.equal(cashfreeSignatureOk(body + " ", ts, sig, "secret"), false);
  assert.equal(cashfreeSignatureOk(body, "1", sig, "secret"), false);
  assert.equal(cashfreeSignatureOk(body, ts, sig, "other"), false);
  assert.equal(cashfreeSignatureOk(body, null, sig, "secret"), false);
  assert.equal(cashfreeSignatureOk(body, ts, sig, ""), false);
});

test("Razorpay webhooks: hex HMAC of the raw body with the webhook secret", () => {
  const body = '{"event":"payment_link.paid"}';
  const sig = createHmac("sha256", "whsec").update(body).digest("hex");
  assert.ok(razorpaySignatureOk(body, sig, "whsec"));
  assert.equal(razorpaySignatureOk(body, sig.toUpperCase(), "whsec"), false);
  assert.equal(razorpaySignatureOk(body, sig, ""), false);
  assert.equal(razorpaySignatureOk(body, null, "whsec"), false);
});

test("buyers are only ever sent to Razorpay's own HTTPS pages", () => {
  assert.ok(isRazorpayUrl("https://rzp.io/i/abc123"));
  assert.ok(isRazorpayUrl("https://pages.razorpay.com/pl_x"));
  assert.equal(isRazorpayUrl("http://rzp.io/i/abc"), false);
  assert.equal(isRazorpayUrl("https://rzp.io.evil.com/x"), false);
  assert.equal(isRazorpayUrl("https://evilrazorpay.com/x"), false);
  assert.equal(isRazorpayUrl("javascript:alert(1)"), false);
});

test("seeded products get Buy Now fields from their price text", () => {
  assert.deepEqual(parsePriceText("₹70 per box"), { amount: 70, unit: "box" });
  assert.deepEqual(parsePriceText("₹22 per bottle"), { amount: 22, unit: "bottle" });
  assert.equal(parseQuantity("2,000 bottles"), 2000);
  assert.equal(parseQuantity(""), 1);
  const p = defaultContent.find((x) => x.id === "product-1")!;
  assert.equal(p.sellPrice, 380);
  assert.equal(p.minQty, 200);
  assert.equal(p.rxRequired, true);
  assert.equal(p.buyEnabled, true);
  const vitamins = defaultContent.find((x) => x.id === "product-6")!;
  assert.equal(vitamins.buyEnabled, false);
  assert.ok(contentSchema.safeParse({ ...p, rxRequired: true }).success);
  assert.equal(contentSchema.safeParse({ ...p, sellPrice: "1.005" }).success, false);
  assert.equal(contentSchema.safeParse({ ...p, minQty: "0" }).success, false);
});

test("shop settings validate and policy pages exist", () => {
  assert.ok(settingsSchema.safeParse(defaultSettings).success);
  assert.equal(
    settingsSchema.safeParse({
      ...defaultSettings,
      shop: { ...defaultSettings.shop, shippingFee: -1 },
    }).success,
    false,
  );
  for (const slug of ["terms", "refund-policy", "shipping-policy"])
    assert.ok(defaultContent.some((x) => x.collection === "pages" && x.slug === slug));
});

test("GST master: products charge the master rate, with their own rate as fallback", async () => {
  const { resolveGst } = await import("../src/lib/shop-core");
  const { gstRatesSchema } = await import("../src/lib/validation");
  const rates = [
    { id: "gst-5", name: "Medicines", rate: 5, hsn: "3004" },
    { id: "gst-18", name: "Standard", rate: 18, hsn: "" },
  ];
  assert.equal(resolveGst({ gstId: "gst-18", gstRate: 5 }, rates).gstRate, 18);
  assert.equal(resolveGst({ gstId: "gst-gone", gstRate: 12 }, rates).gstRate, 12);
  assert.equal(resolveGst({ gstId: "", gstRate: 5 }, rates).gstRate, 5);
  assert.ok(gstRatesSchema.safeParse(defaultSettings.gstRates).success);
  assert.ok(gstRatesSchema.safeParse(rates).success);
  for (const bad of [
    [],
    [{ ...rates[0], rate: 41 }],
    [{ ...rates[0], rate: 5.555 }],
    [{ ...rates[0], hsn: "30" }],
    [{ ...rates[0], name: "" }],
    [rates[0], { ...rates[1], id: "gst-5" }],
    [{ ...rates[0], id: "x; DROP" }],
  ])
    assert.equal(gstRatesSchema.safeParse(bad).success, false, JSON.stringify(bad));
  const p = defaultContent.find((x) => x.id === "product-1")!;
  assert.equal(p.gstId, "gst-5");
});

test("email stays off without SMTP settings and never throws", async () => {
  for (const k of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) delete process.env[k];
  const { mailConfig, mailStatus, sendMail } = await import("../src/lib/mail");
  assert.equal(mailConfig(), null);
  assert.deepEqual(mailStatus(), { configured: false });
  const r = await sendMail({ to: "a@example.com", subject: "x", html: "", text: "" });
  assert.match(r, /not configured/);
  process.env.SMTP_HOST = "smtp.example.com";
  process.env.SMTP_USER = "info@example.com";
  process.env.SMTP_PASS = "secret";
  assert.equal(mailConfig()?.port, 465);
  assert.equal(JSON.stringify(mailStatus()).includes("secret"), false);
  assert.match(await sendMail({ to: "not an email", subject: "x", html: "", text: "" }), /Invalid recipient/);
  for (const k of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) delete process.env[k];
});

test("customer accounts: input rules and safe redirects after login", async () => {
  const { registerSchema, loginSchema, resetSchema } = await import("../src/lib/validation");
  const { safeNext } = await import("../src/components/account-forms");
  const ok = registerSchema.safeParse({
    name: "Asha Verma",
    email: "Asha@Example.com",
    phone: "+91 99354 03144",
    password: "longenough",
  });
  assert.ok(ok.success);
  assert.equal(ok.data.email, "asha@example.com");
  assert.equal(ok.data.phone, "9935403144");
  assert.equal(registerSchema.safeParse({ ...ok.data, password: "short" }).success, false);
  assert.equal(registerSchema.safeParse({ ...ok.data, phone: "12345" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "x@y.in", password: "" }).success, false);
  assert.equal(resetSchema.safeParse({ token: "abc", password: "longenough" }).success, false);
  assert.equal(safeNext("/checkout?product=x"), "/checkout?product=x");
  for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", undefined])
    assert.equal(safeNext(bad), "/account", String(bad));
});
