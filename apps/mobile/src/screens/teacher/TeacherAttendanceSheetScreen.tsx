import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../api";
import {
  AttendanceSummaryBar,
  SaveAttendanceButton,
  StatusPicker,
  defaultLocalStatus,
  sheetHeading,
} from "../../components/AttendanceControls";
import type { TeacherAttendanceParamList } from "../../navigation/teacher-attendance";
import { getAccessToken } from "../../session";
import type { AttendanceSheet } from "../../types/attendance";

type Props = NativeStackScreenProps<TeacherAttendanceParamList, "AttendanceSheet">;

export function TeacherAttendanceSheetScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<TeacherAttendanceParamList>>();
  const { params } = useRoute<Props["route"]>();
  const [date, setDate] = useState(params.date);
  const [sheet, setSheet] = useState<AttendanceSheet | null>(null);
  const [local, setLocal] = useState<Record<string, ReturnType<typeof defaultLocalStatus>>>({});
  const [initial, setInitial] = useState<Record<string, ReturnType<typeof defaultLocalStatus>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const dirty = useMemo(
    () => Object.keys(local).some((id) => local[id] !== initial[id]),
    [local, initial],
  );

  const applySheet = useCallback((next: AttendanceSheet) => {
    const map: Record<string, ReturnType<typeof defaultLocalStatus>> = {};
    for (const row of next.students) map[row.studentId] = defaultLocalStatus(row.status);
    setSheet(next);
    setLocal(map);
    setInitial(map);
    setDate(next.date);
  }, []);

  const load = useCallback(async (onDate: string) => {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setSavedMessage(null);
    try {
      const res = await api.getAttendanceSheet(token, {
        academicYearId: params.academicYearId,
        classId: params.classId,
        sectionId: params.sectionId,
        date: onDate,
      });
      applySheet(res.sheet);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load attendance.");
    } finally {
      setLoading(false);
    }
  }, [applySheet, params.academicYearId, params.classId, params.sectionId]);

  useEffect(() => {
    void load(params.date);
  }, [load, params.date]);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty || saving) return;
      e.preventDefault();
      Alert.alert("Discard attendance changes?", "Statuses you changed will not be saved.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation, saving]);

  async function save() {
    if (saving || !sheet?.canMark) return;
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveAttendanceSheet(token, {
        academicYearId: params.academicYearId,
        classId: params.classId,
        sectionId: params.sectionId,
        date,
        records: Object.entries(local).map(([studentId, status]) => ({ studentId, status })),
      });
      applySheet(res.sheet);
      setSavedMessage("Attendance saved.");
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not save attendance.";
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  const rows = sheet?.students.map((row) => ({
    ...row,
    status: local[row.studentId] ?? defaultLocalStatus(row.status),
  })) ?? [];

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.h1}>
        {sheet ? sheetHeading(sheet) : `Class ${params.className} — ${params.sectionName}`}
      </Text>

      <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
      <TextInput
        style={styles.input}
        value={date}
        onChangeText={setDate}
        placeholder="YYYY-MM-DD"
        placeholderTextColor="#94A3B8"
        autoCapitalize="none"
      />
      <Pressable
        style={styles.secondary}
        onPress={() => {
          if (dirty) {
            Alert.alert("Discard attendance changes?", "Load this date without saving?", [
              { text: "Keep editing", style: "cancel" },
              { text: "Load date", onPress: () => void load(date) },
            ]);
            return;
          }
          void load(date);
        }}
      >
        <Text style={styles.secondaryText}>Load date</Text>
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {savedMessage ? <Text style={styles.success}>{savedMessage}</Text> : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.muted}>Loading sheet…</Text>
        </View>
      ) : (
        <>
          <AttendanceSummaryBar students={rows} />
          {rows.length === 0 ? (
            <Text style={styles.muted}>No students were enrolled in this section on this date.</Text>
          ) : (
            rows.map((row) => (
              <View key={row.studentId} style={styles.row}>
                <Text style={styles.name}>{row.name}</Text>
                <Text style={styles.meta}>{row.admissionNumber}</Text>
                <StatusPicker
                  value={row.status}
                  disabled={!sheet?.canMark || saving}
                  onChange={(status) => setLocal((prev) => ({ ...prev, [row.studentId]: status }))}
                />
              </View>
            ))
          )}
          {error ? (
            <Pressable style={styles.secondary} onPress={() => void save()}>
              <Text style={styles.secondaryText}>Retry save</Text>
            </Pressable>
          ) : null}
          <SaveAttendanceButton
            submitting={saving}
            disabled={!sheet?.canMark}
            onPress={() => void save()}
          />
          {!sheet?.canMark ? (
            <Text style={styles.muted}>This sheet is read-only.</Text>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  center: { alignItems: "center", paddingVertical: 24, gap: 8 },
  h1: { fontSize: 20, fontWeight: "700", color: "#0F172A", marginBottom: 12 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  secondary: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    marginBottom: 12,
    backgroundColor: "#E2E8F0",
  },
  secondaryText: { color: "#0F172A", fontWeight: "700" },
  error: { color: "#B91C1C", fontSize: 15, marginBottom: 8 },
  success: { color: "#15803D", fontSize: 15, marginBottom: 8, fontWeight: "600" },
  muted: { color: "#64748B", marginTop: 8 },
  row: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 8 },
  name: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 2, fontSize: 14 },
});
