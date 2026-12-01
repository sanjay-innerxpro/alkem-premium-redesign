import type { NextConfig } from "next";
const dev = process.env.NODE_ENV === "development";
// Content-Security-Policy. Only the buyer's order page may load Cashfree's checkout script
// and post to its hosted payment page; every other page allows nothing from outside.
const csp = (extra: { script?: string; connect?: string; frame?: string; form?: string } = {}) =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${dev ? "'unsafe-eval'" : ""} ${extra.script ?? ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data:",
    "font-src 'self'",
    `connect-src 'self' ${dev ? "ws: wss:" : ""} ${extra.connect ?? ""}`,
    `frame-src 'self' ${extra.frame ?? ""}`,
    `frame-ancestors ${dev ? "'self'" : "'none'"}`,
    `form-action 'self' ${extra.form ?? ""}`,
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ");
const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: dev ? "SAMEORIGIN" : "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(self)",
  },
  ...(dev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]),
];
const cashfree = "https://*.cashfree.com";
const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/((?!orders/).*)",
        headers: [...common, { key: "Content-Security-Policy", value: csp() }],
      },
      {
        source: "/orders/:path*",
        headers: [
          ...common.filter((h) => h.key !== "Referrer-Policy"),
          // The order link carries its secret; never leak it to another site.
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
          {
            key: "Content-Security-Policy",
            value: csp({
              script: "https://sdk.cashfree.com",
              connect: cashfree,
              frame: cashfree,
              form: cashfree + " https://*.razorpay.com",
            }),
          },
        ],
      },
    ];
  },
};
export default config;
