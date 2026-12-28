import type { GstRate, ShopSettings } from "./shop-core";
export const collections = [
  "pages",
  "products",
  "offerings",
  "therapies",
  "news",
  "careers",
] as const;
export type Collection = (typeof collections)[number];
export type Content = {
  id: string;
  collection: Collection;
  slug: string;
  title: string;
  summary: string;
  body: string;
  imageUrl: string;
  category: string;
  location: string;
  employmentType: string;
  composition: string;
  dosageForm: string;
  packSize: string;
  /** Display text, e.g. "₹70 per box". */
  price: string;
  /** Minimum order quantity, e.g. "300 boxes". */
  moq: string;
  /** Buy Now: selling price per unit in rupees, before GST; 0 = not for sale online. */
  sellPrice: number;
  /** GST master entry (Website settings → GST master) whose rate applies. */
  gstId: string;
  /** GST percentage added at checkout: the master rate when gstId is set. */
  gstRate: number;
  /** What one unit is, e.g. "box". */
  unitLabel: string;
  /** Smallest quantity a buyer can order. */
  minQty: number;
  /** Prescription medicine (Schedule H/H1): checkout offers an optional prescription upload. */
  rxRequired: boolean;
  /** Show the Buy Now button. */
  buyEnabled: boolean;
  /** Untranslated category, used for filtering and URLs when a language is active. */
  categoryKey?: string;
  published: boolean;
  sortOrder: number;
  updatedAt?: string;
};
export const socialNetworks = [
  "linkedin",
  "instagram",
  "facebook",
  "x",
  "youtube",
] as const;
export type SocialNetwork = (typeof socialNetworks)[number];
export type Section = {
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
};
export type Settings = {
  brand: string;
  tagline: string;
  /** Logo symbol shown on a white tile; empty uses the brand initial. */
  logoUrl: string;
  /** Full logo (symbol and name) on a white card in the header, footer and studio; empty
   *  shows the symbol with the brand name typed beside it. */
  wordmarkUrl: string;
  /** Shown with the product catalogue and on every product. */
  productsNote: string;
  seoTitle: string;
  seoDescription: string;
  heroEyebrow: string;
  heroTitle: string;
  heroAccent: string;
  heroDescription: string;
  heroCta: string;
  heroImage: string;
  established: string;
  purpose: string;
  footerText: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  /** Online shop: payment methods, delivery charge and limits. */
  shop: ShopSettings;
  /** GST master: the rates products choose from. */
  gstRates: GstRate[];
  social: Record<SocialNetwork, string>;
  metrics: { value: string; label: string }[];
  sections: Record<
    | "about"
    | "products"
    | "offerings"
    | "innovation"
    | "therapies"
    | "impact"
    | "sustainability"
    | "careers"
    | "news"
    | "contact",
    Section
  >;
};
export type Enquiry = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: "new" | "read" | "resolved";
  createdAt: string;
};
