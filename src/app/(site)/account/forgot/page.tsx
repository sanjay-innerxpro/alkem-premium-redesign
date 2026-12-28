import { getDict, getLang } from "@/lib/i18n-server";
import { shopDictionaries } from "@/lib/shop-i18n";
import { Banner } from "@/components/banner";
import { ForgotForm } from "@/components/account-forms";
export const metadata = { title: "Reset password", robots: { index: false, follow: false } };

export default async function Forgot() {
  const [t, lang] = await Promise.all([getDict(), getLang()]);
  const s = shopDictionaries[lang];
  return (
    <main id="main">
      <Banner label={s.my_account} home={t.home} title={s.forgot_title} text={s.forgot_text} />
      <section className="np-section">
        <div className="np-wrap np-auth-wrap">
          <ForgotForm />
        </div>
      </section>
    </main>
  );
}
