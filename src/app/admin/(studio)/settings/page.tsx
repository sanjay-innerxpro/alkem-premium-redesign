import { getSettings } from "@/lib/content";
import { MailSettings, SettingsForm } from "@/components/admin/forms";
import { mailStatus } from "@/lib/mail";
import { gatewayModes } from "@/lib/payments";
export const dynamic = "force-dynamic";
export default async function Settings() {
  const settings = await getSettings();
  return (
    <>
      <div className="studio-page-head">
        <div>
          <span className="section-kicker">Settings</span>
          <h1>Website settings</h1>
          <p>Your identity, homepage and first impression.</p>
        </div>
      </div>
      <MailSettings status={mailStatus()} />
      <SettingsForm settings={settings} gateways={gatewayModes()} />
    </>
  );
}
