import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { bindSessionListener, refreshStoredSession, type SessionPayload } from "./src/api";
import { performLogout } from "./src/lib/logout";
import { AdminShell, StudentShell, TeacherShell } from "./src/navigation/RoleShells";
import { InstitutionBrandingProvider } from "./src/components/InstitutionBackground";
import { AppErrorBoundary } from "./src/components/AppErrorBoundary";
import { LoginScreen } from "./src/screens/LoginScreen";
import { loadSession, saveSession, clearSession } from "./src/session";

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<SessionPayload | null>(null);

  useEffect(() => {
    bindSessionListener(setSession);
    return () => bindSessionListener(null);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const stored = await loadSession();
        if (!stored) return;
        const refreshed = await refreshStoredSession();
        if (!refreshed) {
          await clearSession();
          setSession(null);
          return;
        }
        setSession(refreshed);
      } catch {
        await clearSession().catch(() => undefined);
        setSession(null);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  async function onAuthenticated(next: SessionPayload) {
    await saveSession(next);
    setSession(next);
  }

  const signingOut = useRef(false);

  async function onLogout() {
    if (signingOut.current) return;
    signingOut.current = true;
    try {
      await performLogout();
      setSession(null);
    } finally {
      signingOut.current = false;
    }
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
    <AppErrorBoundary onReset={() => setSession(null)}>
      <NavigationContainer key={session?.membership.membershipId ?? "signed-out"}>
      <StatusBar style={session ? "dark" : "light"} />
      {!session ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login">
            {() => <LoginScreen onAuthenticated={onAuthenticated} />}
          </Stack.Screen>
        </Stack.Navigator>
      ) : (
        <InstitutionBrandingProvider schoolKey={session.membership.membershipId}>
          {role === "ADMIN" ? (
            <AdminShell onLogout={onLogout} />
          ) : role === "TEACHER" ? (
            <TeacherShell onLogout={onLogout} />
          ) : (
            <StudentShell onLogout={onLogout} />
          )}
        </InstitutionBrandingProvider>
      )}
    </NavigationContainer>
    </AppErrorBoundary>
  );
}
