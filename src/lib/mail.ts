import nodemailer, { type Transporter } from "nodemailer";
import { after } from "next/server";
import { getSettingsOrDefault } from "./content";
import { orderById, type Order } from "./orders";
import { formatINR } from "./shop-core";
// Email notifications over SMTP (Hostinger mailbox). Settings come only from environment
// variables. Sending happens after the response, with timeouts, and a failure is logged and
// never affects the order or enquiry it is about.

export function mailConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  return {
    host,
    port,
    user,
    pass,
    from: process.env.MAIL_FROM?.trim() || user,
    admin: process.env.ADMIN_EMAIL?.trim() || "",
  };
}
/** For the admin page: what is configured, never the password. */
export const mailStatus = () => {
  const c = mailConfig();
  return c
    ? { configured: true, host: c.host, port: c.port, user: c.user, admin: c.admin }
    : { configured: false };
};

const cache = globalThis as unknown as { npMailer?: Transporter; npMailerKey?: string };
function transporter() {
  const c = mailConfig();
  if (!c) return null;
  const key = [c.host, c.port, c.user, c.pass].join("|");
  if (!cache.npMailer || cache.npMailerKey !== key) {
    cache.npMailer = nodemailer.createTransport({
      host: c.host,
      port: c.port,
      secure: c.port === 465, // 465 = TLS from the start; 587 upgrades with STARTTLS
      requireTLS: c.port !== 465,
      auth: { user: c.user, pass: c.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    cache.npMailerKey = key;
  }
  return cache.npMailer;
}

const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!,
  );
// Header values never carry line breaks (no header injection).
const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ").trim().slice(0, 200);
const isEmail = (v: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);

type Mail = { to: string; subject: string; html: string; text: string; replyTo?: string };
/** Sends one email; resolves to an error message or "" (sent). Never throws. */
export async function sendMail(m: Mail) {
  const c = mailConfig();
  const t = transporter();
  if (!c || !t) return "Email is not configured (SMTP settings missing).";
  if (!isEmail(m.to)) return "Invalid recipient address.";
  try {
    await t.sendMail({
      from: c.from,
      to: m.to,
      subject: oneLine(m.subject),
      html: m.html,
      text: m.text,
      ...(m.replyTo && isEmail(m.replyTo) ? { replyTo: m.replyTo } : {}),
    });
    return "";
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("Email to", m.to, "failed:", message);
    return message.replace(c.pass, "***").slice(0, 300);
  }
}

/** Runs the work after the current response (or straight away outside a request). */
function later(work: () => Promise<unknown>) {
  const run = () => work().catch((e) => console.error("Notification failed:", e));
  try {
    after(run);
  } catch {
    void run();
  }
}

// ---------- Templates ----------
async function brand() {
  const s = await getSettingsOrDefault();
  const base = new URL(process.env.APP_URL || "http://localhost:3000").origin;
  return {
    name: s.brand,
    full: [s.brand, s.tagline].filter(Boolean).join(" "),
    logo: base + (s.wordmarkUrl || s.logoUrl || "/brand/logo-wordmark.png"),
    base,
    phone: s.contactPhone,
    email: s.contactEmail,
  };
}
type Brand = Awaited<ReturnType<typeof brand>>;

function layout(b: Brand, heading: string, intro: string, body: string, cta?: [string, string]) {
  const button = cta
    ? `<p style="margin:24px 0 8px"><a href="${esc(cta[1])}" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#2b2c73;color:#ffffff;font-weight:700;text-decoration:none">${esc(cta[0])}</a></p>`
    : "";
  const contact = [b.phone && esc(b.phone), b.email && esc(b.email)].filter(Boolean).join(" · ");
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Segoe UI,Arial,sans-serif;color:#1b2a3a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fb;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e6eaf3">
<tr><td style="padding:20px 28px;border-bottom:4px solid #38a9d0"><img src="${esc(b.logo)}" alt="${esc(b.name)}" height="52" style="display:block;height:52px"></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 10px;font-size:22px;color:#2b2c73">${esc(heading)}</h1>
<p style="margin:0 0 18px;font-size:15px;line-height:1.6">${intro}</p>
${body}${button}
</td></tr>
<tr><td style="padding:18px 28px;background:#0b0d36;color:#b9c3e6;font-size:12px;line-height:1.6">${esc(b.full)}${contact ? "<br>" + contact : ""}<br><a href="${esc(b.base)}" style="color:#7fd3f0">${esc(b.base.replace(/^https?:\/\//, ""))}</a></td></tr>
</table></td></tr></table></body></html>`;
}

function orderTable(o: Order) {
  const unit = o.unitLabel ? " " + o.unitLabel : "";
  const row = (k: string, v: string, strong = false) =>
    `<tr><td style="padding:7px 0;color:#637083">${esc(k)}</td><td align="right" style="padding:7px 0;${strong ? "font-weight:800;color:#2b2c73;font-size:16px" : ""}">${esc(v)}</td></tr>`;
  const method =
    o.paymentMethod === "cod" ? "Cash on delivery" : o.paymentMethod === "cashfree" ? "Online (Cashfree)" : "Online (Razorpay)";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-top:1px solid #e6eaf3;border-bottom:1px solid #e6eaf3;margin:6px 0 14px">
${row("Order", o.id)}
${row("Product", o.productTitle)}
${row("Quantity", o.quantity + unit + " × " + formatINR(o.unitPaise))}
${row("Subtotal", formatINR(o.subtotalPaise))}
${row(`GST (${o.gstRate}%)`, formatINR(o.gstPaise))}
${row("Delivery", o.shippingPaise ? formatINR(o.shippingPaise) : "Free")}
${row("Total", formatINR(o.totalPaise), true)}
${row("Payment", method)}
</table>
<p style="margin:0;font-size:14px;line-height:1.6;color:#3d4b5c"><strong>Delivering to</strong><br>${esc(o.customerName)}<br>${esc(o.address)}<br>${esc(o.city)}, ${esc(o.state)} – ${esc(o.pincode)}<br>+91 ${esc(o.phone)}</p>`;
}
const textSummary = (o: Order) =>
  `Order ${o.id}\n${o.productTitle} — ${o.quantity} ${o.unitLabel} × ${formatINR(o.unitPaise)}\nTotal ${formatINR(o.totalPaise)} (incl. GST ${o.gstRate}%)\nDelivering to: ${o.customerName}, ${o.address}, ${o.city}, ${o.state} ${o.pincode}`;

async function adminTo() {
  const c = mailConfig();
  if (c?.admin && isEmail(c.admin)) return c.admin;
  const s = await getSettingsOrDefault();
  return isEmail(s.contactEmail) ? s.contactEmail : "";
}

// ---------- Notifications ----------
export type OrderNotice =
  | { kind: "placed"; token: string }
  | { kind: "paid" }
  | { kind: "payment_failed" }
  | { kind: "status"; status: "confirmed" | "shipped" | "delivered" | "cancelled"; note: string }
  | { kind: "refund"; amountPaise: number; stage: "started" | "completed" | "manual" }
  | { kind: "alert"; message: string };

export function notifyOrder(orderId: string, notice: OrderNotice) {
  if (!mailConfig()) return;
  later(async () => {
    const [o, b] = await Promise.all([orderById(orderId), brand()]);
    if (!o) return;
    const admin = await adminTo();
    const adminLink = b.base + "/admin/orders/" + o.id;
    const customer: Mail[] = [];
    const staff: Mail[] = [];
    const toCustomer = (subject: string, heading: string, intro: string, cta?: [string, string]) =>
      customer.push({
        to: o.email,
        subject: `${subject} – ${b.name}`,
        html: layout(b, heading, intro, orderTable(o), cta),
        text: `${heading}\n\n${intro.replace(/<[^>]+>/g, "")}\n\n${textSummary(o)}${cta ? "\n\n" + cta[0] + ": " + cta[1] : ""}`,
      });
    const toAdmin = (subject: string, intro: string) =>
      admin &&
      staff.push({
        to: admin,
        subject,
        replyTo: o.email,
        html: layout(b, subject, intro, orderTable(o) + `<p style="font-size:14px">Customer: ${esc(o.email)}</p>`, ["Open in admin", adminLink]),
        text: `${subject}\n\n${intro.replace(/<[^>]+>/g, "")}\n\n${textSummary(o)}\nCustomer: ${o.email}\n\n${adminLink}`,
      });

    switch (notice.kind) {
      case "placed": {
        const link = b.base + "/orders/" + o.id + "?t=" + encodeURIComponent(notice.token);
        if (o.paymentMethod === "cod") {
          toCustomer(
            `Order ${o.id} placed`,
            "Thank you for your order",
            `Hi ${esc(o.customerName)}, we have received your order and will call you to confirm it. You pay ${esc(formatINR(o.totalPaise))} in cash on delivery.${o.rxRequired && !o.hasPrescription ? " Please keep the doctor's prescription ready; we will ask for it when we call." : ""}`,
            ["View your order", link],
          );
          toAdmin(
            `New order ${o.id} – ${formatINR(o.totalPaise)} (cash on delivery)`,
            `A new cash-on-delivery order is waiting for confirmation.${o.rxRequired ? (o.hasPrescription ? " Prescription uploaded." : " <strong>No prescription uploaded</strong> — ask the customer.") : ""}`,
          );
        } else
          toCustomer(
            `Complete your payment – order ${o.id}`,
            "Your order is saved",
            `Hi ${esc(o.customerName)}, complete the online payment of ${esc(formatINR(o.totalPaise))} to confirm your order. Keep this email: its link is how you see your order.`,
            ["View order & pay", link],
          );
        break;
      }
      case "paid":
        toCustomer(
          `Payment received – order ${o.id}`,
          "Payment received",
          `Hi ${esc(o.customerName)}, we have received your payment of ${esc(formatINR(o.totalPaise))}. We will confirm and dispatch your order soon. Use the link in your order email to track it.`,
        );
        toAdmin(
          `Paid order ${o.id} – ${formatINR(o.totalPaise)}`,
          `Online payment received. The order is ready to confirm.${o.rxRequired && !o.hasPrescription ? " <strong>No prescription uploaded</strong> — ask the customer." : ""}`,
        );
        break;
      case "payment_failed":
        toCustomer(
          `Payment not completed – order ${o.id}`,
          "Your payment was not completed",
          `Hi ${esc(o.customerName)}, the online payment for your order did not go through. You can try again from the link in your order email. If money was deducted, your bank or the payment gateway returns it automatically.`,
        );
        break;
      case "status": {
        const words = {
          confirmed: ["confirmed", "Your order is confirmed", "We are preparing it for dispatch."],
          shipped: ["has shipped", "Your order is on its way", "It has been handed to our delivery partner."],
          delivered: ["delivered", "Your order was delivered", "Thank you for choosing us."],
          cancelled: ["cancelled", "Your order was cancelled", "If you paid online, any refund is sent to your original payment method."],
        }[notice.status];
        toCustomer(
          `Order ${o.id} ${words[0]}`,
          words[1],
          `Hi ${esc(o.customerName)}, ${esc(words[2])}${notice.note ? `<br><br><strong>Note from us:</strong> ${esc(notice.note)}` : ""}`,
        );
        break;
      }
      case "refund": {
        const amount = esc(formatINR(notice.amountPaise));
        const text = {
          started: `we have started a refund of ${amount} to your original payment method. It usually reaches you within 5–7 working days, depending on your bank.`,
          completed: `your refund of ${amount} has been completed by the payment gateway.`,
          manual: `we have recorded a refund of ${amount} for your order.`,
        }[notice.stage];
        toCustomer(
          `Refund of ${formatINR(notice.amountPaise)} – order ${o.id}`,
          notice.stage === "completed" ? "Refund completed" : "Refund started",
          `Hi ${esc(o.customerName)}, ${text}`,
        );
        break;
      }
      case "alert":
        toAdmin(`Action needed: order ${o.id}`, esc(notice.message));
        break;
    }
    for (const m of [...staff, ...customer]) await sendMail(m);
  });
}

export function notifyEnquiry(e: { name: string; email: string; subject: string; message: string }) {
  if (!mailConfig()) return;
  later(async () => {
    const [b, admin] = await Promise.all([brand(), adminTo()]);
    if (!admin) return;
    await sendMail({
      to: admin,
      replyTo: e.email,
      subject: `New enquiry: ${e.subject}`,
      html: layout(
        b,
        "New website enquiry",
        `From <strong>${esc(e.name)}</strong> (${esc(e.email)}). Reply to this email to answer them.`,
        `<p style="margin:0 0 6px;font-weight:700">${esc(e.subject)}</p><p style="margin:0;white-space:pre-wrap;font-size:14px;line-height:1.6">${esc(e.message)}</p>`,
        ["Open enquiries", b.base + "/admin/enquiries"],
      ),
      text: `New enquiry from ${e.name} <${e.email}>\n\n${e.subject}\n\n${e.message}`,
    });
  });
}

/** Admin "Send test email": sends straight away and reports the SMTP result. */
export async function sendTestEmail(to: string) {
  const b = await brand();
  return sendMail({
    to,
    subject: `Test email from ${b.name}`,
    html: layout(b, "Email is working", "This test was sent from Content Studio. Order and enquiry notifications will arrive like this.", ""),
    text: "Email is working. Order and enquiry notifications will arrive like this.",
  });
}

/** Password reset link for a customer account (valid for one hour). */
export function notifyPasswordReset(x: { token: string; name: string; email: string }) {
  if (!mailConfig()) return;
  later(async () => {
    const b = await brand();
    const link = b.base + "/account/reset?token=" + x.token;
    await sendMail({
      to: x.email,
      subject: `Reset your ${b.name} password`,
      html: layout(
        b,
        "Reset your password",
        `Hi ${esc(x.name)}, use the button below to choose a new password. The link works for one hour. If you did not ask for this, you can ignore this email.`,
        "",
        ["Choose a new password", link],
      ),
      text: `Hi ${x.name}, choose a new password here (valid for one hour): ${link}\nIf you did not ask for this, ignore this email.`,
    });
  });
}
