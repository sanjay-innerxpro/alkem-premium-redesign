import { redirect } from "next/navigation";
import { getDict, getLang } from "@/lib/i18n-server";
import { shopDictionaries } from "@/lib/shop-i18n";
import { currentCustomer } from "@/lib/customers";
import { Banner } from "@/components/banner";
import { AuthForm } from "@/components/account-forms";
export const dynamic = "force-dynamic";
export const metadata = { title: "Login", robots: { index: false, follow: false } };

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string }>;
}) {
  const [{ mode, next }, t, lang, customer] = await Promise.all([
    searchParams,
    getDict(),
    getLang(),
    currentCustomer(),
  ]);
  if (customer) redirect("/account");
  const s = shopDictionaries[lang];
  return (
    <main id="main">
      <Banner label={s.my_account} home={t.home} title={s.login + " · " + s.signup} text={s.login_text} />
      <section className="np-section">
        <div className="np-wrap np-auth-wrap">
          <AuthForm mode={mode === "register" ? "register" : "login"} next={next} />
        </div>
      </section>
    </main>
  );
}
