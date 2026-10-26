import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useLayoutEffect, useState } from "react";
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
import type { TeacherAttendanceParamList } from "../../navigation/teacher-attendance";
import { getAccessToken } from "../../session";
import type { AttendanceClassOption } from "../../types/attendance";

type AssignedClass = AttendanceClassOption & { academicYearId: string };

export function TeacherAttendanceClassesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<TeacherAttendanceParamList>>();
  const [rows, setRows] = useState<AssignedClass[]>([]);
  const [today, setToday] = useState("2026-01-01");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => navigation.navigate("AttendanceRevisionHistory")}
          accessibilityRole="button"
          accessibilityLabel="Attendance revision history"
          hitSlop={8}
          style={styles.headerBtn}
        >
          <Text style={styles.headerBtnText}>History</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const res = await api.listAttendanceClasses(token);
      setRows(res.classes.filter((row): row is AssignedClass => Boolean(row.academicYearId)));
      setToday(res.today);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your classes.");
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

  if (loading && rows.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading your classes…</Text>
      </View>
    );
  }

  if (error && rows.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t load classes</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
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
      <Text style={styles.lead}>My classes</Text>
      <Pressable
        style={styles.historyCard}
        onPress={() => navigation.navigate("AttendanceRevisionHistory")}
        accessibilityRole="button"
        accessibilityLabel="View attendance revision history"
      >
        <Text style={styles.historyTitle}>Revision history</Text>
        <Text style={styles.historyHint}>See attendance changes for your classes</Text>
      </Pressable>
      {rows.length === 0 ? (
        <Text style={styles.mutedLeft}>No assigned classes yet.</Text>
      ) : (
        rows.map((row) => (
          <Pressable
            key={`${row.academicYearId}-${row.sectionId}`}
            style={styles.card}
            onPress={() =>
              navigation.navigate("AttendanceSheet", {
                academicYearId: row.academicYearId,
                classId: row.classId,
                sectionId: row.sectionId,
                className: row.className,
                sectionName: row.sectionName,
                date: today,
              })
            }
            accessibilityRole="button"
          >
            <Text style={styles.className}>
              Class {row.className} — {row.sectionName}
            </Text>
          </Pressable>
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
    gap: 12,
  },
  lead: { fontSize: 16, color: "#64748B", marginBottom: 12 },
  muted: { color: "#64748B", textAlign: "center" },
  mutedLeft: { color: "#64748B", fontSize: 16 },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  historyCard: {
    backgroundColor: "#EEF2FF",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  historyTitle: { fontSize: 16, fontWeight: "700", color: "#1E3A8A" },
  historyHint: { color: "#64748B", marginTop: 4, fontSize: 14 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    minHeight: 64,
    justifyContent: "center",
  },
  className: { fontSize: 17, fontWeight: "700", color: "#0F172A" },
  headerBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  headerBtnText: { color: "#1D4ED8", fontWeight: "700", fontSize: 16 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 160,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
