import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";

export function AdminSettingsScreen({ onLogout }: { onLogout: () => void }) {
  const [school, setSchool] = useState<string>("");

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const me = await api.me(token);
        setSchool(me.school?.name ? `${me.school.name} (${me.school.code})` : "");
      } catch {
        setSchool("");
      }
    })();
  }, []);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Signed in as principal</Text>
      {school ? <Text style={styles.body}>{school}</Text> : null}
      <Pressable style={styles.btn} onPress={onLogout} accessibilityRole="button">
        <Text style={styles.btnText}>Log out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#F1F5F9", padding: 16 },
  label: { fontSize: 14, color: "#64748B", marginBottom: 4 },
  body: { fontSize: 18, fontWeight: "600", color: "#0F172A", marginBottom: 24 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
