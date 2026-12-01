import { getContent, getSettings } from "@/lib/content";
import { GstMasterForm } from "@/components/admin/forms";
export const dynamic = "force-dynamic";

export default async function GstMaster() {
  const [settings, products] = await Promise.all([
    getSettings(),
    getContent("products", true),
  ]);
  const usage: Record<string, number> = {};
  for (const p of products) if (p.gstId) usage[p.gstId] = (usage[p.gstId] ?? 0) + 1;
  return (
    <>
      <div className="studio-page-head">
        <div>
          <span className="section-kicker">Shop</span>
          <h1>GST master</h1>
          <p>
            The GST rates your products use. Pick one per product in the product editor; GST
            is added on top of the selling price at checkout.
          </p>
        </div>
      </div>
      <GstMasterForm rates={settings.gstRates} usage={usage} />
    </>
  );
}
