import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";
import type {
  AttendanceStatus,
  StudentAttendanceMe,
  StudentAttendanceRecord,
} from "../../types/attendance";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatCalendarDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return value;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

function statusLabel(status: AttendanceStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function statusColor(status: AttendanceStatus) {
  switch (status) {
    case "PRESENT":
      return { bg: "#DCFCE7", fg: "#166534" };
    case "ABSENT":
      return { bg: "#FEE2E2", fg: "#991B1B" };
    case "LATE":
      return { bg: "#FEF3C7", fg: "#92400E" };
    case "EXCUSED":
      return { bg: "#E0E7FF", fg: "#3730A3" };
    case "HOLIDAY":
      return { bg: "#E2E8F0", fg: "#334155" };
    default:
      return { bg: "#E2E8F0", fg: "#334155" };
  }
}

export function StudentAttendanceScreen() {
  const [data, setData] = useState<StudentAttendanceMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      setError(null);
      const res = await api.getMyAttendance(token);
      setData(res);
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not load attendance.";
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  const contextLine = useMemo(() => {
    if (!data?.records?.length) return null;
    const first = data.records[0];
    const yearIds = new Set(data.records.map((r) => r.academicYearId));
    const yearPart =
      yearIds.size === 1
        ? `Academic year: ${first.academicYearName}`
        : "Multiple academic years";
    return `${yearPart} • Class ${first.className} • Section ${first.sectionName}`;
  }, [data]);

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading attendance…</Text>
      </View>
    );
  }

  if (error && !data) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load attendance</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable
          style={styles.btn}
          onPress={() => {
            setLoading(true);
            void load();
          }}
          accessibilityRole="button"
          accessibilityLabel="Try again"
        >
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const summary = data?.summary;
  const records = data?.records ?? [];

  return (
    <FlatList
      style={styles.wrap}
      contentContainerStyle={styles.content}
      data={records}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
        />
      }
      ListHeaderComponent={
        <View>
          <Text style={styles.title}>My attendance</Text>
          {contextLine ? <Text style={styles.meta}>{contextLine}</Text> : null}
          {error ? <Text style={styles.banner}>{error}</Text> : null}

          {summary ? (
            <View style={styles.summaryCard}>
              <View style={styles.pctRow}>
                <Text style={styles.pctValue}>
                  {summary.percentage === null ? "—" : `${summary.percentage}%`}
                </Text>
                <Text style={styles.pctLabel}>Present rate</Text>
              </View>
              <View style={styles.statGrid}>
                <Stat label="Records" value={summary.total} />
                <Stat label="Present" value={summary.PRESENT} />
                <Stat label="Absent" value={summary.ABSENT} />
                <Stat label="Late" value={summary.LATE} />
                <Stat label="Excused" value={summary.EXCUSED} />
                {summary.HOLIDAY > 0 ? <Stat label="Holiday" value={summary.HOLIDAY} /> : null}
              </View>
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>History</Text>
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>No attendance records yet.</Text>
      }
      renderItem={({ item }) => <HistoryRow item={item} />}
    />
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function HistoryRow({ item }: { item: StudentAttendanceRecord }) {
  const colors = statusColor(item.status);
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowDate}>{formatCalendarDate(item.date)}</Text>
        <Text style={styles.rowPlace}>
          {item.academicYearName} • Class {item.className} • Section {item.sectionName}
        </Text>
      </View>
      <View style={[styles.badge, { backgroundColor: colors.bg }]}>
        <Text style={[styles.badgeText, { color: colors.fg }]}>{statusLabel(item.status)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40, flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 8,
  },
  title: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, marginBottom: 12, fontSize: 15 },
  muted: { color: "#64748B", textAlign: "center" },
  banner: {
    color: "#B91C1C",
    backgroundColor: "#FEE2E2",
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  btn: {
    marginTop: 8,
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 140,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  btnText: { color: "#fff", fontWeight: "600" },
  summaryCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  pctRow: { marginBottom: 14 },
  pctValue: { fontSize: 32, fontWeight: "700", color: "#0F172A" },
  pctLabel: { color: "#64748B", marginTop: 2, fontSize: 14 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: {
    minWidth: "28%",
    flexGrow: 1,
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  statValue: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  statLabel: { color: "#64748B", marginTop: 2, fontSize: 13 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 10,
  },
  empty: { fontSize: 16, color: "#64748B", marginTop: 8, textAlign: "center" },
  row: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  rowMain: { flex: 1 },
  rowDate: { fontSize: 16, fontWeight: "600", color: "#0F172A" },
  rowPlace: { color: "#64748B", marginTop: 4, fontSize: 14 },
  badge: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  badgeText: { fontSize: 13, fontWeight: "700" },
});
