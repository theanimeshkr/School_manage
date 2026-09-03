import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { api, type SessionPayload } from "./src/api";
import { AdminShell, StudentShell, TeacherShell } from "./src/navigation/RoleShells";
import { LoginScreen } from "./src/screens/LoginScreen";
import { clearSession, loadSession, saveSession } from "./src/session";

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<SessionPayload | null>(null);

  useEffect(() => {
    (async () => {
      const stored = await loadSession();
      if (!stored) {
        setReady(true);
        return;
      }
      try {
        const refreshed = await api.refresh(stored.refreshToken);
        await saveSession(refreshed.session);
        setSession(refreshed.session);
      } catch {
        await clearSession();
      } finally {
        setReady(true);
      }
    })();
  }, []);

  async function onAuthenticated(next: SessionPayload) {
    await saveSession(next);
    setSession(next);
  }

  async function onLogout() {
    if (session) {
      try {
        await api.logout(session.accessToken, session.refreshToken);
      } catch {
        /* still clear local */
      }
    }
    await clearSession();
    setSession(null);
  }

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  const role = session?.membership.role;

  return (
    <NavigationContainer>
      <StatusBar style={session ? "dark" : "light"} />
      {!session ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login">
            {() => <LoginScreen onAuthenticated={onAuthenticated} />}
          </Stack.Screen>
        </Stack.Navigator>
      ) : role === "ADMIN" ? (
        <AdminShell onLogout={onLogout} />
      ) : role === "TEACHER" ? (
        <TeacherShell onLogout={onLogout} />
      ) : (
        <StudentShell onLogout={onLogout} />
      )}
    </NavigationContainer>
  );
}
