import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo, useState } from "react";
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
import { firstName, formatClockTime, greetingLabel, todayWeekday } from "../../lib/homeUi";
import { getAccessToken, loadSession } from "../../session";
import type { NoticeItem } from "../../types/notice";
import type { TeacherDashboard } from "../../types/teacher";
import type { TimetableSlot, TimetableView } from "../../types/timetable";

export function TeacherDashboardScreen({ onLogout }: { onLogout: () => void }) {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<TeacherDashboard | null>(null);
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [timeZone, setTimeZone] = useState("Asia/Kolkata");
  const [timetable, setTimetable] = useState<TimetableView | null>(null);
  const [notices, setNotices] = useState<NoticeItem[]>([]);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    const session = await loadSession();
    if (!token) {
      setError("You are not signed in.");
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const tz = session?.membership.timezone ?? "Asia/Kolkata";
    setTimeZone(tz);
    setSchoolName(session?.membership.schoolName ?? null);
    try {
      setError(null);
      const [dashRes, timetableRes, noticesRes, meRes] = await Promise.all([
        api.teacherDashboard(token),
        api.getMyTimetable(token).catch(() => null),
        api.listNotices(token, { take: 3, status: "PUBLISHED" }).catch(() => null),
        api.me(token).catch(() => null) as Promise<{ school?: { name?: string } } | null>,
      ]);
      setDashboard(dashRes.dashboard);
      setTimetable(timetableRes?.timetable ?? null);
      setNotices(noticesRes?.notices ?? []);
      if (meRes?.school?.name) setSchoolName(meRes.school.name);
    } catch (e) {
      setError(
        e instanceof Error && e.message === "Network request failed"
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not load the dashboard.",
      );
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

  const weekday = useMemo(() => todayWeekday(timeZone), [timeZone]);
  const todayEntries: TimetableSlot[] = useMemo(() => {
    const day = timetable?.days.find((row) => row.weekday === weekday);
    return day?.entries ?? [];
  }, [timetable, weekday]);

  function goTab(name: "Classes" | "Attendance" | "Leave" | "Notices") {
    navigation.getParent()?.navigate(name as never);
  }

  if (loading && !dashboard) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading your teaching overview…</Text>
      </View>
    );
  }

  if (error && !dashboard) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load dashboard</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.primaryBtn} onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.primaryBtnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!dashboard) return null;

  const teacherName = dashboard.teacher.fullName;

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView
        style={styles.wrap}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.greeting}>
            {greetingLabel(timeZone)}, {firstName(teacherName)}
          </Text>
          <Text style={styles.roleLine}>Teacher</Text>
          {schoolName ? <Text style={styles.school}>{schoolName}</Text> : null}
          {dashboard.academicYear ? (
            <Text style={styles.context}>Academic Year {dashboard.academicYear.name}</Text>
          ) : (
            <Text style={styles.context}>No active academic year</Text>
          )}
        </View>

        <Pressable
          style={styles.cta}
          onPress={() => goTab("Attendance")}
          accessibilityRole="button"
          accessibilityLabel="Take attendance"
        >
          <View style={styles.ctaIcon}>
            <Ionicons name="checkbox-outline" size={24} color="#fff" />
          </View>
          <View style={styles.ctaBody}>
            <Text style={styles.ctaTitle}>Take attendance</Text>
            <Text style={styles.ctaHint}>Mark today’s register for your classes</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#CBD5E1" />
        </Pressable>

        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.actions}>
          {(
            [
              { key: "Attendance" as const, label: "Attendance", icon: "checkbox-outline" as const },
              { key: "Classes" as const, label: "Timetable", icon: "calendar-outline" as const },
              { key: "Leave" as const, label: "Leave", icon: "document-text-outline" as const },
              { key: "Notices" as const, label: "Notices", icon: "megaphone-outline" as const },
            ]
          ).map((action) => (
            <Pressable
              key={action.key}
              style={styles.action}
              onPress={() => goTab(action.key)}
              accessibilityRole="button"
              accessibilityLabel={action.label}
            >
              <View style={styles.actionIcon}>
                <Ionicons name={action.icon} size={22} color="#0F172A" />
              </View>
              <Text style={styles.actionLabel}>{action.label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Today’s classes</Text>
            <Pressable onPress={() => goTab("Classes")} hitSlop={8} accessibilityRole="button">
              <Text style={styles.link}>See all</Text>
            </Pressable>
          </View>
          {todayEntries.length === 0 ? (
            <Text style={styles.empty}>No classes scheduled today</Text>
          ) : (
            todayEntries.slice(0, 5).map((entry, index) => (
              <View key={entry.id} style={[styles.classRow, index === 0 && styles.rowFirst]}>
                <Text style={styles.classTime}>{formatClockTime(entry.period.startTime)}</Text>
                <View style={styles.classBody}>
                  <Text style={styles.classSubject}>{entry.subject.name}</Text>
                  <Text style={styles.classMeta}>
                    {entry.class.name} • Section {entry.section.name}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>My classes</Text>
          {dashboard.assignments.length === 0 ? (
            <Text style={styles.empty}>No teaching assignments yet.</Text>
          ) : (
            dashboard.assignments.slice(0, 6).map((row, index) => (
              <View
                key={`${row.subject.name}-${row.class.name}-${row.section.name}-${index}`}
                style={[styles.assignmentRow, index === 0 && styles.rowFirst]}
              >
                <Text style={styles.assignmentTitle}>
                  {row.class.name} • {row.section.name}
                </Text>
                <Text style={styles.assignmentMeta}>{row.subject.name}</Text>
              </View>
            ))
          )}
          {dashboard.assignments.length > 0 ? (
            <Text style={styles.summaryLine}>
              {dashboard.summary.subjects} subject
              {dashboard.summary.subjects === 1 ? "" : "s"} · {dashboard.summary.sections} section
              {dashboard.summary.sections === 1 ? "" : "s"}
            </Text>
          ) : null}
        </View>

        <Pressable
          style={styles.card}
          onPress={() => goTab("Notices")}
          accessibilityRole="button"
          accessibilityLabel="Open notices"
        >
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Latest notices</Text>
            <Text style={styles.link}>See all</Text>
          </View>
          {notices.length === 0 ? (
            <Text style={styles.empty}>No new notices</Text>
          ) : (
            notices.map((notice, index) => (
              <View key={notice.id} style={[styles.noticeRow, index === 0 && styles.rowFirst]}>
                <Text style={styles.noticeTitle} numberOfLines={1}>
                  {notice.title}
                </Text>
                <Text style={styles.noticeBody} numberOfLines={1}>
                  {notice.body}
                </Text>
              </View>
            ))
          )}
        </Pressable>

        <Pressable
          style={styles.logout}
          onPress={onLogout}
          accessibilityRole="button"
          accessibilityLabel="Log out"
        >
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F1F5F9" },
  wrap: { flex: 1, backgroundColor: "#F1F5F9" },
  content: { padding: 16, paddingBottom: 40 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F1F5F9",
    gap: 8,
  },
  muted: { color: "#64748B", textAlign: "center" },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  header: { marginBottom: 16 },
  greeting: { fontSize: 26, fontWeight: "700", color: "#0F172A", letterSpacing: -0.3 },
  roleLine: { marginTop: 4, color: "#64748B", fontSize: 14, fontWeight: "700" },
  school: { marginTop: 2, color: "#475569", fontSize: 15, fontWeight: "600" },
  context: { marginTop: 8, color: "#64748B", fontSize: 14 },
  cta: {
    backgroundColor: "#0F172A",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
    minHeight: 72,
  },
  ctaIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#1E293B",
    alignItems: "center",
    justifyContent: "center",
  },
  ctaBody: { flex: 1 },
  ctaTitle: { color: "#fff", fontWeight: "700", fontSize: 17 },
  ctaHint: { color: "#CBD5E1", marginTop: 2, fontSize: 13 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 },
  action: {
    width: "47%",
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2E8F0",
    minHeight: 72,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  actionLabel: { color: "#0F172A", fontWeight: "700", fontSize: 15 },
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
    marginBottom: 12,
  },
  cardTitle: { fontSize: 17, fontWeight: "700", color: "#0F172A", marginBottom: 4 },
  link: { color: "#1D4ED8", fontWeight: "600", fontSize: 14 },
  empty: { color: "#64748B", fontSize: 15 },
  classRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E2E8F0",
  },
  rowFirst: { borderTopWidth: 0, paddingTop: 0 },
  classTime: { width: 52, fontSize: 14, fontWeight: "700", color: "#1E3A8A", marginTop: 2 },
  classBody: { flex: 1 },
  classSubject: { fontSize: 16, fontWeight: "600", color: "#0F172A" },
  classMeta: { marginTop: 2, color: "#64748B", fontSize: 13 },
  assignmentRow: {
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E2E8F0",
  },
  assignmentTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  assignmentMeta: { marginTop: 2, color: "#64748B", fontSize: 14 },
  summaryLine: { marginTop: 8, color: "#64748B", fontSize: 13 },
  noticeRow: {
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E2E8F0",
  },
  noticeTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  noticeBody: { marginTop: 2, color: "#64748B", fontSize: 13 },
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
  logout: {
    marginTop: 8,
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEE2E2",
  },
  logoutText: { color: "#991B1B", fontWeight: "700" },
});
