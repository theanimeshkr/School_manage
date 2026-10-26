import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useEffect, useMemo, useRef, useState } from "react";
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
import type { ClassOption } from "../../types/student";

type YearOption = { id: string; name: string; status: string };
type SubjectOption = { id: string; name: string; code: string };

export function CreateTeacherAssignmentScreen({ teacherId }: { teacherId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<TeachersStackParamList>>();
  const allowLeave = useRef(false);
  const [teacherName, setTeacherName] = useState("");
  const [canAssign, setCanAssign] = useState(true);
  const [years, setYears] = useState<YearOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [yearId, setYearId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sections = useMemo(
    () => classes.find((c) => c.id === classId)?.sections ?? [],
    [classes, classId],
  );
  const dirty = Boolean(yearId || classId || sectionId || subjectId);

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        setError(null);
        const [t, y, c, s] = await Promise.all([
          api.getTeacher(token, teacherId),
          api.listAcademicYears(token),
          api.listClasses(token),
          api.listSubjects(token),
        ]);
        setTeacherName(t.teacher.fullName);
        setCanAssign(t.teacher.accountStatus === "ACTIVE");
        setYears(y.academicYears.filter((row) => row.status !== "CLOSED"));
        setClasses(c.classes);
        setSubjects(s.subjects);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load assignment options.");
      } finally {
        setLoading(false);
      }
    })();
  }, [teacherId]);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (allowLeave.current || !dirty || saving) return;
      e.preventDefault();
      Alert.alert("Discard assignment?", "The selection you made will be lost.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation, saving]);

  const yearName = years.find((y) => y.id === yearId)?.name;
  const className = classes.find((c) => c.id === classId)?.name;
  const sectionName = sections.find((s) => s.id === sectionId)?.name;
  const subjectName = subjects.find((s) => s.id === subjectId)?.name;
  const ready = Boolean(yearId && classId && sectionId && subjectId && canAssign);

  async function submit() {
    if (saving || !ready || !yearId || !classId || !sectionId || !subjectId) return;
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await api.addTeacherAssignment(token, teacherId, {
        academicYearId: yearId,
        classId,
        sectionId,
        subjectId,
      });
      allowLeave.current = true;
      Alert.alert("Teacher assigned", `${teacherName} is now assigned to ${subjectName}.`, [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add the assignment.");
    } finally {
      setSaving(false);
    }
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

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!canAssign ? (
        <Text style={styles.muted}>Activate this teacher before adding assignments.</Text>
      ) : (
        <>
          <Text style={styles.label}>1. Academic year</Text>
          <View style={styles.chips}>
            {years.map((y) => (
              <Chip key={y.id} label={y.name} selected={yearId === y.id} onPress={() => setYearId(y.id)} />
            ))}
          </View>
          {years.length === 0 ? <Text style={styles.muted}>No open academic years.</Text> : null}

          <Text style={styles.label}>2. Class</Text>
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
          {classes.length === 0 ? <Text style={styles.muted}>No active classes.</Text> : null}

          <Text style={styles.label}>3. Section</Text>
          <View style={styles.chips}>
            {sections.map((s) => (
              <Chip
                key={s.id}
                label={s.name}
                selected={sectionId === s.id}
                onPress={() => setSectionId(s.id)}
              />
            ))}
          </View>
          {classId && sections.length === 0 ? (
            <Text style={styles.muted}>No active sections in this class.</Text>
          ) : null}

          <Text style={styles.label}>4. Subject</Text>
          <View style={styles.chips}>
            {subjects.map((s) => (
              <Chip
                key={s.id}
                label={s.name}
                selected={subjectId === s.id}
                onPress={() => setSubjectId(s.id)}
              />
            ))}
          </View>
          {subjects.length === 0 ? <Text style={styles.muted}>No active subjects.</Text> : null}

          {ready ? (
            <View style={styles.card}>
              <Text style={styles.section}>Confirm assignment</Text>
              <Text style={styles.confirmLabel}>Teacher</Text>
              <Text style={styles.confirmValue}>{teacherName}</Text>
              <Text style={styles.confirmLabel}>Subject</Text>
              <Text style={styles.confirmValue}>{subjectName}</Text>
              <Text style={styles.confirmLabel}>Class</Text>
              <Text style={styles.confirmValue}>{className}</Text>
              <Text style={styles.confirmLabel}>Section</Text>
              <Text style={styles.confirmValue}>{sectionName}</Text>
              <Text style={styles.confirmLabel}>Academic Year</Text>
              <Text style={styles.confirmValue}>{yearName}</Text>
            </View>
          ) : null}

          <Pressable
            style={[styles.btn, (!ready || saving) && styles.btnDisabled]}
            onPress={() => void submit()}
            disabled={!ready || saving}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Assign Teacher</Text>}
          </Pressable>
        </>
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
    backgroundColor: "transparent",
    gap: 8,
  },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 12 },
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
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginTop: 20 },
  section: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 8,
    textTransform: "uppercase",
  },
  confirmLabel: { fontSize: 13, color: "#64748B", marginTop: 10 },
  confirmValue: { fontSize: 18, fontWeight: "700", color: "#0F172A", marginTop: 2 },
  muted: { color: "#64748B" },
  error: { color: "#B91C1C", fontSize: 15, marginBottom: 8 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
