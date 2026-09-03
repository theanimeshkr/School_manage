import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";
import type { AdminDashboard } from "../../types/admin";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: AdminDashboard };

export function AdminDashboardScreen() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setState({ status: "error", message: "You are not signed in." });
      return;
    }
    try {
      const { dashboard } = await api.adminDashboard(token);
      setState({ status: "ready", data: dashboard });
    } catch (e) {
      const message =
        e instanceof Error && e.message === "Network request failed"
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not load the dashboard.";
      setState({ status: "error", message });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (state.status === "loading") {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading school overview…</Text>
      </View>
    );
  }

  if (state.status === "error") {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load dashboard</Text>
        <Text style={styles.muted}>{state.message}</Text>
        <Pressable style={styles.btn} onPress={load} accessibilityRole="button">
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const d = state.data;
  const att = d.attendanceToday;

  return (
    <ScrollView
      style={styles.wrap}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={styles.school}>{d.school.name}</Text>
      <Text style={styles.muted}>
        {d.today} · {d.school.timezone}
      </Text>

      <View style={styles.row}>
        <Stat label="Students" value={d.totals.students} />
        <Stat label="Teachers" value={d.totals.teachers} />
        <Stat label="Classes" value={d.totals.activeClasses} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Today’s attendance</Text>
        {att.expected === 0 ? (
          <Text style={styles.empty}>No students are enrolled for today.</Text>
        ) : (
          <>
            <Text style={styles.body}>
              {att.marked} of {att.expected} marked · {att.unmarked} still open
            </Text>
            <Text style={styles.muted}>
              Present {att.byStatus.PRESENT} · Absent {att.byStatus.ABSENT} · Late{" "}
              {att.byStatus.LATE} · Excused {att.byStatus.EXCUSED}
            </Text>
          </>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pending leave</Text>
        {d.pendingLeaveCount === 0 ? (
          <Text style={styles.empty}>No leave requests waiting.</Text>
        ) : (
          <Text style={styles.body}>
            {d.pendingLeaveCount} request{d.pendingLeaveCount === 1 ? "" : "s"} to review
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent notices</Text>
        {d.recentNotices.length === 0 ? (
          <Text style={styles.empty}>No notices yet.</Text>
        ) : (
          d.recentNotices.map((n) => (
            <View key={n.id} style={styles.noticeRow}>
              <Text style={styles.body}>{n.title}</Text>
              <Text style={styles.muted}>{n.status === "PUBLISHED" ? "Published" : n.status}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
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

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#F1F5F9" },
  content: { padding: 16, paddingBottom: 32 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F1F5F9",
    gap: 12,
  },
  school: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  muted: { color: "#64748B", marginTop: 4, textAlign: "center" },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  row: { flexDirection: "row", gap: 8, marginTop: 16 },
  stat: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
  statValue: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  statLabel: { color: "#64748B", marginTop: 4, fontSize: 13 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#0F172A", marginBottom: 8 },
  body: { fontSize: 16, color: "#334155" },
  empty: { fontSize: 16, color: "#64748B" },
  noticeRow: { marginBottom: 10 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 160,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
