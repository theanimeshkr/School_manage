import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../api";
import { getAccessToken } from "../session";

export function HomeScreen({
  title,
  role,
  onLogout,
}: {
  title: string;
  role: string;
  onLogout: () => void;
}) {
  const [me, setMe] = useState<string>("");

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const data = await api.me(token);
        setMe(JSON.stringify({ role: data.role, school: data.school?.name }, null, 2));
      } catch {
        setMe("Could not load profile");
      }
    })();
  }, []);

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.h1}>{title}</Text>
      <Text style={styles.role}>{role}</Text>
      <View style={styles.card}>
        <Text style={styles.mono}>{me || "Loading…"}</Text>
      </View>
      <Pressable style={styles.btn} onPress={onLogout}>
        <Text style={styles.btnText}>Log out</Text>
      </Pressable>
    </ScrollView>
  );
}

export function PlaceholderScreen({ label }: { label: string }) {
  return (
    <View style={styles.center}>
      <Text style={styles.h1}>{label}</Text>
      <Text style={styles.role}>Connected to SchoolOS API</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { padding: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F8FAFC" },
  h1: { fontSize: 24, fontWeight: "700", color: "#0F172A" },
  role: { color: "#64748B", marginTop: 6, marginBottom: 16 },
  card: { backgroundColor: "#fff", padding: 16, borderRadius: 12, marginBottom: 16 },
  mono: { fontFamily: "Menlo", color: "#334155" },
  btn: { backgroundColor: "#0F172A", padding: 14, borderRadius: 12, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "600" },
});
