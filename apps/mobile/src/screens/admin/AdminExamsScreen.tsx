import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";
import type { AcademicYear } from "../../types/academic";

type ExamRow = Awaited<ReturnType<typeof api.listExams>>["exams"][number];

function day(value: string | null) {
  if (!value) return "";
  return value.slice(0, 10);
}

export function AdminExamsScreen() {
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [yearId, setYearId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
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
      const [examRes, yearRes] = await Promise.all([
        api.listExams(token),
        api.listAcademicYears(token, { status: "ALL" }),
      ]);
      setExams(examRes.exams ?? []);
      setYears(yearRes.academicYears ?? []);
      setYearId((current) => current ?? yearRes.academicYears?.find((y) => y.status === "ACTIVE")?.id ?? yearRes.academicYears?.[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load exams.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  async function create() {
    const trimmed = name.trim();
    if (!trimmed || !yearId) {
      Alert.alert("Exam", "Choose an academic year and enter a name.");
      return;
    }
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    try {
      await api.createExam(token, {
        academicYearId: yearId,
        name: trimmed,
        ...(startsOn.trim() ? { startsOn: startsOn.trim() } : {}),
        ...(endsOn.trim() ? { endsOn: endsOn.trim() } : {}),
      });
      setName("");
      setStartsOn("");
      setEndsOn("");
      await load();
    } catch (e) {
      Alert.alert("Exam", e instanceof Error ? e.message : "Could not create the exam.");
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(examId: string, status: ExamRow["status"]) {
    const token = await getAccessToken();
    if (!token) return;
    try {
      await api.setExamStatus(token, examId, status);
      await load();
    } catch (e) {
      Alert.alert("Exam", e instanceof Error ? e.message : "Could not update the exam.");
    }
  }

  if (loading && exams.length === 0 && !error) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.wrap}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
    >
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>New exam</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {years.map((year) => (
            <Pressable
              key={year.id}
              style={[styles.chip, yearId === year.id && styles.chipOn]}
              onPress={() => setYearId(year.id)}
              accessibilityRole="button"
              accessibilityLabel={year.name}
            >
              <Text style={[styles.chipText, yearId === year.id && styles.chipTextOn]}>{year.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {years.length === 0 ? <Text style={styles.muted}>Create an academic year first.</Text> : null}
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Exam name"
          placeholderTextColor="#94A3B8"
        />
        <TextInput
          style={styles.input}
          value={startsOn}
          onChangeText={setStartsOn}
          placeholder="Starts YYYY-MM-DD (optional)"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
        />
        <TextInput
          style={styles.input}
          value={endsOn}
          onChangeText={setEndsOn}
          placeholder="Ends YYYY-MM-DD (optional)"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
        />
        <Pressable style={styles.primary} onPress={() => void create()} disabled={saving} accessibilityRole="button">
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Create exam</Text>}
        </Pressable>
      </View>

      <Text style={styles.section}>Scheduled exams</Text>
      {exams.length === 0 ? <Text style={styles.muted}>No exams yet.</Text> : null}
      {exams.map((exam) => (
        <View key={exam.id} style={styles.card}>
          <Text style={styles.cardTitle}>{exam.name}</Text>
          <Text style={styles.meta}>
            {exam.status}
            {day(exam.startsOn) ? ` · ${day(exam.startsOn)}` : ""}
            {day(exam.endsOn) ? ` to ${day(exam.endsOn)}` : ""}
          </Text>
          <Text style={styles.muted}>
            {(exam.papers ?? []).length} paper{(exam.papers ?? []).length === 1 ? "" : "s"}
          </Text>
          <View style={styles.chips}>
            {(["DRAFT", "OPEN", "PUBLISHED", "LOCKED"] as const).map((status) => (
              <Pressable
                key={status}
                style={[styles.chip, exam.status === status && styles.chipOn]}
                onPress={() => void setStatus(exam.id, status)}
                accessibilityRole="button"
                accessibilityLabel={`Set ${exam.name} to ${status}`}
              >
                <Text style={[styles.chipText, exam.status === status && styles.chipTextOn]}>{status}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2E8F0",
  },
  cardTitle: { fontSize: 17, fontWeight: "700", color: "#0F172A" },
  section: { fontSize: 13, fontWeight: "700", color: "#64748B", marginBottom: 8, marginTop: 4 },
  meta: { marginTop: 4, color: "#334155", fontSize: 14 },
  muted: { marginTop: 6, color: "#64748B", fontSize: 14 },
  error: { color: "#991B1B", marginBottom: 12 },
  input: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#CBD5E1",
    paddingHorizontal: 12,
    backgroundColor: "#fff",
    color: "#0F172A",
    fontSize: 16,
  },
  primary: {
    marginTop: 12,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: "#fff", fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#F8FAFC",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: "#0F172A", borderColor: "#0F172A" },
  chipText: { color: "#334155", fontWeight: "700", fontSize: 12 },
  chipTextOn: { color: "#fff" },
});
