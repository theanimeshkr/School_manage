import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../../api";
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken } from "../../session";
import type { PeriodDefinition } from "../../types/timetable";

export function PeriodDetailsScreen({ periodId }: { periodId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [period, setPeriod] = useState<PeriodDefinition | null>(null);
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
      const res = await api.getPeriod(token, periodId);
      setPeriod(res.period);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this period.");
    } finally {
      setLoading(false);
    }
  }, [periodId]);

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
      const res = await api.setPeriodStatus(token, periodId, status);
      setPeriod(res.period);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the period.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !period) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading period…</Text>
      </View>
    );
  }

  if (!period) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load period</Text>
        <Text style={styles.muted}>{error}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.title}>{period.name}</Text>
      <Text style={styles.meta}>
        {period.startTime} – {period.endTime}
      </Text>
      <Text style={styles.meta}>Status: {period.status}</Text>
      <Pressable style={styles.btn} onPress={() => navigation.navigate("EditPeriod", { periodId })}>
        <Text style={styles.btnText}>Edit</Text>
      </Pressable>
      {period.status === "ACTIVE" ? (
        <Pressable
          style={[styles.secondary, saving && styles.disabled]}
          disabled={saving}
          onPress={() => void setStatus("INACTIVE")}
        >
          <Text style={styles.secondaryText}>Deactivate</Text>
        </Pressable>
      ) : (
        <Pressable
          style={[styles.secondary, saving && styles.disabled]}
          disabled={saving}
          onPress={() => void setStatus("ACTIVE")}
        >
          <Text style={styles.secondaryText}>Activate</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  title: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 6, fontSize: 16 },
  muted: { color: "#64748B", textAlign: "center" },
  error: { color: "#B91C1C", marginBottom: 8 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  secondary: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    backgroundColor: "#E2E8F0",
  },
  secondaryText: { color: "#0F172A", fontWeight: "700", fontSize: 16 },
  disabled: { opacity: 0.6 },
});
