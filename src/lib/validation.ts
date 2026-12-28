import { z } from "zod";
import { collections } from "./types";
import { indianStates, MAX_QUANTITY, normalizePhone } from "./shop-core";
export const safeImage = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (v) =>
      !v ||
      (/^\/(?!\/)/.test(v) && !v.includes("\\")) ||
      /^https:\/\/[^\s]+$/i.test(v),
    "Use an HTTPS URL or a local /image.svg path.",
  );
const text = (max: number) => z.string().trim().max(max);
// Rupees with at most two decimals ("" counts as 0).
const money = z.coerce
  .number()
  .min(0)
  .max(10_00_000)
  .refine(
    (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6,
    "Use at most two decimals.",
  );
const socialUrl = z.union([
  z.literal(""),
  z
    .string()
    .trim()
    .max(300)
    .regex(/^https:\/\/\S+$/, "Use a full https:// link."),
]);
export const contentSchema = z
  .object({
    id: text(64),
    collection: z.enum(collections),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Use lowercase words separated by hyphens.",
      ),
    title: text(180).min(1),
    summary: text(600),
    body: text(30000),
    imageUrl: safeImage,
    category: text(100),
    location: text(150),
    employmentType: z.enum([
      "",
      "Full-time",
      "Part-time",
      "Contract",
      "Internship",
    ]),
    composition: text(300).default(""),
    dosageForm: text(60).default(""),
    packSize: text(60).default(""),
    price: text(60).default(""),
    moq: text(60).default(""),
    sellPrice: money.default(0),
    gstId: text(40).default(""),
    gstRate: z.coerce.number().min(0).max(40).default(5),
    unitLabel: text(40).default(""),
    minQty: z.coerce.number().int().min(1).max(MAX_QUANTITY).default(1),
    rxRequired: z.boolean().default(false),
    buyEnabled: z.boolean().default(false),
    published: z.boolean(),
    sortOrder: z.coerce.number().int().min(0).max(9999),
  })
  .refine(
    (x) =>
      x.collection !== "pages" ||
      ![
        "admin",
        "api",
        "products",
        "offerings",
        "therapies",
        "news",
        "careers",
        "contact",
        "privacy",
        "pages",
      ].includes(x.slug),
    {
      message: "This page slug is reserved by the application.",
      path: ["slug"],
    },
  );
const section = z.object({
  eyebrow: text(100),
  title: text(200).min(1),
  description: text(1500),
  imageUrl: safeImage,
});
// GST master: up to 30 named rates, unique ids, rate 0–40% with two decimals, optional HSN.
export const gstRatesSchema = z
  .array(
    z.object({
      id: z.string().regex(/^gst-[a-z0-9-]{1,30}$/, "Invalid GST id."),
      name: text(60).min(1, "Give every GST rate a name."),
      rate: z.coerce
        .number()
        .min(0)
        .max(40, "GST cannot exceed 40%.")
        .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Use at most two decimals."),
      hsn: z
        .string()
        .trim()
        .regex(/^(\d{4}|\d{6}|\d{8})?$/, "HSN code must be 4, 6 or 8 digits."),
    }),
  )
  .min(1, "Keep at least one GST rate.")
  .max(30)
  .refine((r) => new Set(r.map((x) => x.id)).size === r.length, "Duplicate GST entries.");
export const settingsSchema = z.object({
  brand: text(40).min(1),
  tagline: text(120),
  logoUrl: safeImage,
  wordmarkUrl: safeImage,
  productsNote: text(300),
  seoTitle: text(180).min(1),
  seoDescription: text(320),
  heroEyebrow: text(150),
  heroTitle: text(200).min(1),
  heroAccent: text(200),
  heroDescription: text(1000),
  heroCta: text(100).min(1),
  heroImage: safeImage,
  established: text(20),
  purpose: text(150),
  footerText: text(500),
  contactEmail: z.union([z.literal(""), z.email()]),
  contactPhone: text(40).regex(/^[+0-9 ()-]*$/),
  contactAddress: text(500),
  gstRates: gstRatesSchema,
  shop: z.object({
    codEnabled: z.boolean(),
    onlineEnabled: z.boolean(),
    cashfreeEnabled: z.boolean(),
    razorpayEnabled: z.boolean(),
    shippingFee: money,
    freeShippingAbove: money,
    codLimit: money,
  }),
  social: z.object({
    linkedin: socialUrl,
    instagram: socialUrl,
    facebook: socialUrl,
    x: socialUrl,
    youtube: socialUrl,
  }),
  metrics: z
    .array(z.object({ value: text(30).min(1), label: text(100).min(1) }))
    .length(4),
  sections: z.object({
    about: section,
    products: section,
    offerings: section,
    innovation: section,
    therapies: section,
    impact: section,
    sustainability: section,
    careers: section,
    news: section,
    contact: section,
  }),
});
// Checkout form. Prices are never accepted from the buyer: only the product and quantity.
export const orderSchema = z.object({
  product: text(64).min(1),
  quantity: z.coerce.number().int().min(1).max(MAX_QUANTITY),
  name: text(100).min(2, "Enter your full name."),
  phone: z
    .string()
    .transform(normalizePhone)
    .refine((v) => v !== "", "Enter a valid 10-digit Indian mobile number."),
  email: z.email("Enter a valid email address.").max(254),
  address: text(300).min(8, "Enter your full delivery address."),
  city: text(80).min(2, "Enter your city."),
  state: z.enum(indianStates, "Choose your state."),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code."),
  note: text(500).default(""),
  method: z.enum(["cod", "cashfree", "razorpay"]),
  consent: z.literal("on", "Please accept the terms to continue."),
  website: text(200).optional(),
});
// Customer accounts.
const accountEmail = z.email("Enter a valid email address.").max(254).transform((v) => v.toLowerCase());
const newPassword = z
  .string()
  .min(8, "Use at least 8 characters for your password.")
  .max(200);
export const registerSchema = z.object({
  name: text(100).min(2, "Enter your full name."),
  email: accountEmail,
  phone: z
    .string()
    .transform(normalizePhone)
    .refine((v) => v !== "", "Enter a valid 10-digit Indian mobile number."),
  password: newPassword,
});
export const loginSchema = z.object({
  email: accountEmail,
  password: z.string().min(1, "Enter your password.").max(200),
});
export const forgotSchema = z.object({ email: accountEmail });
export const resetSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid."),
  password: newPassword,
});
export const enquirySchema = z.object({
  name: text(100).min(2),
  email: z.email().max(254),
  subject: text(180).min(2),
  message: text(5000).min(10),
  website: text(200).optional(),
  jobId: text(64).optional(),
});
