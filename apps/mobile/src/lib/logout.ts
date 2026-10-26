import { Alert } from "react-native";
import { api } from "../api";
import { clearSession, getAccessToken, getRefreshToken, loadSession, saveSession } from "../session";

let inFlight = false;

/**
 * Revoke the refresh-token family when possible, then always clear local credentials.
 * Network and expired-token failures still return the user to a signed-out state.
 */
export async function performLogout(): Promise<void> {
  if (inFlight) return;
  inFlight = true;
  try {
    const stored = await loadSession();
    let access = stored?.accessToken ?? (await getAccessToken()) ?? undefined;
    const refresh = stored?.refreshToken ?? (await getRefreshToken()) ?? undefined;
    if (access && refresh) {
      try {
        await api.logout(access, refresh);
      } catch {
        try {
          const refreshed = await api.refresh(refresh);
          await saveSession(refreshed.session);
          await api.logout(refreshed.session.accessToken, refreshed.session.refreshToken);
        } catch {
          /* offline or already revoked — local clear still proceeds */
        }
      }
    }
    await clearSession();
  } finally {
    inFlight = false;
  }
}

export function confirmLogout(onConfirmed: () => void | Promise<void>) {
  Alert.alert("Log out", "Are you sure you want to log out?", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Log out",
      style: "destructive",
      onPress: () => {
        void onConfirmed();
      },
    },
  ]);
}
