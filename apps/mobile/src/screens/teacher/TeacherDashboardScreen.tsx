import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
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
import type { TeacherDashboard } from "../../types/teacher";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: TeacherDashboard };

export function TeacherDashboardScreen({ onLogout }: { onLogout: () => void }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setState({ status: "error", message: "You are not signed in." });
      return;
    }
    try {
      const { dashboard } = await api.teacherDashboard(token);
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

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (state.status === "loading") {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading your teaching overview…</Text>
      </View>
    );
  }

  if (state.status === "error") {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load dashboard</Text>
        <Text style={styles.muted}>{state.message}</Text>
        <Pressable style={styles.btn} onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const d = state.data;

  return (
    <ScrollView
      style={styles.wrap}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
    >
      <Text style={styles.welcome}>Welcome, {d.teacher.fullName}</Text>
      {d.academicYear ? (
        <>
          <Text style={styles.yearLabel}>Current academic year</Text>
          <Text style={styles.yearName}>{d.academicYear.name}</Text>
        </>
      ) : (
        <Text style={styles.mutedLeft}>No active academic year.</Text>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Teaching</Text>
        {d.assignments.length === 0 ? (
          <Text style={styles.empty}>No teaching assignments yet.</Text>
        ) : (
          d.assignments.map((row, index) => (
            <View
              key={`${row.subject.name}-${row.class.name}-${row.section.name}-${index}`}
              style={styles.assignment}
            >
              <Text style={styles.subject}>{row.subject.name}</Text>
              <Text style={styles.meta}>
                Class {row.class.name} • Section {row.section.name}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.row}>
        <Stat label="Subjects" value={d.summary.subjects} />
        <Stat label="Sections" value={d.summary.sections} />
      </View>

      <Pressable style={styles.logout} onPress={onLogout} accessibilityRole="button">
        <Text style={styles.logoutText}>Log out</Text>
      </Pressable>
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
  welcome: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  yearLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 16,
    textTransform: "uppercase",
  },
  yearName: { fontSize: 18, fontWeight: "600", color: "#0F172A", marginTop: 4 },
  muted: { color: "#64748B", marginTop: 4, textAlign: "center" },
  mutedLeft: { color: "#64748B", marginTop: 12, fontSize: 15 },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#0F172A", marginBottom: 8 },
  empty: { fontSize: 16, color: "#64748B" },
  assignment: { marginBottom: 12 },
  subject: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 15 },
  row: { flexDirection: "row", gap: 8, marginTop: 12 },
  stat: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
  statValue: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  statLabel: { color: "#64748B", marginTop: 4, fontSize: 13 },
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
  logout: {
    marginTop: 24,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  logoutText: { color: "#0F172A", fontWeight: "600", fontSize: 16 },
});
