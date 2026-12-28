import { getDict, getLang } from "@/lib/i18n-server";
import { shopDictionaries } from "@/lib/shop-i18n";
import { Banner } from "@/components/banner";
import { ResetForm } from "@/components/account-forms";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Choose a new password",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const [{ token = "" }, t, lang] = await Promise.all([searchParams, getDict(), getLang()]);
  const s = shopDictionaries[lang];
  return (
    <main id="main">
      <Banner label={s.my_account} home={t.home} title={s.reset_title} />
      <section className="np-section">
        <div className="np-wrap np-auth-wrap">
          <ResetForm token={token} />
        </div>
      </section>
    </main>
  );
}
