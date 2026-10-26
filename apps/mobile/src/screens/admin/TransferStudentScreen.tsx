import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../api";
import type { StudentsStackParamList } from "../../navigation/students";
import { getAccessToken } from "../../session";
import type { ClassOption, StudentDetails } from "../../types/student";

type YearOption = { id: string; name: string; status: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatCalendarDate(value: string | null | undefined) {
  if (!value) return "Present";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return value;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

export function TransferStudentScreen({ studentId }: { studentId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<StudentsStackParamList>>();
  const [student, setStudent] = useState<StudentDetails | null>(null);
  const [years, setYears] = useState<YearOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [yearId, setYearId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [effectiveDate, setEffectiveDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sections = useMemo(
    () => classes.find((c) => c.id === classId)?.sections ?? [],
    [classes, classId],
  );

  const dirty = Boolean(classId || sectionId || effectiveDate.trim());

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        const [s, y, c] = await Promise.all([
          api.getStudent(token, studentId),
          api.listAcademicYears(token),
          api.listClasses(token),
        ]);
        setStudent(s.student);
        setYears(y.academicYears.filter((row) => row.status !== "CLOSED"));
        setClasses(c.classes);
        if (s.student.currentEnrollment) {
          setYearId(s.student.currentEnrollment.academicYearId);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load transfer details.");
      } finally {
        setLoading(false);
      }
    })();
  }, [studentId]);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty || saving || done) return;
      e.preventDefault();
      Alert.alert("Discard transfer?", "The destination you selected will not be saved.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation, saving, done]);

  const current = student?.currentEnrollment;
  const destClass = classes.find((c) => c.id === classId);
  const destSection = sections.find((s) => s.id === sectionId);

  function confirm() {
    if (saving) return;
    if (!yearId || !classId || !sectionId) {
      setError("Select academic year, class, and section.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate.trim())) {
      setError("Enter the effective date as YYYY-MM-DD.");
      return;
    }
    if (
      current &&
      yearId === current.academicYearId &&
      classId === current.classId &&
      sectionId === current.sectionId
    ) {
      setError("Choose a different class or section.");
      return;
    }

    Alert.alert(
      "Confirm transfer?",
      `Transfer:\n${current?.className ?? ""}-${current?.sectionName ?? ""}\n→\n${destClass?.name ?? ""}-${destSection?.name ?? ""}\n\nEffective:\n${formatCalendarDate(effectiveDate.trim())}`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Transfer", onPress: () => void submit() },
      ],
    );
  }

  async function submit() {
    if (saving || !yearId || !classId || !sectionId) return;
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await api.transferStudent(token, studentId, {
        academicYearId: yearId,
        classId,
        sectionId,
        effectiveDate: effectiveDate.trim(),
      });
      setDone(true);
      Alert.alert("Student transferred", "The previous enrollment was kept in history.");
      navigation.goBack();
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not transfer this student.";
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading…</Text>
      </View>
    );
  }

  if (!current) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>No active enrollment</Text>
        <Text style={styles.muted}>A student must have a current enrollment before transfer.</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {student ? <Text style={styles.name}>{student.fullName}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.section}>Current enrollment</Text>
        <View style={styles.card}>
          <Text style={styles.value}>
            {current.className} • Section {current.sectionName}
          </Text>
          <Text style={styles.meta}>Academic year {current.academicYearName}</Text>
          <Text style={styles.meta}>
            {formatCalendarDate(current.startDate)} → {formatCalendarDate(current.endDate)}
          </Text>
        </View>

        <Text style={styles.section}>Transfer to</Text>
        <Text style={styles.label}>Academic year</Text>
        <View style={styles.chips}>
          {years.map((y) => (
            <Chip key={y.id} label={y.name} selected={yearId === y.id} onPress={() => setYearId(y.id)} />
          ))}
        </View>

        <Text style={styles.label}>Class</Text>
        <View style={styles.chips}>
          {classes.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              selected={classId === c.id}
              onPress={() => {
                setClassId(c.id);
                setSectionId(null);
              }}
            />
          ))}
        </View>

        <Text style={styles.label}>Section</Text>
        <View style={styles.chips}>
          {sections.map((s) => (
            <Chip key={s.id} label={s.name} selected={sectionId === s.id} onPress={() => setSectionId(s.id)} />
          ))}
        </View>

        <Text style={styles.label}>Effective date</Text>
        <TextInput
          style={styles.input}
          value={effectiveDate}
          onChangeText={setEffectiveDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor="#94A3B8"
          keyboardType="numbers-and-punctuation"
          editable={!saving}
        />

        <Pressable
          style={[styles.btn, saving && styles.btnDisabled]}
          onPress={confirm}
          disabled={saving}
          accessibilityRole="button"
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Confirm transfer</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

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

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 8,
  },
  muted: { color: "#64748B", textAlign: "center" },
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  name: { fontSize: 18, fontWeight: "700", color: "#0F172A", marginBottom: 12 },
  error: { color: "#B91C1C", marginBottom: 12, fontSize: 15 },
  section: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 8,
    marginTop: 8,
    textTransform: "uppercase",
  },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginBottom: 16 },
  value: { fontSize: 17, color: "#0F172A" },
  meta: { fontSize: 14, color: "#64748B", marginTop: 4 },
  label: { fontSize: 13, fontWeight: "600", color: "#64748B", marginBottom: 6, marginTop: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  chip: {
    backgroundColor: "#fff",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  chipOn: { backgroundColor: "#0F172A", borderColor: "#0F172A" },
  chipText: { color: "#0F172A", fontWeight: "600" },
  chipTextOn: { color: "#fff" },
  input: {
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 17,
    color: "#0F172A",
  },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
