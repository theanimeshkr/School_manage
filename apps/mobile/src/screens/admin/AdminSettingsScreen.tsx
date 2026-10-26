import { AccountScreen } from "../account/AccountScreen";

export function AdminSettingsScreen({ onLogout }: { onLogout: () => void }) {
  return <AccountScreen onLogout={onLogout} />;
}
