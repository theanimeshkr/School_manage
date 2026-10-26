import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken } from "../../session";
import type { CatalogSection } from "../../types/catalog";

export function SectionDetailsScreen({ sectionId }: { sectionId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [section, setSection] = useState<CatalogSection | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const res = await api.getSection(token, sectionId);
      setSection(res.section);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this section.");
    } finally {
      setLoading(false);
    }
  }, [sectionId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  async function setStatus(status: "ACTIVE" | "INACTIVE") {
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.setSectionStatus(token, sectionId, status);
      setSection(res.section);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the section.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !section) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading section…</Text>
      </View>
    );
  }

  if (!section) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load section</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const nextStatus = section.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.label}>Section</Text>
        <Text style={styles.value}>{section.name}</Text>
        <Text style={styles.label}>Class</Text>
        <Text style={styles.value}>{section.className ?? "—"}</Text>
        <Text style={styles.label}>Status</Text>
        <Text style={styles.value}>{section.status}</Text>
      </View>
      <Pressable
        style={styles.secondaryBtn}
        onPress={() => navigation.navigate("EditSection", { sectionId: section.id })}
      >
        <Text style={styles.secondaryBtnText}>Edit name</Text>
      </Pressable>
      <Pressable
        style={[styles.btn, saving && styles.btnDisabled]}
        onPress={() =>
          Alert.alert(
            `${section.status === "ACTIVE" ? "Deactivate" : "Activate"} section ${section.name}?`,
            "Enrollments, teaching assignments and related records will be kept.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: section.status === "ACTIVE" ? "Deactivate" : "Activate",
                onPress: () => void setStatus(nextStatus),
              },
            ],
          )
        }
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>
            {section.status === "ACTIVE" ? "Deactivate section" : "Activate section"}
          </Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 12,
  },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginBottom: 16 },
  label: { fontSize: 13, color: "#64748B", marginTop: 10 },
  value: { fontSize: 18, color: "#0F172A", marginTop: 2, fontWeight: "600" },
  muted: { color: "#64748B", textAlign: "center" },
  error: { color: "#B91C1C", marginBottom: 8 },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  secondaryBtn: {
    backgroundColor: "#fff",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#0F172A",
    marginBottom: 8,
  },
  secondaryBtnText: { color: "#0F172A", fontWeight: "700", fontSize: 16 },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
