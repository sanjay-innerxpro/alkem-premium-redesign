import type { Content, Settings, Section } from "./types";
import { parsePriceText, parseQuantity } from "./shop-core";
const section = (
  eyebrow: string,
  title: string,
  description: string,
  imageUrl = "",
): Section => ({ eyebrow, title, description, imageUrl });
export const defaultSettings: Settings = {
  brand: "NexPharm",
  tagline: "Healthcare Private Limited",
  logoUrl: "/brand/logo-mark.png",
  wordmarkUrl: "/brand/logo-wordmark.png",
  productsNote: "Note: Kindly request a quotation including GST and MOQ.",
  seoTitle:
    "{brand} — Quality Medicines for Healthier Lives",
  seoDescription:
    "{brand} develops and delivers quality, affordable medicines across cardiology, gastroenterology, dermatology, neurology and diabetology.",
  heroEyebrow: "Quality medicines · Trusted care",
  heroTitle: "Advancing healthcare,",
  heroAccent: "one life at a time.",
  heroDescription:
    "{brand} brings quality, affordable medicines to patients and healthcare professionals — built on science, made with care and delivered with integrity.",
  heroCta: "Discover {brand}",
  heroImage: "/illustrations/capsule.svg",
  established: "",
  purpose: "Excellence in every dose",
  footerText:
    "Quality, affordable medicines for healthier lives — built on science, made with care and delivered with integrity.",
  // Placeholder contact details and social links; replace them in Website settings.
  contactEmail: "info@example.com",
  contactPhone: "+91 99354 03144",
  contactAddress: "",
  // GST slabs since September 2025; most medicines are 5% (HSN 3004).
  gstRates: [
    { id: "gst-0", name: "Exempt / nil", rate: 0, hsn: "" },
    { id: "gst-5", name: "Medicines 5%", rate: 5, hsn: "3004" },
    { id: "gst-18", name: "Standard 18%", rate: 18, hsn: "" },
  ],
  shop: {
    codEnabled: true,
    onlineEnabled: false,
    cashfreeEnabled: true,
    razorpayEnabled: true,
    shippingFee: 0,
    freeShippingAbove: 0,
    codLimit: 50000,
  },
  social: {
    linkedin: "https://www.linkedin.com/",
    instagram: "https://www.instagram.com/",
    facebook: "https://www.facebook.com/",
    x: "https://x.com/",
    youtube: "https://www.youtube.com/",
  },
  metrics: [
    { value: "5+", label: "Therapeutic areas" },
    { value: "100+", label: "Quality formulations" },
    { value: "1,000+", label: "Healthcare partners" },
    { value: "100%", label: "Quality-tested batches" },
  ],
  sections: {
    about: section(
      "Who we are",
      "Science with a human heart.",
      "{brand} was founded on a simple belief: everyone deserves access to medicines they can trust. We combine pharmaceutical expertise with uncompromising quality to make that belief real.",
      "/illustrations/lab.svg",
    ),
    products: section(
      "Our products",
      "Medicines healthcare professionals trust.",
      "Browse our portfolio by therapy area. Each product is made to stringent quality standards and supplied to licensed healthcare professionals and pharmacies.",
    ),
    offerings: section(
      "What we do",
      "Complete healthcare solutions, end to end.",
      "From formulation to the pharmacy shelf, every part of our work is designed around patients, doctors and the partners who serve them.",
    ),
    innovation: section(
      "Science & innovation",
      "Where curiosity becomes care.",
      "Research, development and quality manufacturing come together to turn scientific insight into medicines that make a real difference.",
      "/illustrations/molecule.svg",
    ),
    therapies: section(
      "Therapeutic areas",
      "Focused expertise for life’s many needs.",
      "Explore the therapy areas where {brand} brings focused, dependable medicines to healthcare professionals and their patients.",
    ),
    impact: section(
      "Our reach",
      "Healthcare without boundaries.",
      "A growing network of distributors, pharmacies and healthcare professionals helps our medicines reach the people who need them.",
      "/illustrations/globe.svg",
    ),
    sustainability: section(
      "Responsibility",
      "Growing responsibly, together.",
      "We care for communities and the environment as much as we care for patients.",
    ),
    careers: section(
      "Life at {brand}",
      "Build a career that cares.",
      "Join a team of curious, driven people who believe that better healthcare starts with better work — every single day.",
    ),
    news: section(
      "News & insights",
      "The latest from {brand}.",
      "Updates, milestones and perspectives from across our company.",
    ),
    contact: section(
      "Get in touch",
      "Let’s build a healthier tomorrow, together.",
      "Healthcare professional, distributor, partner or future colleague — we’d love to hear from you.",
    ),
  },
};
const item = (
  id: string,
  collection: Content["collection"],
  slug: string,
  title: string,
  summary: string,
  body: string,
  sortOrder = 0,
  category = "",
  imageUrl = "",
): Content => ({
  id,
  collection,
  slug,
  title,
  summary,
  body,
  sortOrder,
  category,
  imageUrl,
  location: "",
  employmentType: "",
  composition: "",
  dosageForm: "",
  packSize: "",
  price: "",
  moq: "",
  sellPrice: 0,
  gstId: "",
  gstRate: 5,
  unitLabel: "",
  minQty: 1,
  rxRequired: false,
  buyEnabled: false,
  published: true,
});
// Buy Now fields read from the price and MOQ text; medicines need a prescription, nutrition
// products do not. GST defaults to 5% (most medicines); editors adjust each product.
export function buyNowFrom(price: string, moq: string, category: string) {
  const { amount, unit } = parsePriceText(price);
  return {
    sellPrice: amount,
    gstId: "gst-5",
    gstRate: 5,
    unitLabel: unit,
    minQty: parseQuantity(moq),
    rxRequired: category !== "Nutrition",
    buyEnabled: amount > 0,
  };
}
// Sample portfolio using generic medicine names; replace with the real product list.
// Catalogue from the company's product list: [name, area, composition, form, pack, price, MOQ].
const products: [string, string, string, string, string, string, string][] = [
  ["Aceclofenac + Paracetamol + Serratiopeptidase Tablets", "Pain & Fever", "Aceclofenac, Paracetamol and Serratiopeptidase", "Tablet", "10 × 10 Alu-Alu", "₹70 per box", "300 boxes"],
  ["Cefixime 200 mg + Ofloxacin 200 mg Tablets", "Anti-infectives", "Cefixime 200 mg and Ofloxacin 200 mg", "Tablet", "10 × 10 Alu-Alu", "₹380 per box", "200 boxes"],
  ["Paracetamol Tablets IP 500 mg", "Pain & Fever", "Paracetamol IP 500 mg", "Tablet", "10 × 10 blister", "₹55 per box", "500 boxes"],
  ["Pantoprazole Sodium + Domperidone Tablets", "Gastroenterology", "Pantoprazole Sodium and Domperidone", "Tablet", "10 × 10 Alu-Alu", "₹95 per box", "300 boxes"],
  ["Azithromycin Tablets IP 250 mg", "Anti-infectives", "Azithromycin IP 250 mg", "Tablet", "6 × 10 blister", "₹255 per box", "300 boxes"],
  ["Multivitamin, Multimineral & Antioxidant Syrup", "Nutrition", "Multivitamins, multiminerals and antioxidants", "Syrup", "200 ml bottle", "₹22 per bottle", "2,000 bottles"],
  ["Multivitamin Tablets", "Nutrition", "Multivitamins", "Tablet", "", "", ""],
];
const therapies: [string, string, string][] = [
  [
    "Cardiology",
    "Supporting heart health with dependable cardiovascular medicines.",
    "Cardiovascular conditions are among the most common long-term health challenges. Our cardiology portfolio is designed to support healthcare professionals in managing heart health with medicines they can rely on.",
  ],
  [
    "Gastroenterology",
    "Digestive care that helps patients feel like themselves again.",
    "Digestive health affects everyday comfort and wellbeing. Our gastroenterology range supports doctors in treating common and chronic gastrointestinal conditions.",
  ],
  [
    "Dermatology",
    "Skin-care solutions developed with science and sensitivity.",
    "Skin conditions can affect confidence as much as comfort. Our dermatology portfolio offers healthcare professionals trusted options for a wide range of skin concerns.",
  ],
  [
    "Neurology",
    "Thoughtful medicines for the brain and nervous system.",
    "Neurological conditions call for precision and care. Our neurology range supports doctors in helping patients manage conditions of the brain and nervous system.",
  ],
  [
    "Diabetology",
    "Helping people manage diabetes and live fuller lives.",
    "Diabetes is a lifelong journey. Our diabetology portfolio supports healthcare professionals in helping patients manage blood sugar and related conditions.",
  ],
];
// Shop policies the payment gateways ask to see. Review them with your legal adviser.
export const defaultPolicyPages: Content[] = [
  item(
    "page-terms",
    "pages",
    "terms",
    "Terms of sale",
    "The terms that apply when you buy from {brand} on this website.",
    "These terms apply to every order placed on this website with {brand}. By placing an order you confirm that the details you give are true and that you are at least 18 years old.\n\nPrices are shown per unit and exclude GST, which is added at checkout together with any delivery charge. The total shown before you pay is the amount charged.\n\nPrescription medicines are supplied only against a valid prescription from a registered medical practitioner. Our pharmacist checks every prescription before dispatch; we cancel and fully refund any order whose prescription is missing, unclear or not valid.\n\nAn order is accepted when we confirm it. We may decline or cancel an order, for example when a product is unavailable or a price was shown in error; any amount paid is then refunded in full.\n\nOnline payments are processed by RBI-authorised payment gateways (Cashfree and Razorpay). We never receive or store your card, UPI or bank details.\n\nThese terms are governed by the laws of India. For any question about an order, contact us with your order number.",
    90,
  ),
  item(
    "page-refund-policy",
    "pages",
    "refund-policy",
    "Refunds & cancellation",
    "How to cancel an order and how refunds are paid.",
    "Cancellation: you can cancel an order free of charge until it is dispatched. Contact us with your order number. Once an order has been shipped it cannot be cancelled.\n\nReturns: for safety reasons medicines cannot be returned once delivered, except when the product is damaged, wrong, or expired on arrival. Tell us within 48 hours of delivery with photos of the product and its pack, and we will replace it or refund it.\n\nRefunds for online payments go back to the original payment method (UPI, card, net banking or wallet) through the payment gateway, normally within 5–7 working days after we approve them, depending on your bank.\n\nRefunds for cash-on-delivery orders are paid by bank transfer or UPI to an account in the buyer's name within 7 working days.\n\nIf an online payment failed but money was deducted, it is returned automatically by your bank or the gateway, usually within 5–7 working days.",
    91,
  ),
  item(
    "page-shipping-policy",
    "pages",
    "shipping-policy",
    "Shipping & delivery",
    "Where we deliver, how long it takes and what it costs.",
    "We deliver across India to the address given at checkout. Delivery charges, if any, are shown before you pay.\n\nOrders are dispatched within 2–4 working days of confirmation. Prescription orders are dispatched after our pharmacist has checked the prescription.\n\nDelivery usually takes 3–7 working days after dispatch, depending on the location. We share the courier and tracking details when the order ships.\n\nPlease check the package on delivery. If it is damaged or tampered with, refuse it or contact us within 48 hours with photos.\n\nFor cash-on-delivery orders, please keep the exact amount ready.",
    92,
  ),
];
export const defaultContent: Content[] = [
  item(
    "page-about",
    "pages",
    "about",
    "Science with a human heart.",
    defaultSettings.sections.about.description,
    "{brand} is a pharmaceutical company dedicated to making quality medicines accessible and affordable. We work closely with healthcare professionals, distributors and partners to bring dependable treatments to the patients who need them.\n\nOur approach is simple: put patients first, never compromise on quality, and act with integrity in everything we do. These values guide how we develop our products, how we choose our partners and how we serve the healthcare community.\n\nAs we grow, our commitment stays the same — healthier lives, everywhere.",
    0,
    "Our story",
    "/illustrations/lab.svg",
  ),
  item(
    "page-innovation",
    "pages",
    "innovation",
    defaultSettings.sections.innovation.title,
    defaultSettings.sections.innovation.description,
    "Every medicine begins with a question: how can we help patients better? Our teams study real treatment needs and work on formulations that are effective, stable and convenient to use.\n\nQuality is built in at every stage — from the selection of raw materials to the final packed product. Rigorous testing and documentation ensure that every batch meets the standards healthcare professionals expect.\n\nWe continue to invest in knowledge, processes and partnerships that help us bring better medicines to market.",
    1,
    "Our capabilities",
    "/illustrations/molecule.svg",
  ),
  item(
    "page-impact",
    "pages",
    "impact",
    defaultSettings.sections.impact.title,
    defaultSettings.sections.impact.description,
    "Healthcare only matters when it reaches people. That’s why we invest in a dependable distribution network that connects our medicines to pharmacies, hospitals and clinics.\n\nBy working closely with our partners and listening to healthcare professionals, we keep improving how — and where — our medicines are available.",
    2,
    "Our reach",
    "/illustrations/globe.svg",
  ),
  item(
    "page-sustainability",
    "pages",
    "sustainability",
    defaultSettings.sections.sustainability.title,
    defaultSettings.sections.sustainability.description,
    "Responsible growth means thinking beyond our products. We aim to reduce waste, use resources carefully and support the communities we are part of.\n\nWe believe ethical business, safe workplaces and care for the environment are essential to a healthier future for everyone.",
    3,
    "Responsibility",
  ),
  item(
    "offer-rx",
    "offerings",
    "prescription-medicines",
    "Prescription medicines",
    "A growing portfolio of trusted medicines across essential therapy areas.",
    "Our prescription portfolio spans key therapeutic areas, giving healthcare professionals dependable options for their patients.\n\nThis website provides general information only and does not offer medical advice or sell medicines. Please consult a qualified healthcare professional for treatment decisions.",
    0,
    "Products",
  ),
  item(
    "offer-therapy",
    "offerings",
    "therapeutic-expertise",
    "Therapeutic expertise",
    "Focused knowledge in the conditions that matter most.",
    "We concentrate on therapy areas where we can make a real difference, building deep understanding of patient needs and treatment practices in each.",
    1,
    "Specialties",
  ),
  item(
    "offer-manufacturing",
    "offerings",
    "quality-manufacturing",
    "Quality manufacturing",
    "Medicines made to rigorous quality standards, batch after batch.",
    "Quality is at the heart of everything we make. From raw materials to the final pack, every step is controlled, tested and documented.",
    2,
    "Operations",
  ),
  item(
    "offer-distribution",
    "offerings",
    "distribution-and-access",
    "Distribution & access",
    "A reliable supply network connecting medicines to the people who need them.",
    "Our distribution partners help ensure that pharmacies, hospitals and clinics have consistent access to {brand} medicines.",
    3,
    "Supply",
  ),
  ...products.map(([title, category, composition, dosageForm, packSize, price, moq], i) => ({
    ...item(
      "product-" + i,
      "products",
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
      title,
      composition + " · " + dosageForm,
      "Prescription medicine. To be sold by retail on the prescription of a registered medical practitioner only.\n\nFor product information, availability or trade enquiries, please contact our team using the form below.",
      i,
      category,
    ),
    composition,
    dosageForm,
    packSize,
    price,
    moq,
    ...buyNowFrom(price, moq, category),
  })),
  ...therapies.map(([name, summary, body], i) =>
    item(
      "therapy-" + i,
      "therapies",
      name.toLowerCase(),
      name,
      summary,
      body +
        "\n\nContent on this page is general information and does not replace advice from a qualified healthcare professional.",
      i,
      "Therapeutic focus",
    ),
  ),
  ...defaultPolicyPages,
];
