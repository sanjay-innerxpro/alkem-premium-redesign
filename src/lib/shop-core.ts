// Shop rules shared by the checkout page (live summary) and the server (the only total that
// is ever charged). Pure functions: no database, no secrets, safe in the browser.
export type PaymentMethod = "cod" | "cashfree" | "razorpay";
export const onlineGateways = ["cashfree", "razorpay"] as const;
export type Gateway = (typeof onlineGateways)[number];
export const isGateway = (v: unknown): v is Gateway =>
  onlineGateways.includes(v as Gateway);

export type ShopSettings = {
  codEnabled: boolean;
  onlineEnabled: boolean;
  cashfreeEnabled: boolean;
  razorpayEnabled: boolean;
  /** Rupees per order; 0 = free delivery. */
  shippingFee: number;
  /** Order value (incl. GST, rupees) from which delivery is free; 0 = never. */
  freeShippingAbove: number;
  /** Largest cash-on-delivery order in rupees; 0 = no limit. */
  codLimit: number;
};

/** GST master: rates the admin manages; products point at one by id. */
export type GstRate = { id: string; name: string; rate: number; hsn: string };
/** A product's GST follows its master entry; the stored rate is the fallback. */
export function resolveGst<T extends { gstId?: string; gstRate: number }>(
  item: T,
  rates: GstRate[],
): T {
  const master = item.gstId ? rates.find((r) => r.id === item.gstId) : undefined;
  return master ? { ...item, gstRate: master.rate } : item;
}

// A single order may not exceed this, whatever the product settings say.
export const MAX_ORDER_PAISE = 5_00_000_00;
export const MAX_QUANTITY = 100_000;
export const MAX_PRESCRIPTION_BYTES = 5 * 1024 * 1024;

export const rupeesToPaise = (r: number) => Math.round(r * 100);
export const formatINR = (paise: number) =>
  "₹" +
  (paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });

export type Quote = {
  unitPaise: number;
  quantity: number;
  subtotalPaise: number;
  gstRate: number;
  gstPaise: number;
  shippingPaise: number;
  totalPaise: number;
};
export function quote(
  unitPrice: number,
  gstRate: number,
  quantity: number,
  shop: Pick<ShopSettings, "shippingFee" | "freeShippingAbove">,
): Quote {
  const unitPaise = rupeesToPaise(unitPrice);
  const subtotalPaise = unitPaise * quantity;
  const gstPaise = Math.round((subtotalPaise * gstRate) / 100);
  const free =
    shop.freeShippingAbove > 0 &&
    subtotalPaise + gstPaise >= rupeesToPaise(shop.freeShippingAbove);
  const shippingPaise = free ? 0 : rupeesToPaise(shop.shippingFee);
  return {
    unitPaise,
    quantity,
    subtotalPaise,
    gstRate,
    gstPaise,
    shippingPaise,
    totalPaise: subtotalPaise + gstPaise + shippingPaise,
  };
}

// Methods a buyer may choose: switched on in Website settings and, for gateways, with keys
// configured on the server.
export function availableMethods(
  shop: ShopSettings,
  configured: Record<Gateway, boolean>,
): PaymentMethod[] {
  const out: PaymentMethod[] = [];
  if (shop.codEnabled) out.push("cod");
  if (shop.onlineEnabled) {
    if (shop.cashfreeEnabled && configured.cashfree) out.push("cashfree");
    if (shop.razorpayEnabled && configured.razorpay) out.push("razorpay");
  }
  return out;
}

/** Indian mobile number as 10 digits, or "" when invalid. Accepts +91 / 0 prefixes. */
export function normalizePhone(input: string) {
  const digits = input.replace(/[\s()-]/g, "").replace(/^(\+91|0091|91(?=\d{10}$)|0)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}
export const isPincode = (v: string) => /^[1-9]\d{5}$/.test(v);

export const indianStates = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

/** File type from its first bytes (never from the name or the browser's claim). */
export function sniffPrescription(bytes: Uint8Array) {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return { mime: "image/jpeg", ext: "jpg" };
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return { mime: "image/png", ext: "png" };
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return { mime: "application/pdf", ext: "pdf" };
  return null;
}

// Buy Now needs a selling price; the shown price text stays the product's own wording.
export type Buyable = {
  sellPrice: number;
  gstRate: number;
  unitLabel: string;
  minQty: number;
  rxRequired: boolean;
  buyEnabled: boolean;
};
export const isBuyable = (x: Buyable) => x.buyEnabled && x.sellPrice > 0;

/** "₹70 per box" → 70 and "box"; "2,000 bottles" → 2000. For filling in older products. */
export function parsePriceText(price: string) {
  const m = /([\d,]+(?:\.\d+)?)\s*(?:\/|per)?\s*([A-Za-z]+)?/.exec(price.replace(/₹|rs\.?|inr/gi, ""));
  return m
    ? { amount: Number(m[1].replace(/,/g, "")), unit: (m[2] || "").toLowerCase() }
    : { amount: 0, unit: "" };
}
export const parseQuantity = (moq: string) => {
  const m = /([\d,]+)/.exec(moq);
  return m ? Math.max(1, Math.min(MAX_QUANTITY, Number(m[1].replace(/,/g, "")))) : 1;
};
