import { useMemo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { AttendanceSheet, AttendanceStatus } from "../types/attendance";

const STATUSES: Array<Exclude<AttendanceStatus, "HOLIDAY">> = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];

export function defaultLocalStatus(
  status: AttendanceStatus | null,
): Exclude<AttendanceStatus, "HOLIDAY"> {
  if (status && status !== "HOLIDAY") return status;
  return "PRESENT";
}

export function AttendanceSummaryBar(props: {
  students: Array<{ status: Exclude<AttendanceStatus, "HOLIDAY"> | null }>;
}) {
  const counts = useMemo(() => {
    const next = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0, total: props.students.length };
    for (const row of props.students) {
      if (row.status) next[row.status] += 1;
    }
    return next;
  }, [props.students]);

  return (
    <View style={styles.summary}>
      <Text style={styles.summaryText}>Present: {counts.PRESENT}</Text>
      <Text style={styles.summaryText}>Absent: {counts.ABSENT}</Text>
      <Text style={styles.summaryText}>Late: {counts.LATE}</Text>
      <Text style={styles.summaryText}>Excused: {counts.EXCUSED}</Text>
      <Text style={styles.summaryTotal}>Total: {counts.total}</Text>
    </View>
  );
}

export function StatusPicker({
  value,
  onChange,
  disabled,
}: {
  value: Exclude<AttendanceStatus, "HOLIDAY">;
  onChange: (status: Exclude<AttendanceStatus, "HOLIDAY">) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.statuses}>
      {STATUSES.map((status) => {
        const on = value === status;
        return (
          <Pressable
            key={status}
            onPress={() => onChange(status)}
            disabled={disabled}
            style={[styles.statusChip, on && styles.statusChipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled }}
          >
            <Text style={[styles.statusText, on && styles.statusTextOn]}>{status}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SaveAttendanceButton({
  submitting,
  disabled,
  onPress,
}: {
  submitting: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.btn, (submitting || disabled) && styles.btnDisabled]}
      onPress={onPress}
      disabled={submitting || disabled}
      accessibilityRole="button"
    >
      {submitting ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={styles.btnText}>Save attendance</Text>
      )}
    </Pressable>
  );
}

export function sheetHeading(sheet: AttendanceSheet) {
  return `Class ${sheet.class.name} — ${sheet.section.name}`;
}

const styles = StyleSheet.create({
  summary: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 2,
  },
  summaryText: { fontSize: 15, color: "#334155" },
  summaryTotal: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginTop: 4 },
  statuses: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  statusChip: {
    paddingHorizontal: 10,
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
  },
  statusChipOn: { backgroundColor: "#0F172A" },
  statusText: { fontSize: 12, fontWeight: "700", color: "#334155" },
  statusTextOn: { color: "#fff" },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
