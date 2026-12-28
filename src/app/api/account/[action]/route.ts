import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isDemo } from "@/lib/db";
import { clientKey, rateLimit, sameOrigin } from "@/lib/security";
import {
  AccountError,
  createCustomerSession,
  createPasswordReset,
  CUSTOMER_COOKIE,
  customerCookieOptions,
  endCustomerSession,
  registerCustomer,
  resetPassword,
  verifyCustomer,
} from "@/lib/customers";
import { forgotSchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation";
import { notifyPasswordReset } from "@/lib/mail";
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const tooMany = () => fail("Too many attempts. Please wait a few minutes and try again.", 429);

// Customer sign-up, login, logout and password reset (JSON from the account pages).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  if (!sameOrigin(request)) return fail("Invalid origin.", 403);
  if (isDemo()) return fail("Accounts are disabled in this preview.", 503);
  const { action } = await params;
  const ip = clientKey(request);
  const jar = await cookies();
  if (action === "logout") {
    await endCustomerSession(jar.get(CUSTOMER_COOKIE)?.value).catch(() => {});
    jar.delete(CUSTOMER_COOKIE);
    return NextResponse.json({ ok: true });
  }
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 4000) return fail("Invalid request.");
    body = JSON.parse(raw);
  } catch {
    return fail("Invalid request.");
  }
  const signIn = async (customerId: string) => {
    jar.set(CUSTOMER_COOKIE, await createCustomerSession(customerId), customerCookieOptions());
  };
  try {
    switch (action) {
      case "register": {
        const r = registerSchema.safeParse(body);
        if (!r.success) return fail(r.error.issues[0].message);
        if (!(await rateLimit("register-ip:" + ip, 10, 3600))) return tooMany();
        await signIn(await registerCustomer(r.data));
        return NextResponse.json({ ok: true }, { status: 201 });
      }
      case "login": {
        const r = loginSchema.safeParse(body);
        if (!r.success) return fail(r.error.issues[0].message);
        if (
          !(await rateLimit("customer-login-ip:" + ip, 20, 900)) ||
          !(await rateLimit("customer-login:" + r.data.email, 8, 900))
        )
          return tooMany();
        const id = await verifyCustomer(r.data.email, r.data.password);
        if (!id) return fail("Incorrect email or password.", 401);
        await signIn(id);
        return NextResponse.json({ ok: true });
      }
      case "forgot": {
        const r = forgotSchema.safeParse(body);
        if (!r.success) return fail(r.error.issues[0].message);
        if (
          !(await rateLimit("forgot-ip:" + ip, 10, 3600)) ||
          !(await rateLimit("forgot:" + r.data.email, 3, 3600))
        )
          return tooMany();
        const reset = await createPasswordReset(r.data.email);
        if (reset) notifyPasswordReset(reset);
        // Same answer whether or not the email has an account.
        return NextResponse.json({ ok: true });
      }
      case "reset": {
        const r = resetSchema.safeParse(body);
        if (!r.success) return fail(r.error.issues[0].message);
        if (!(await rateLimit("reset-ip:" + ip, 10, 3600))) return tooMany();
        await signIn(await resetPassword(r.data.token, r.data.password));
        return NextResponse.json({ ok: true });
      }
      default:
        return fail("Not found.", 404);
    }
  } catch (e) {
    if (e instanceof AccountError) return fail(e.message);
    return fail("Something went wrong. Please try again later.", 503);
  }
}
