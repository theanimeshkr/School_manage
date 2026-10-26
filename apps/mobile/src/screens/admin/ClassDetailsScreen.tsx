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
import type { CatalogClass } from "../../types/catalog";

export function ClassDetailsScreen({ classId }: { classId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [klass, setKlass] = useState<CatalogClass | null>(null);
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
      const res = await api.getClass(token, classId);
      setKlass(res.class);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this class.");
    } finally {
      setLoading(false);
    }
  }, [classId]);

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
      const res = await api.setClassStatus(token, classId, status);
      setKlass(res.class);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the class.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !klass) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading class…</Text>
      </View>
    );
  }

  if (!klass) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load class</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const nextStatus = klass.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.label}>Class</Text>
        <Text style={styles.value}>{klass.name}</Text>
        <Text style={styles.label}>Status</Text>
        <Text style={styles.value}>{klass.status}</Text>
      </View>

      <Text style={styles.section}>Sections</Text>
      {klass.sections.length === 0 ? (
        <Text style={styles.mutedLeft}>No sections yet.</Text>
      ) : (
        klass.sections.map((section) => (
          <Pressable
            key={section.id}
            style={styles.row}
            onPress={() => navigation.navigate("SectionDetails", { sectionId: section.id })}
          >
            <Text style={styles.rowName}>{section.name}</Text>
            <Text style={styles.rowStatus}>{section.status}</Text>
          </Pressable>
        ))
      )}

      <Pressable
        style={styles.secondaryBtn}
        onPress={() => navigation.navigate("EditClass", { classId: klass.id })}
      >
        <Text style={styles.secondaryBtnText}>Edit class</Text>
      </Pressable>
      <Pressable
        style={[styles.secondaryBtn, klass.status !== "ACTIVE" && styles.btnDisabled]}
        onPress={() => navigation.navigate("CreateSection", { classId: klass.id })}
        disabled={klass.status !== "ACTIVE"}
      >
        <Text style={styles.secondaryBtnText}>+ Add section</Text>
      </Pressable>
      <Pressable
        style={[styles.btn, saving && styles.btnDisabled]}
        onPress={() =>
          Alert.alert(
            `${klass.status === "ACTIVE" ? "Deactivate" : "Activate"} class ${klass.name}?`,
            "Students, enrollments, sections and teaching assignments will be kept.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: klass.status === "ACTIVE" ? "Deactivate" : "Activate",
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
            {klass.status === "ACTIVE" ? "Deactivate class" : "Activate class"}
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
  section: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 8,
    textTransform: "uppercase",
  },
  row: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  rowName: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  rowStatus: { color: "#64748B", fontWeight: "700" },
  muted: { color: "#64748B", textAlign: "center" },
  mutedLeft: { color: "#64748B", marginBottom: 12 },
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
    marginTop: 8,
  },
  secondaryBtnText: { color: "#0F172A", fontWeight: "700", fontSize: 16 },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
