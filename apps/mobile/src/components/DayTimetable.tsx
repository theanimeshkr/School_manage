import { Pressable, StyleSheet, Text, View } from "react-native";
import { WEEKDAYS, type TimetableView, type Weekday } from "../types/timetable";

export function DayChips({
  selected,
  onSelect,
}: {
  selected: Weekday;
  onSelect: (day: Exclude<Weekday, "SUN">) => void;
}) {
  return (
    <View style={styles.chips}>
      {WEEKDAYS.map((day) => {
        const on = selected === day.id;
        return (
          <Pressable
            key={day.id}
            onPress={() => onSelect(day.id)}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{day.short}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function DayEntries({
  view,
  weekday,
  variant,
}: {
  view: TimetableView;
  weekday: Weekday;
  variant: "teacher" | "student";
}) {
  const day = view.days.find((row) => row.weekday === weekday);
  const entries = day?.entries ?? [];
  if (entries.length === 0) {
    return <Text style={styles.empty}>No classes scheduled</Text>;
  }
  return (
    <View>
      {entries.map((entry) => (
        <View key={entry.id} style={styles.card}>
          <Text style={styles.time}>
            {entry.period.startTime} – {entry.period.endTime}
          </Text>
          <Text style={styles.subject}>{entry.subject.name}</Text>
          <Text style={styles.meta}>
            {variant === "teacher"
              ? `Class ${entry.class.name} — ${entry.section.name}`
              : `Teacher: ${entry.teacher.fullName}`}
          </Text>
          {entry.assignmentMissing ? (
            <Text style={styles.warn}>Assignment no longer exists</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: "#0F172A" },
  chipText: { color: "#334155", fontWeight: "600" },
  chipTextOn: { color: "#fff" },
  empty: { color: "#64748B", fontSize: 16, marginTop: 12 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 8 },
  time: { fontSize: 14, fontWeight: "700", color: "#64748B" },
  subject: { fontSize: 17, fontWeight: "700", color: "#0F172A", marginTop: 4 },
  meta: { color: "#64748B", marginTop: 4, fontSize: 15 },
  warn: { color: "#B45309", marginTop: 6, fontSize: 13 },
});
