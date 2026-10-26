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
import {
  academicYearStatusLabel,
  formatAcademicDate,
  type AcademicYear,
} from "../../types/academic";

export function AcademicYearDetailsScreen({ academicYearId }: { academicYearId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [year, setYear] = useState<AcademicYear | null>(null);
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
      const res = await api.getAcademicYear(token, academicYearId);
      setYear(res.academicYear);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this academic year.");
    } finally {
      setLoading(false);
    }
  }, [academicYearId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  function confirmActivate() {
    if (!year) return;
    Alert.alert(
      `Activate academic year ${year.name}?`,
      "This school can have only one active academic year. Another active year will not be closed automatically.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Activate",
          onPress: () => {
            void setStatus("ACTIVE");
          },
        },
      ],
    );
  }

  function confirmClose() {
    if (!year) return;
    Alert.alert(
      `Close academic year ${year.name}?`,
      "Historical records will remain available, but new enrollments, transfers, and teacher assignments for this academic year will no longer be allowed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Close",
          style: "destructive",
          onPress: () => {
            void setStatus("CLOSED");
          },
        },
      ],
    );
  }

  async function setStatus(status: "ACTIVE" | "CLOSED") {
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.setAcademicYearStatus(token, academicYearId, status);
      setYear(res.academicYear);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the academic year.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !year) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading academic year…</Text>
      </View>
    );
  }

  if (!year) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load academic year</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const canEdit = year.status === "PLANNING" || year.status === "ACTIVE";
  const canActivate = year.status === "PLANNING";
  const canClose = year.status === "ACTIVE";

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.label}>Name</Text>
        <Text style={styles.value}>{year.name}</Text>
        <Text style={styles.label}>Start date</Text>
        <Text style={styles.value}>{formatAcademicDate(year.startDate)}</Text>
        <Text style={styles.label}>End date</Text>
        <Text style={styles.value}>{formatAcademicDate(year.endDate)}</Text>
        <Text style={styles.label}>Status</Text>
        <Text style={styles.value}>{academicYearStatusLabel(year.status)}</Text>
        {year.createdAt ? (
          <>
            <Text style={styles.label}>Created</Text>
            <Text style={styles.value}>{formatAcademicDate(year.createdAt)}</Text>
          </>
        ) : null}
      </View>

      {canEdit ? (
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => navigation.navigate("EditAcademicYear", { academicYearId: year.id })}
        >
          <Text style={styles.secondaryBtnText}>Edit</Text>
        </Pressable>
      ) : null}

      {canActivate ? (
        <Pressable style={[styles.btn, saving && styles.btnDisabled]} onPress={confirmActivate} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Activate</Text>}
        </Pressable>
      ) : null}

      {canClose ? (
        <Pressable
          style={[styles.dangerBtn, saving && styles.btnDisabled]}
          onPress={confirmClose}
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Close Academic Year</Text>}
        </Pressable>
      ) : year.status === "CLOSED" ? (
        <Text style={styles.mutedLeft}>This year is closed and cannot be changed.</Text>
      ) : null}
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
  mutedLeft: { color: "#64748B", marginTop: 16, fontSize: 15 },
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
  dangerBtn: {
    backgroundColor: "#B91C1C",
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
