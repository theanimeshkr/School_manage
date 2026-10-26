import * as SecureStore from "expo-secure-store";
import type { SessionPayload } from "./api";

const ACCESS = "schoolos.access";
const REFRESH = "schoolos.refresh";
const SESSION = "schoolos.session";

export async function saveSession(session: SessionPayload) {
  await SecureStore.setItemAsync(ACCESS, session.accessToken);
  await SecureStore.setItemAsync(REFRESH, session.refreshToken);
  await SecureStore.setItemAsync(SESSION, JSON.stringify(session));
}

export async function loadSession(): Promise<SessionPayload | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionPayload> | null;
    const membership = parsed?.membership;
    if (
      !parsed ||
      typeof parsed.accessToken !== "string" ||
      typeof parsed.refreshToken !== "string" ||
      !membership ||
      typeof membership.membershipId !== "string" ||
      typeof membership.role !== "string"
    ) {
      await clearSession();
      return null;
    }
    return parsed as SessionPayload;
  } catch {
    await clearSession().catch(() => undefined);
    return null;
  }
}

export async function clearSession() {
  await SecureStore.deleteItemAsync(ACCESS);
  await SecureStore.deleteItemAsync(REFRESH);
  await SecureStore.deleteItemAsync(SESSION);
}

export async function getAccessToken() {
  return SecureStore.getItemAsync(ACCESS);
}

export async function getRefreshToken() {
  return SecureStore.getItemAsync(REFRESH);
}
