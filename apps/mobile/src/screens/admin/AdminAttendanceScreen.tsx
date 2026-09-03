import { useEffect, useMemo, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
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
import { calendarDateInTimeZone } from "../../lib/dates";
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken, loadSession } from "../../session";
import type { AcademicYear } from "../../types/academic";
import type { AttendanceSheet } from "../../types/attendance";
import type { CatalogClass } from "../../types/catalog";

export function AdminAttendanceScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<CatalogClass[]>([]);
  const [yearId, setYearId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [sheet, setSheet] = useState<AttendanceSheet | null>(null);
  const [local, setLocal] = useState<Record<string, ReturnType<typeof defaultLocalStatus>>>({});
  const [initial, setInitial] = useState<Record<string, ReturnType<typeof defaultLocalStatus>>>({});
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const sections = useMemo(
    () => classes.find((row) => row.id === classId)?.sections ?? [],
    [classes, classId],
  );

  const dirty = useMemo(
    () => Object.keys(local).some((id) => local[id] !== initial[id]),
    [local, initial],
  );

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      const session = await loadSession();
      if (!token) return;
      try {
        const [y, c] = await Promise.all([
          api.listAcademicYears(token, { status: "ALL" }),
          api.listManagedClasses(token),
        ]);
        setYears(y.academicYears);
        setClasses(c.classes);
        const active = y.academicYears.find((row) => row.status === "ACTIVE") ?? y.academicYears[0];
        if (active) setYearId(active.id);
        const tz = session?.membership.timezone ?? "Asia/Kolkata";
        setDate(calendarDateInTimeZone(tz));
      } catch {
        setCatalogError("Could not load years and classes. Check your connection.");
      }
    })();
  }, []);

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

  function applySheet(next: AttendanceSheet) {
    const map: Record<string, ReturnType<typeof defaultLocalStatus>> = {};
    for (const row of next.students) map[row.studentId] = defaultLocalStatus(row.status);
    setSheet(next);
    setLocal(map);
    setInitial(map);
    setDate(next.date);
    setYearId(next.academicYear.id);
    setClassId(next.class.id);
    setSectionId(next.section.id);
  }

  async function loadSheet() {
    if (!yearId || !classId || !sectionId || !date.trim()) {
      setError("Select academic year, class, section, and date.");
      return;
    }
    const token = await getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    setSavedMessage(null);
    try {
      const res = await api.getAttendanceSheet(token, {
        academicYearId: yearId,
        classId,
        sectionId,
        date: date.trim(),
      });
      applySheet(res.sheet);
    } catch (e) {
      setSheet(null);
      setError(e instanceof Error ? e.message : "Could not load attendance.");
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (saving || !sheet?.canMark || !yearId || !classId || !sectionId) return;
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveAttendanceSheet(token, {
        academicYearId: yearId,
        classId,
        sectionId,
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

  const rows =
    sheet?.students.map((row) => ({
      ...row,
      status: local[row.studentId] ?? defaultLocalStatus(row.status),
    })) ?? [];

  function Chip({
    label,
    selected,
    onPress,
  }: {
    label: string;
    selected: boolean;
    onPress: () => void;
  }) {
    return (
      <Pressable
        onPress={onPress}
        style={[styles.chip, selected && styles.chipOn]}
        accessibilityRole="button"
        accessibilityState={{ selected }}
      >
        <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {catalogError ? <Text style={styles.error}>{catalogError}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {savedMessage ? <Text style={styles.success}>{savedMessage}</Text> : null}

      <Text style={styles.label}>Academic year</Text>
      <View style={styles.chips}>
        {years.map((year) => (
          <Chip
            key={year.id}
            label={year.name}
            selected={yearId === year.id}
            onPress={() => setYearId(year.id)}
          />
        ))}
      </View>

      <Text style={styles.label}>Class</Text>
      <View style={styles.chips}>
        {classes.map((klass) => (
          <Chip
            key={klass.id}
            label={klass.name}
            selected={classId === klass.id}
            onPress={() => {
              setClassId(klass.id);
              setSectionId(null);
              setSheet(null);
            }}
          />
        ))}
      </View>

      <Text style={styles.label}>Section</Text>
      <View style={styles.chips}>
        {sections.map((section) => (
          <Chip
            key={section.id}
            label={section.name}
            selected={sectionId === section.id}
            onPress={() => {
              setSectionId(section.id);
              setSheet(null);
            }}
          />
        ))}
      </View>

      <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
      <TextInput
        style={styles.input}
        value={date}
        onChangeText={setDate}
        placeholder="YYYY-MM-DD"
        placeholderTextColor="#94A3B8"
        autoCapitalize="none"
      />

      <Pressable style={styles.secondary} onPress={() => void loadSheet()}>
        <Text style={styles.secondaryText}>Load attendance</Text>
      </Pressable>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.muted}>Loading sheet…</Text>
        </View>
      ) : sheet ? (
        <>
          <Text style={styles.h1}>{sheetHeading(sheet)}</Text>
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
                  disabled={!sheet.canMark || saving}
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
            disabled={!sheet.canMark}
            onPress={() => void save()}
          />
          {!sheet.canMark ? <Text style={styles.muted}>This sheet is read-only.</Text> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#F1F5F9" },
  content: { padding: 16, paddingBottom: 40 },
  center: { alignItems: "center", paddingVertical: 24, gap: 8 },
  h1: { fontSize: 18, fontWeight: "700", color: "#0F172A", marginBottom: 8 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: "#0F172A" },
  chipText: { color: "#334155", fontWeight: "600" },
  chipTextOn: { color: "#fff" },
  secondary: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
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
