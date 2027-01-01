import { SettingsPanel } from "@/components/SettingsPanel";
import { PageTitle } from "@/components/ui";

export default function SettingsPage() {
  return (
    <>
      <PageTitle kicker="Settings" title="Your preferences" />
      <SettingsPanel />
    </>
  );
}
