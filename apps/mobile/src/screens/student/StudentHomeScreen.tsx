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
import { getAccessToken, loadSession } from "../../session";
import type { NoticeItem } from "../../types/notice";
import type { TimetableSlot, TimetableView, Weekday } from "../../types/timetable";
import type { StudentAttendanceSummary } from "../../types/attendance";

type MePayload = {
  role: string;
  school?: { name?: string };
  student?: { fullName?: string; admissionNumber?: string } | null;
};

const WEEKDAY_FROM_SHORT: Record<string, Weekday> = {
  Mon: "MON",
  Tue: "TUE",
  Wed: "WED",
  Thu: "THU",
  Fri: "FRI",
  Sat: "SAT",
  Sun: "SUN",
};

function greetingLabel(timeZone: string) {
  const hourRaw = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  const hour = Number(hourRaw);
  if (Number.isFinite(hour) && hour < 12) return "Good morning";
  if (Number.isFinite(hour) && hour < 17) return "Good afternoon";
  return "Good evening";
}

function firstName(fullName: string) {
  const part = fullName.trim().split(/\s+/)[0];
  return part || fullName;
}

function todayWeekday(timeZone: string): Weekday {
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(new Date());
  return WEEKDAY_FROM_SHORT[short] ?? "MON";
}

function formatTime(value: string) {
  const match = value.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return value;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function formatPercent(value: number | null) {
  if (value == null) return "—";
  return `${Math.round(value)}%`;
}

export function StudentHomeScreen({ onLogout }: { onLogout: () => void }) {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<MePayload | null>(null);
  const [timeZone, setTimeZone] = useState("Asia/Kolkata");
  const [timetable, setTimetable] = useState<TimetableView | null>(null);
  const [attendance, setAttendance] = useState<StudentAttendanceSummary | null>(null);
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
    try {
      setError(null);
      const [meRes, timetableRes, attendanceRes, noticesRes] = await Promise.all([
        api.me(token) as Promise<MePayload>,
        api.getMyTimetable(token).catch(() => null),
        api.getMyAttendance(token).catch(() => null),
        api.listNotices(token, { take: 3 }).catch(() => null),
      ]);
      setMe(meRes);
      setTimetable(timetableRes?.timetable ?? null);
      setAttendance(attendanceRes?.summary ?? null);
      setNotices(noticesRes?.notices ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load home.");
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

  function goTab(name: "Timetable" | "Attendance" | "Leave" | "Notices") {
    const parent = navigation.getParent();
    parent?.navigate(name as never);
  }

  const studentName = me?.student?.fullName?.trim() || "Student";
  const className = timetable?.section?.class.name;
  const sectionName = timetable?.section?.name;
  const yearName = timetable?.academicYear?.name;
  const schoolName = me?.school?.name;

  if (loading && !me && !timetable) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading your home…</Text>
      </View>
    );
  }

  if (error && !me && !timetable) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load home</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.primaryBtn} onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.primaryBtnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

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
            {greetingLabel(timeZone)}, {firstName(studentName)}
          </Text>
          {schoolName ? <Text style={styles.school}>{schoolName}</Text> : null}
          <Text style={styles.context}>
            {[
              className && sectionName
                ? `${className} • Section ${sectionName}`
                : className
                  ? className
                  : null,
              yearName ? `Academic Year ${yearName}` : null,
            ]
              .filter(Boolean)
              .join("\n") || "Your school dashboard"}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.actions}>
          {(
            [
              { key: "Timetable", label: "Timetable", icon: "calendar-outline" as const },
              { key: "Attendance", label: "Attendance", icon: "checkbox-outline" as const },
              { key: "Leave", label: "Leave", icon: "document-text-outline" as const },
              { key: "Notices", label: "Notices", icon: "megaphone-outline" as const },
            ] as const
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
            <Pressable onPress={() => goTab("Timetable")} hitSlop={8} accessibilityRole="button">
              <Text style={styles.link}>See all</Text>
            </Pressable>
          </View>
          {todayEntries.length === 0 ? (
            <Text style={styles.empty}>No classes scheduled today</Text>
          ) : (
            todayEntries.slice(0, 5).map((entry, index) => (
              <View
                key={entry.id}
                style={[styles.classRow, index === 0 && styles.classRowFirst]}
              >
                <Text style={styles.classTime}>{formatTime(entry.period.startTime)}</Text>
                <View style={styles.classBody}>
                  <Text style={styles.classSubject}>{entry.subject.name}</Text>
                  <Text style={styles.classMeta}>{entry.teacher.fullName}</Text>
                </View>
              </View>
            ))
          )}
        </View>

        {attendance ? (
          <Pressable
            style={styles.card}
            onPress={() => goTab("Attendance")}
            accessibilityRole="button"
            accessibilityLabel="Open attendance"
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Attendance</Text>
              <Text style={styles.link}>Details</Text>
            </View>
            <Text style={styles.attendancePct}>{formatPercent(attendance.percentage)}</Text>
            <Text style={styles.attendanceMeta}>
              Present {attendance.PRESENT}  •  Absent {attendance.ABSENT}  •  Late {attendance.LATE}
            </Text>
          </Pressable>
        ) : null}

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
              <View
                key={notice.id}
                style={[styles.noticeRow, index === 0 && styles.noticeRowFirst]}
              >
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
  header: { marginBottom: 18 },
  greeting: { fontSize: 26, fontWeight: "700", color: "#0F172A", letterSpacing: -0.3 },
  school: { marginTop: 4, color: "#64748B", fontSize: 14, fontWeight: "600" },
  context: { marginTop: 8, color: "#475569", fontSize: 15, lineHeight: 22 },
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
  cardTitle: { fontSize: 17, fontWeight: "700", color: "#0F172A" },
  link: { color: "#1D4ED8", fontWeight: "600", fontSize: 14 },
  empty: { color: "#64748B", fontSize: 15 },
  classRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E2E8F0",
  },
  classRowFirst: { borderTopWidth: 0, paddingTop: 0 },
  classTime: {
    width: 52,
    fontSize: 14,
    fontWeight: "700",
    color: "#1E3A8A",
    marginTop: 2,
  },
  classBody: { flex: 1 },
  classSubject: { fontSize: 16, fontWeight: "600", color: "#0F172A" },
  classMeta: { marginTop: 2, color: "#64748B", fontSize: 13 },
  attendancePct: { fontSize: 34, fontWeight: "700", color: "#0F172A", letterSpacing: -0.5 },
  attendanceMeta: { marginTop: 6, color: "#64748B", fontSize: 14 },
  noticeRow: {
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E2E8F0",
  },
  noticeRowFirst: { borderTopWidth: 0, paddingTop: 0 },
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
