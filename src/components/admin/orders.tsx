"use client";
import { useActionState, useState } from "react";
import { refund, updateOrder } from "@/app/admin/order-actions";
import type { Order } from "@/lib/orders";

function Result({ state }: { state: { error?: string; success?: string } }) {
  return (
    <div role="status">
      {state.error && <p className="error-message">{state.error}</p>}
      {state.success && <p className="success-message">{state.success}</p>}
    </div>
  );
}

// Buttons offered for an order's current state; the server re-checks every transition.
function actionsFor(o: Order): [string, string][] {
  const settled = ["paid", "cod_pending", "cod_collected", "partially_refunded"].includes(
    o.paymentStatus,
  );
  const out: [string, string][] = [];
  if (o.status === "new" && settled) out.push(["confirm", "Confirm order"]);
  if (["new", "confirmed"].includes(o.status) && settled) out.push(["ship", "Mark shipped"]);
  if (o.status === "shipped") out.push(["deliver", "Mark delivered"]);
  if (o.paymentMethod === "cod" && o.paymentStatus === "cod_pending" && o.status !== "cancelled")
    out.push(["cod_collected", "Cash collected"]);
  if (["new", "confirmed"].includes(o.status)) out.push(["cancel", "Cancel order"]);
  return out;
}

export function OrderActions({ order }: { order: Order }) {
  const [state, action, pending] = useActionState(updateOrder, {});
  const buttons = actionsFor(order);
  return (
    <form action={action} className="order-actions">
      <input type="hidden" name="id" value={order.id} />
      <label className="field">
        Note (optional, e.g. courier and tracking number)
        <input name="note" maxLength={300} />
      </label>
      <div className="order-actions__buttons">
        {buttons.map(([value, label]) => (
          <button
            key={value}
            name="action"
            value={value}
            disabled={pending}
            className={value === "cancel" ? "danger-button" : "studio-button"}
          >
            {label}
          </button>
        ))}
        <button name="action" value="note" disabled={pending} className="studio-secondary">
          Add note
        </button>
        {order.paymentMethod !== "cod" && (
          <button name="action" value="sync" disabled={pending} className="studio-secondary">
            Refresh payment
          </button>
        )}
      </div>
      <Result state={state} />
    </form>
  );
}

export function RefundForm({ order }: { order: Order }) {
  const [state, action, pending] = useActionState(refund, {});
  const [open, setOpen] = useState(false);
  const left = (order.totalPaise - order.refundedPaise) / 100;
  if (
    !["paid", "partially_refunded", "cod_collected"].includes(order.paymentStatus) ||
    left <= 0
  )
    return null;
  const online = order.paymentMethod !== "cod";
  return (
    <div className="refund-box">
      <button type="button" className="studio-secondary" onClick={() => setOpen(!open)}>
        {online ? "Refund payment" : "Record cash refund"}
      </button>
      {open && (
        <form action={action}>
          <input type="hidden" name="id" value={order.id} />
          <div className="form-row">
            <label className="field">
              Amount (₹, up to {left})
              <input
                name="amount"
                type="number"
                min={1}
                max={left}
                step="0.01"
                defaultValue={left}
                required
              />
            </label>
            <label className="field">
              Reason
              <input name="reason" minLength={3} maxLength={200} required />
            </label>
          </div>
          <label className="toggle-field">
            <input type="checkbox" name="confirm" required />
            <span>
              <strong>
                {online
                  ? "Send this refund to the customer's original payment method"
                  : "I have returned this cash to the customer"}
              </strong>
              <small>
                {online
                  ? "The gateway returns the money; this cannot be undone."
                  : "Records the refund only; no money moves through the website."}
              </small>
            </span>
          </label>
          <button className="danger-button" disabled={pending}>
            {pending ? "Refunding…" : "Confirm refund"}
          </button>
          <Result state={state} />
        </form>
      )}
    </div>
  );
}
