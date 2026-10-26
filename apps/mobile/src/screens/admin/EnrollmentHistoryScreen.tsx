import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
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
import type { EnrollmentHistoryItem } from "../../types/student";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatCalendarDate(value: string | null) {
  if (!value) return "Present";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return value;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

function statusLabel(item: EnrollmentHistoryItem) {
  if (item.current) return "CURRENT";
  if (item.status === "TRANSFERRED") return "ENDED";
  return item.status.replaceAll("_", " ");
}

export function EnrollmentHistoryScreen({ studentId }: { studentId: string }) {
  const [name, setName] = useState<string | null>(null);
  const [items, setItems] = useState<EnrollmentHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const res = await api.listStudentEnrollments(token, studentId);
      setName(res.student.fullName);
      setItems(res.enrollments);
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not load enrollment history.";
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [studentId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading && items.length === 0 && !error) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading history…</Text>
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load history</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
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
      {name ? <Text style={styles.name}>{name}</Text> : null}
      {items.length === 0 ? (
        <Text style={styles.empty}>No enrollment history available.</Text>
      ) : (
        items.map((item, index) => (
          <View
            key={`${item.startDate}-${item.className}-${item.sectionName}-${item.status}-${index}`}
            style={[styles.card, item.current && styles.cardCurrent]}
          >
            <Text style={[styles.badge, item.current && styles.badgeCurrent]}>{statusLabel(item)}</Text>
            <Text style={styles.year}>{item.academicYearName}</Text>
            <Text style={styles.placement}>
              {item.className} • Section {item.sectionName}
            </Text>
            <Text style={styles.dates}>
              {formatCalendarDate(item.startDate)} → {formatCalendarDate(item.endDate)}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 32 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 8,
  },
  muted: { color: "#64748B", textAlign: "center" },
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  name: { fontSize: 18, fontWeight: "700", color: "#0F172A", marginBottom: 12 },
  empty: { fontSize: 16, color: "#64748B", marginTop: 24, textAlign: "center" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cardCurrent: { borderColor: "#0F172A" },
  badge: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 6,
    letterSpacing: 0.4,
  },
  badgeCurrent: { color: "#0F172A" },
  year: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  placement: { fontSize: 16, color: "#334155", marginTop: 4 },
  dates: { fontSize: 14, color: "#64748B", marginTop: 8 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 12,
  },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
