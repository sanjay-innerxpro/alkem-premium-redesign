"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db, writable } from "@/lib/db";
import { GatewayError } from "@/lib/payments";
import { changeStatus, refundOrder, syncOrder } from "@/lib/orders";
import { rupeesToPaise } from "@/lib/shop-core";
import type { ActionState } from "./actions";

const orderId = (form: FormData) => {
  const id = String(form.get("id") || "");
  return /^NP\d{6}[A-Z0-9]{6}$/.test(id) ? id : "";
};
const text = (form: FormData, key: string, max: number) =>
  String(form.get(key) || "")
    .trim()
    .slice(0, max);
async function audit(adminId: string, action: string, target: string) {
  await db().execute(
    "INSERT INTO audit_log(admin_id,action,target) VALUES (?,?,?)",
    [adminId, action, target],
  );
}
const failure = (e: unknown, fallback: string): ActionState => ({
  error: e instanceof GatewayError ? e.message : fallback,
});

export async function updateOrder(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();
  writable();
  const id = orderId(form);
  const action = String(form.get("action") || "");
  if (!id) return { error: "Invalid order." };
  try {
    if (action === "sync") await syncOrder(id);
    else await changeStatus(id, action, admin.email, text(form, "note", 300));
    await audit(admin.id, "order." + action, id);
  } catch (e) {
    return failure(e, "Unable to update the order. Try again.");
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin/orders/" + id);
  return { success: action === "sync" ? "Payment status refreshed." : "Order updated." };
}

export async function refund(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();
  writable();
  const id = orderId(form);
  const amount = Number(form.get("amount"));
  const reason = text(form, "reason", 200);
  if (!id) return { error: "Invalid order." };
  if (!Number.isFinite(amount) || amount <= 0)
    return { error: "Enter the amount to refund in rupees." };
  if (reason.length < 3) return { error: "Write a short reason for the refund." };
  if (form.get("confirm") !== "on")
    return { error: "Tick the confirmation box to send the refund." };
  try {
    const r = await refundOrder(id, rupeesToPaise(amount), reason, admin);
    await audit(admin.id, "order.refund", id + " ₹" + amount);
    revalidatePath("/admin/orders/" + id);
    return {
      success: r.manual
        ? "Cash refund recorded."
        : "Refund sent to the gateway. Its status updates automatically; use Refresh payment to check now.",
    };
  } catch (e) {
    revalidatePath("/admin/orders/" + id);
    return failure(e, "The refund could not be started. Nothing was refunded.");
  }
}
