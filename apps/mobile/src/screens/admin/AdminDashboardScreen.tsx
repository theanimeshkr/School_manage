import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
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
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../../api";
import { firstName, greetingLabel } from "../../lib/homeUi";
import { getAccessToken, loadSession } from "../../session";
import type { AdminDashboard } from "../../types/admin";

type AdminTabParamList = {
  Dashboard: undefined;
  Students: undefined | { screen?: string };
  Teachers: undefined | { screen?: string };
  More: undefined | { screen?: string };
};

export function AdminDashboardScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<AdminTabParamList>>();
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: AdminDashboard }
  >({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [adminName, setAdminName] = useState<string | null>(null);
  const [timeZone, setTimeZone] = useState("Asia/Kolkata");

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const session = await loadSession();
    if (!token) {
      setState({ status: "error", message: "You are not signed in." });
      return;
    }
    setTimeZone(session?.membership.timezone ?? "Asia/Kolkata");
    try {
      const [{ dashboard }, me] = await Promise.all([
        api.adminDashboard(token),
        api.me(token).catch(() => null) as Promise<{
          teacher?: { fullName?: string } | null;
        } | null>,
      ]);
      const name = me?.teacher?.fullName?.trim() || null;
      setAdminName(name);
      setState({ status: "ready", data: dashboard });
    } catch (e) {
      setState({
        status: "error",
        message:
          e instanceof Error && e.message === "Network request failed"
            ? "Could not reach the school server. Check your connection."
            : e instanceof Error
              ? e.message
              : "Could not load the dashboard.",
      });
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

  function goStudents(screen?: string) {
    if (screen) navigation.navigate("Students", { screen });
    else navigation.navigate("Students");
  }

  function goTeachers(screen?: string) {
    if (screen) navigation.navigate("Teachers", { screen });
    else navigation.navigate("Teachers");
  }

  function goMore(screen: string) {
    navigation.navigate("More", { screen });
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
        <Pressable style={styles.primaryBtn} onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.primaryBtnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const d = state.data;
  const notices = d.recentNotices ?? [];
  const att = d.attendanceToday ?? { expected: 0, marked: 0, unmarked: 0 };
  const totals = d.totals ?? { students: 0, teachers: 0, activeClasses: 0 };
  if (!d.school?.name) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load dashboard</Text>
        <Text style={styles.muted}>The school overview was incomplete. Pull to refresh after signing in again.</Text>
      </View>
    );
  }
  const publishedNotices = notices.filter((n) => n.status === "PUBLISHED");
  const draftNotices = notices.filter((n) => n.status === "DRAFT");
  const pendingLeave = d.pendingLeaveCount ?? 0;
  const displayName = adminName ? firstName(adminName) : null;

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView
        style={styles.wrap}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
      >
        <View style={styles.header}>
          <Text style={styles.greeting}>
            {greetingLabel(timeZone)}
            {displayName ? `, ${displayName}` : ""}
          </Text>
          <Text style={styles.roleLine}>Principal</Text>
          <Text style={styles.school}>{d.school.name}</Text>
          <Text style={styles.context}>{d.today}</Text>
        </View>

        <Text style={styles.sectionTitle}>School overview</Text>
        <View style={styles.stats}>
          <Stat
            label="Students"
            value={totals.students}
            icon="people-outline"
            onPress={() => goStudents()}
          />
          <Stat
            label="Teachers"
            value={totals.teachers}
            icon="school-outline"
            onPress={() => goTeachers()}
          />
          <Stat
            label="Classes"
            value={totals.activeClasses}
            icon="library-outline"
            onPress={() => goMore("Classes")}
          />
        </View>

        <Text style={styles.sectionTitle}>Today</Text>
        <View style={styles.todayRow}>
          <Pressable
            style={styles.todayCard}
            onPress={() => goMore("Attendance")}
            accessibilityRole="button"
            accessibilityLabel="Open attendance"
          >
            <Text style={styles.todayLabel}>Attendance</Text>
            {att.expected === 0 ? (
              <Text style={styles.todayValue}>—</Text>
            ) : (
              <>
                <Text style={styles.todayValue}>
                  {att.marked}/{att.expected}
                </Text>
                <Text style={styles.todayHint}>{att.unmarked} still open</Text>
              </>
            )}
          </Pressable>
          <Pressable
            style={styles.todayCard}
            onPress={() => goMore("Leave")}
            accessibilityRole="button"
            accessibilityLabel="Open leave requests"
          >
            <Text style={styles.todayLabel}>Pending leave</Text>
            <Text style={styles.todayValue}>{pendingLeave}</Text>
            <Text style={styles.todayHint}>
              {pendingLeave === 0 ? "All clear" : "Needs review"}
            </Text>
          </Pressable>
        </View>

        {(pendingLeave > 0 || draftNotices.length > 0) && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Needs attention</Text>
            {pendingLeave > 0 ? (
              <Pressable
                style={styles.attentionRow}
                onPress={() => goMore("Leave")}
                accessibilityRole="button"
              >
                <Ionicons name="document-text-outline" size={18} color="#92400E" />
                <Text style={styles.attentionText}>
                  {pendingLeave} leave request
                  {pendingLeave === 1 ? "" : "s"} awaiting decision
                </Text>
              </Pressable>
            ) : null}
            {draftNotices.length > 0 ? (
              <Pressable
                style={styles.attentionRow}
                onPress={() => goMore("Notices")}
                accessibilityRole="button"
              >
                <Ionicons name="create-outline" size={18} color="#92400E" />
                <Text style={styles.attentionText}>
                  {draftNotices.length} draft notice
                  {draftNotices.length === 1 ? "" : "s"} in recent list
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.actions}>
          {(
            [
              {
                label: "Add student",
                icon: "person-add-outline" as const,
                onPress: () => goStudents("CreateStudent"),
              },
              {
                label: "Add teacher",
                icon: "school-outline" as const,
                onPress: () => goTeachers("CreateTeacher"),
              },
              {
                label: "Attendance",
                icon: "checkbox-outline" as const,
                onPress: () => goMore("Attendance"),
              },
              {
                label: "Leave",
                icon: "document-text-outline" as const,
                onPress: () => goMore("Leave"),
              },
              {
                label: "Create notice",
                icon: "megaphone-outline" as const,
                onPress: () => goMore("NoticeCreate"),
              },
              {
                label: "Notices",
                icon: "notifications-outline" as const,
                onPress: () => goMore("Notices"),
              },
            ]
          ).map((action) => (
            <Pressable
              key={action.label}
              style={styles.action}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
            >
              <View style={styles.actionIcon}>
                <Ionicons name={action.icon} size={20} color="#0F172A" />
              </View>
              <Text style={styles.actionLabel}>{action.label}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          style={styles.card}
          onPress={() => goMore("Notices")}
          accessibilityRole="button"
          accessibilityLabel="Open notices"
        >
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Recent notices</Text>
            <Text style={styles.link}>Manage</Text>
          </View>
          {notices.length === 0 ? (
            <Text style={styles.empty}>No notices yet.</Text>
          ) : (
            notices.slice(0, 4).map((n, index) => (
              <View key={n.id} style={[styles.noticeRow, index === 0 && styles.rowFirst]}>
                <Text style={styles.noticeTitle} numberOfLines={1}>
                  {n.title}
                </Text>
                <Text style={styles.noticeMeta}>
                  {n.status === "PUBLISHED"
                    ? "Published"
                    : n.status.charAt(0) + n.status.slice(1).toLowerCase()}
                </Text>
              </View>
            ))
          )}
          {publishedNotices.length === 0 && notices.length > 0 ? (
            <Text style={styles.hint}>No published notices in this list.</Text>
          ) : null}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({
  label,
  value,
  icon,
  onPress,
}: {
  label: string;
  value: number;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.stat} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={18} color="#64748B" />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "transparent" },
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
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  header: { marginBottom: 16 },
  greeting: { fontSize: 26, fontWeight: "700", color: "#0F172A", letterSpacing: -0.3 },
  roleLine: { marginTop: 4, color: "#64748B", fontSize: 14, fontWeight: "700" },
  school: { marginTop: 2, color: "#0F172A", fontSize: 16, fontWeight: "600" },
  context: { marginTop: 6, color: "#64748B", fontSize: 14 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 10,
    marginTop: 4,
  },
  stats: { flexDirection: "row", gap: 8, marginBottom: 14 },
  stat: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2E8F0",
    gap: 4,
  },
  statValue: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  statLabel: { color: "#64748B", fontSize: 12, fontWeight: "600" },
  todayRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  todayCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2E8F0",
    minHeight: 100,
  },
  todayLabel: { color: "#64748B", fontSize: 13, fontWeight: "700" },
  todayValue: { marginTop: 8, fontSize: 28, fontWeight: "700", color: "#0F172A" },
  todayHint: { marginTop: 4, color: "#64748B", fontSize: 13 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2E8F0",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  cardTitle: { fontSize: 17, fontWeight: "700", color: "#0F172A" },
  link: { color: "#1D4ED8", fontWeight: "600", fontSize: 14 },
  empty: { color: "#64748B", fontSize: 15 },
  hint: { marginTop: 8, color: "#94A3B8", fontSize: 13 },
  attentionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  attentionText: { flex: 1, color: "#92400E", fontSize: 14, fontWeight: "600" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 },
  action: {
    width: "47%",
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2E8F0",
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: { color: "#0F172A", fontWeight: "700", fontSize: 14, flexShrink: 1 },
  noticeRow: {
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E2E8F0",
  },
  rowFirst: { borderTopWidth: 0, paddingTop: 0 },
  noticeTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  noticeMeta: { marginTop: 2, color: "#64748B", fontSize: 13 },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 140,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryBtnText: { color: "#fff", fontWeight: "600" },
});
