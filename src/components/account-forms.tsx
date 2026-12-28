"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "./icons";
import { useI18n } from "./i18n-provider";
import { shopDictionaries } from "@/lib/shop-i18n";

/** Only same-site paths are followed after login (no open redirects). */
export const safeNext = (next: string | undefined) =>
  next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : "/account";

async function post(action: string, body: unknown) {
  const res = await fetch("/api/account/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
}
function useSubmit() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = async (work: () => Promise<void>) => {
    setPending(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setPending(false);
    }
  };
  return { pending, error, run };
}

export function AuthForm({ mode: initial, next }: { mode: "login" | "register"; next?: string }) {
  const { lang } = useI18n();
  const s = shopDictionaries[lang];
  const [mode, setMode] = useState(initial);
  const { pending, error, run } = useSubmit();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => {
      await post(mode, data);
      window.location.assign(safeNext(next));
    });
  };
  return (
    <div className="np-card np-auth">
      <div className="np-auth__tabs" role="tablist">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={mode === m ? "is-active" : ""}
            onClick={() => setMode(m)}
          >
            {m === "login" ? s.login : s.signup}
          </button>
        ))}
      </div>
      <h2 className="np-h3">{mode === "login" ? s.login_title : s.signup_title}</h2>
      <p className="np-auth__lead">{mode === "login" ? s.login_text : s.signup_text}</p>
      <form className="np-form" onSubmit={submit} key={mode}>
        {mode === "register" && (
          <div className="np-form__row">
            <label>
              {s.f_name}
              <input name="name" autoComplete="name" minLength={2} maxLength={100} required />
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
              />
            </label>
          </div>
        )}
        <label>
          {s.f_email}
          <input name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        <label>
          {mode === "login" ? s.f_password : s.f_new_password}
          <input
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "login" ? 1 : 8}
            maxLength={200}
            required
          />
        </label>
        {mode === "login" && (
          <Link className="np-auth__link" href="/account/forgot">
            {s.forgot}
          </Link>
        )}
        <button className="np-btn np-btn--primary" disabled={pending}>
          {pending ? s.please_wait : mode === "login" ? s.login : s.signup}
          <Icon name="arrow" size={18} />
        </button>
        <p role="status" className="np-form__error">
          {error}
        </p>
      </form>
      <p className="np-auth__switch">
        {mode === "login" ? s.no_account : s.have_account}{" "}
        <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? s.signup : s.login}
        </button>
      </p>
      <p className="np-auth__admin">
        <Icon name="shield" size={14} /> <Link href="/admin/login">{s.admin_login} →</Link>
      </p>
    </div>
  );
}

export function ForgotForm() {
  const { lang } = useI18n();
  const s = shopDictionaries[lang];
  const [sent, setSent] = useState(false);
  const { pending, error, run } = useSubmit();
  return (
    <div className="np-card np-auth">
      <h2 className="np-h3">{s.forgot_title}</h2>
      <p className="np-auth__lead">{s.forgot_text}</p>
      {sent ? (
        <p className="np-form__ok">{s.link_sent}</p>
      ) : (
        <form
          className="np-form"
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            void run(async () => {
              await post("forgot", data);
              setSent(true);
            });
          }}
        >
          <label>
            {s.f_email}
            <input name="email" type="email" autoComplete="email" maxLength={254} required />
          </label>
          <button className="np-btn np-btn--primary" disabled={pending}>
            {pending ? s.please_wait : s.send_link}
          </button>
          <p role="status" className="np-form__error">
            {error}
          </p>
        </form>
      )}
      <p className="np-auth__switch">
        <Link href="/account/login">← {s.login}</Link>
      </p>
    </div>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { lang } = useI18n();
  const s = shopDictionaries[lang];
  const { pending, error, run } = useSubmit();
  return (
    <div className="np-card np-auth">
      <h2 className="np-h3">{s.reset_title}</h2>
      <form
        className="np-form"
        onSubmit={(e) => {
          e.preventDefault();
          const password = String(new FormData(e.currentTarget).get("password") || "");
          void run(async () => {
            await post("reset", { token, password });
            window.location.assign("/account");
          });
        }}
      >
        <label>
          {s.f_new_password}
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={200}
            required
          />
        </label>
        <button className="np-btn np-btn--primary" disabled={pending}>
          {pending ? s.please_wait : s.reset_btn}
        </button>
        <p role="status" className="np-form__error">
          {error}
        </p>
      </form>
    </div>
  );
}

export function LogoutButton({ className = "np-btn np-btn--ghost-dark" }: { className?: string }) {
  const { lang } = useI18n();
  const s = shopDictionaries[lang];
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await fetch("/api/account/logout", { method: "POST" }).catch(() => {});
        window.location.assign("/");
      }}
    >
      {s.logout}
    </button>
  );
}
