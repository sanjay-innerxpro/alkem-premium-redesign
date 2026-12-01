"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { useI18n } from "./i18n-provider";
import { fill, shopDictionaries } from "@/lib/shop-i18n";
import type { Gateway } from "@/lib/shop-core";

type CashfreeSdk = (opts: { mode: string }) => {
  checkout: (o: { paymentSessionId: string; redirectTarget: string }) => unknown;
};
const SDK = "https://sdk.cashfree.com/js/v3/cashfree.js";
function loadCashfree() {
  return new Promise<CashfreeSdk>((resolve, reject) => {
    const w = window as unknown as { Cashfree?: CashfreeSdk };
    if (w.Cashfree) return resolve(w.Cashfree);
    const script = document.createElement("script");
    script.src = SDK;
    script.async = true;
    script.onload = () => (w.Cashfree ? resolve(w.Cashfree) : reject(new Error()));
    script.onerror = () => reject(new Error());
    document.head.appendChild(script);
  });
}
const razorpayHost = (url: string) => {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      /(^|\.)(rzp\.io|razorpay\.com)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
};

// Starts the online payment for this order: the server creates a gateway order for the
// exact total, then the buyer is sent to the gateway's own secure page.
export function PayButton({
  orderId,
  token,
  gateways,
  current,
  amount,
  autoStart,
}: {
  orderId: string;
  token: string;
  gateways: Gateway[];
  current: Gateway;
  amount: string;
  autoStart: boolean;
}) {
  const { lang } = useI18n();
  const s = shopDictionaries[lang];
  const [gateway, setGateway] = useState<Gateway>(
    gateways.includes(current) ? current : gateways[0],
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  const pay = useCallback(
    async (via: Gateway) => {
      setPending(true);
      setError("");
      try {
        const res = await fetch("/api/orders/" + orderId + "/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ t: token, gateway: via }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error);
        if (data.gateway === "razorpay" && razorpayHost(data.url)) {
          window.location.assign(data.url);
          return;
        }
        if (data.gateway === "cashfree" && typeof data.sessionId === "string") {
          const Cashfree = await loadCashfree();
          Cashfree({ mode: data.mode === "production" ? "production" : "sandbox" }).checkout({
            paymentSessionId: data.sessionId,
            redirectTarget: "_self",
          });
          return;
        }
        throw new Error();
      } catch (e) {
        setError(e instanceof Error && e.message ? e.message : s.order_failed);
        setPending(false);
      }
    },
    [orderId, token, s.order_failed],
  );

  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    // Clean the URL so a refresh does not start another payment.
    const url = new URL(window.location.href);
    url.searchParams.delete("pay");
    window.history.replaceState(null, "", url);
    void pay(gateway);
  }, [autoStart, gateway, pay]);

  return (
    <div className="np-paybox">
      {gateways.length > 1 && (
        <div className="np-pay-options" role="radiogroup">
          {gateways.map((g) => (
            <label key={g} className={"np-pay-option" + (gateway === g ? " is-active" : "")}>
              <input
                type="radio"
                name="gateway"
                value={g}
                checked={gateway === g}
                onChange={() => setGateway(g)}
              />
              <span>
                <strong>{g === "cashfree" ? s.pay_cashfree : s.pay_razorpay}</strong>
                <small>{s.pay_online_text}</small>
              </span>
            </label>
          ))}
        </div>
      )}
      <button
        type="button"
        className="np-btn np-btn--primary"
        disabled={pending}
        onClick={() => pay(gateway)}
      >
        {pending ? s.opening : fill(s.pay_now, { amount })}
        <Icon name="arrow" size={18} />
      </button>
      <p role="status" className="np-form__error">
        {error}
      </p>
    </div>
  );
}
