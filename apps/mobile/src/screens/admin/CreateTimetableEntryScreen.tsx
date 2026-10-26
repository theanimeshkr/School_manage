import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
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
import type { PeriodDefinition, TimetableAssignmentOption, Weekday } from "../../types/timetable";
import { WEEKDAYS } from "../../types/timetable";

type Props = NativeStackScreenProps<MoreStackParamList, "CreateTimetableEntry">;

export function CreateTimetableEntryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const { params } = useRoute<Props["route"]>();
  const [weekday, setWeekday] = useState<Exclude<Weekday, "SUN">>(params.weekday ?? "MON");
  const [periodId, setPeriodId] = useState<string | null>(params.periodId ?? null);
  const [assignmentId, setAssignmentId] = useState<string | null>(params.teacherAssignmentId ?? null);
  const [periods, setPeriods] = useState<PeriodDefinition[]>([]);
  const [assignments, setAssignments] = useState<TimetableAssignmentOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(params.slotId);

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const [p, a] = await Promise.all([
          api.listPeriods(token, { status: "ACTIVE" }),
          api.listTimetableAssignments(token, params.academicYearId, params.sectionId),
        ]);
        setPeriods(p.periods);
        setAssignments(a.assignments);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load options.");
      }
    })();
  }, [params.academicYearId, params.sectionId]);

  const selected = assignments.find((row) => row.id === assignmentId);

  async function save() {
    if (!periodId || !assignmentId) {
      setError("Select day, period, and teacher assignment.");
      return;
    }
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      if (params.slotId) {
        await api.updateTimetableSlot(token, params.slotId, {
          weekday,
          periodId,
          teacherAssignmentId: assignmentId,
        });
      } else {
        await api.createTimetableSlot(token, {
          academicYearId: params.academicYearId,
          teacherAssignmentId: assignmentId,
          periodId,
          weekday,
        });
      }
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the timetable entry.");
    } finally {
      setSaving(false);
    }
  }

  function Chip({
    label,
    selected: on,
    onPress,
  }: {
    label: string;
    selected: boolean;
    onPress: () => void;
  }) {
    return (
      <Pressable
        onPress={onPress}
        style={[styles.chip, on && styles.chipOn]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
      >
        <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        Class {params.className} — {params.sectionName}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Day</Text>
      <View style={styles.chips}>
        {WEEKDAYS.map((day) => (
          <Chip key={day.id} label={day.label} selected={weekday === day.id} onPress={() => setWeekday(day.id)} />
        ))}
      </View>

      <Text style={styles.label}>Period</Text>
      <View style={styles.chips}>
        {periods.map((period) => (
          <Chip
            key={period.id}
            label={`${period.name} ${period.startTime}–${period.endTime}`}
            selected={periodId === period.id}
            onPress={() => setPeriodId(period.id)}
          />
        ))}
      </View>

      <Text style={styles.label}>Teacher assignment</Text>
      {assignments.length === 0 ? (
        <Text style={styles.meta}>No assignments for this section in this year.</Text>
      ) : (
        assignments.map((row) => (
          <Pressable
            key={row.id}
            style={[styles.card, assignmentId === row.id && styles.cardOn]}
            onPress={() => setAssignmentId(row.id)}
          >
            <Text style={styles.subject}>{row.subject.name}</Text>
            <Text style={styles.meta}>{row.teacher.fullName}</Text>
          </Pressable>
        ))
      )}
      {selected ? (
        <Text style={styles.confirm}>
          {selected.subject.name} · {selected.teacher.fullName}
        </Text>
      ) : null}

      <Pressable
        style={[styles.btn, saving && styles.disabled]}
        onPress={() => {
          Alert.alert(editing ? "Save changes?" : "Add this class?", undefined, [
            { text: "Cancel", style: "cancel" },
            { text: "Save", onPress: () => void save() },
          ]);
        }}
        disabled={saving}
      >
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{editing ? "Save" : "Add class"}</Text>}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  lead: { fontSize: 16, color: "#64748B", marginBottom: 8 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: "#0F172A" },
  chipText: { color: "#334155", fontWeight: "600", fontSize: 13 },
  chipTextOn: { color: "#fff" },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 8 },
  cardOn: { borderWidth: 2, borderColor: "#0F172A" },
  subject: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 15 },
  confirm: { marginTop: 8, fontSize: 15, fontWeight: "600", color: "#0F172A" },
  error: { color: "#B91C1C" },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  disabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
