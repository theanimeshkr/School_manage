import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import type { AcademicYear } from "../../types/academic";
import type { CatalogClass } from "../../types/catalog";
import type { PeriodDefinition, TimetableSlot, TimetableView, Weekday } from "../../types/timetable";
import { WEEKDAYS } from "../../types/timetable";

export function AdminTimetableScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<CatalogClass[]>([]);
  const [periods, setPeriods] = useState<PeriodDefinition[]>([]);
  const [yearId, setYearId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [view, setView] = useState<TimetableView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sections = useMemo(
    () => classes.find((row) => row.id === classId)?.sections ?? [],
    [classes, classId],
  );
  const selectedYear = years.find((row) => row.id === yearId);
  const canEdit = selectedYear?.status !== "CLOSED";
  const className = classes.find((row) => row.id === classId)?.name ?? "";
  const sectionName = sections.find((row) => row.id === sectionId)?.name ?? "";

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const [y, c, p] = await Promise.all([
          api.listAcademicYears(token, { status: "ALL" }),
          api.listManagedClasses(token),
          api.listPeriods(token, { status: "ALL" }),
        ]);
        setYears(y.academicYears);
        setClasses(c.classes);
        setPeriods(p.periods);
        const active = y.academicYears.find((row) => row.status === "ACTIVE") ?? y.academicYears[0];
        if (active) setYearId(active.id);
      } catch {
        setError("Could not load years, classes, or periods.");
      }
    })();
  }, []);

  const loadGrid = useCallback(async () => {
    if (!yearId || !sectionId) return;
    const token = await getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSectionTimetable(token, sectionId, yearId);
      setView(res.timetable);
    } catch (e) {
      setView(null);
      setError(e instanceof Error ? e.message : "Could not load timetable.");
    } finally {
      setLoading(false);
    }
  }, [yearId, sectionId]);

  useFocusEffect(
    useCallback(() => {
      void loadGrid();
    }, [loadGrid]),
  );

  function slotAt(weekday: Weekday, periodId: string): TimetableSlot | undefined {
    return view?.days.find((day) => day.weekday === weekday)?.entries.find((row) => row.period.id === periodId);
  }

  function onCell(weekday: Exclude<Weekday, "SUN">, period: PeriodDefinition) {
    if (!yearId || !sectionId) return;
    const existing = slotAt(weekday, period.id);
    if (existing) {
      const buttons: Array<{ text: string; style?: "cancel" | "destructive"; onPress?: () => void }> = [
        { text: "Close", style: "cancel" },
      ];
      if (canEdit) {
        buttons.push({
          text: "Change",
          onPress: () =>
            navigation.navigate("CreateTimetableEntry", {
              academicYearId: yearId,
              sectionId,
              className,
              sectionName,
              weekday,
              periodId: period.id,
              slotId: existing.id,
              teacherAssignmentId: existing.teacherAssignmentId,
            }),
        });
        buttons.push({
          text: "Remove",
          style: "destructive",
          onPress: () => {
            Alert.alert("Remove this class?", `${existing.subject.name} on ${existing.weekdayLabel} will be removed.`, [
              { text: "Cancel", style: "cancel" },
              {
                text: "Remove",
                style: "destructive",
                onPress: () => void removeSlot(existing.id),
              },
            ]);
          },
        });
      }
      Alert.alert(
        existing.subject.name,
        `${existing.period.startTime} – ${existing.period.endTime}\n${existing.teacher.fullName}`,
        buttons,
      );
      return;
    }
    if (!canEdit || period.status !== "ACTIVE") return;
    navigation.navigate("CreateTimetableEntry", {
      academicYearId: yearId,
      sectionId,
      className,
      sectionName,
      weekday,
      periodId: period.id,
    });
  }

  async function removeSlot(slotId: string) {
    const token = await getAccessToken();
    if (!token) return;
    try {
      await api.deleteTimetableSlot(token, slotId);
      await loadGrid();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove the class.");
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

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.label}>Academic year</Text>
      <View style={styles.chips}>
        {years.map((year) => (
          <Chip
            key={year.id}
            label={year.name}
            selected={yearId === year.id}
            onPress={() => {
              setYearId(year.id);
              setView(null);
            }}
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
              setView(null);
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
            onPress={() => setSectionId(section.id)}
          />
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} />
      ) : view && yearId && sectionId ? (
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>
            <View style={styles.row}>
              <View style={styles.periodCol}>
                <Text style={styles.head}> </Text>
              </View>
              {WEEKDAYS.map((day) => (
                <View key={day.id} style={styles.cell}>
                  <Text style={styles.head}>{day.short}</Text>
                </View>
              ))}
            </View>
            {periods.map((period) => (
              <View key={period.id} style={styles.row}>
                <View style={styles.periodCol}>
                  <Text style={styles.periodName}>{period.name}</Text>
                  <Text style={styles.periodTime}>
                    {period.startTime}–{period.endTime}
                  </Text>
                </View>
                {WEEKDAYS.map((day) => {
                  const slot = slotAt(day.id, period.id);
                  return (
                    <Pressable
                      key={day.id}
                      style={[styles.cell, styles.slot, slot ? styles.slotOn : null]}
                      onPress={() => onCell(day.id, period)}
                    >
                      <Text style={[styles.slotText, slot ? styles.slotTextOn : null]} numberOfLines={2}>
                        {slot ? slot.subject.code || slot.subject.name : period.status === "ACTIVE" && canEdit ? "+" : " "}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : (
        <Text style={styles.muted}>Select year, class, and section.</Text>
      )}
      {!canEdit && view ? <Text style={styles.muted}>This academic year is closed. The timetable is read-only.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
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
  error: { color: "#B91C1C", marginBottom: 8 },
  muted: { color: "#64748B", marginTop: 16 },
  loader: { marginTop: 24 },
  row: { flexDirection: "row", alignItems: "stretch" },
  periodCol: { width: 88, paddingVertical: 8, paddingRight: 6, justifyContent: "center" },
  periodName: { fontSize: 12, fontWeight: "700", color: "#0F172A" },
  periodTime: { fontSize: 10, color: "#64748B" },
  cell: { width: 72, minHeight: 52, padding: 4, justifyContent: "center" },
  head: { fontSize: 12, fontWeight: "700", color: "#64748B", textAlign: "center" },
  slot: { backgroundColor: "#E2E8F0", borderRadius: 8, margin: 2 },
  slotOn: { backgroundColor: "#0F172A" },
  slotText: { fontSize: 11, fontWeight: "700", color: "#64748B", textAlign: "center" },
  slotTextOn: { color: "#fff" },
});
