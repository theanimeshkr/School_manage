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
import type { TeachersStackParamList } from "../../navigation/teachers";
import { getAccessToken } from "../../session";
import type { TeacherDetails } from "../../types/teacher";

export function TeacherAccountAccessScreen({ teacherId }: { teacherId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<TeachersStackParamList>>();
  const [teacher, setTeacher] = useState<TeacherDetails | null>(null);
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
      const res = await api.getTeacher(token, teacherId);
      setTeacher(res.teacher);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this teacher.");
    } finally {
      setLoading(false);
    }
  }, [teacherId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  async function applyStatus(next: "ACTIVE" | "INACTIVE") {
    if (saving) return;
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.setTeacherStatus(token, teacherId, next);
      setTeacher(res.teacher);
      Alert.alert(
        next === "INACTIVE" ? "Teacher deactivated" : "Teacher activated",
        next === "INACTIVE"
          ? "This teacher can no longer access SchoolOS. Records were kept."
          : "This teacher can sign in again.",
        [{ text: "OK", onPress: () => navigation.goBack() }],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update account status.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !teacher) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading account access…</Text>
      </View>
    );
  }

  if (!teacher) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load teacher</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.label}>Teacher</Text>
        <Text style={styles.value}>{teacher.fullName}</Text>
        <Text style={styles.label}>Status</Text>
        <Text style={styles.value}>{teacher.accountStatus === "ACTIVE" ? "Active" : "Inactive"}</Text>
        <Text style={styles.hint}>
          Deactivating removes SchoolOS access. The teacher profile, membership, and teaching
          assignments are kept.
        </Text>
      </View>
      {teacher.accountStatus === "ACTIVE" ? (
        <Pressable
          style={[styles.dangerBtn, saving && styles.btnDisabled]}
          onPress={() =>
            Alert.alert(
              "Deactivate this teacher?",
              "They will lose access to SchoolOS, but their records will be preserved.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Deactivate",
                  style: "destructive",
                  onPress: () => void applyStatus("INACTIVE"),
                },
              ],
            )
          }
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Deactivate teacher</Text>}
        </Pressable>
      ) : (
        <Pressable
          style={[styles.btn, saving && styles.btnDisabled]}
          onPress={() =>
            Alert.alert("Activate this teacher?", "They will be able to sign in again.", [
              { text: "Cancel", style: "cancel" },
              { text: "Activate", onPress: () => void applyStatus("ACTIVE") },
            ])
          }
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Activate teacher</Text>}
        </Pressable>
      )}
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
  hint: { color: "#64748B", marginTop: 16, fontSize: 15, lineHeight: 22 },
  muted: { color: "#64748B", textAlign: "center" },
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  error: { color: "#B91C1C", marginBottom: 8 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerBtn: {
    backgroundColor: "#B91C1C",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
