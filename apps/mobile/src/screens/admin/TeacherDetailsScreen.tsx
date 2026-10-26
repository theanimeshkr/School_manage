import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";
import type { TeacherAssignment, TeacherDetails } from "../../types/teacher";

function formatDate(value: string | null | undefined) {
  if (!value) return "Not recorded";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`).toLocaleDateString();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Not recorded";
  return d.toLocaleDateString();
}

export function TeacherDetailsScreen({
  teacherId,
  onEdit,
  onChangeMobile,
  onAccountAccess,
  onEditAssignments,
}: {
  teacherId: string;
  onEdit: () => void;
  onChangeMobile: () => void;
  onAccountAccess: () => void;
  onEditAssignments: () => void;
}) {
  const [teacher, setTeacher] = useState<TeacherDetails | null>(null);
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
      const res = await api.getTeacher(token, teacherId);
      setTeacher(res.teacher);
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not load this teacher.";
      setError(message);
      setTeacher(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [teacherId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading && !teacher) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading teacher…</Text>
      </View>
    );
  }

  if (error && !teacher) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load teacher</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!teacher) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Teacher not found</Text>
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
      {teacher.profileImageUrl ? (
        <Image source={{ uri: teacher.profileImageUrl }} style={styles.photo} />
      ) : null}

      <View style={styles.card}>
        <Text style={styles.section}>Teacher</Text>
        <Row label="Name" value={teacher.fullName} />
        {teacher.employeeNumber ? (
          <Row label="Employee no." value={teacher.employeeNumber} />
        ) : null}
        <Row label="Mobile" value={teacher.mobileNumber} />
        <Row label="Date of birth" value={formatDate(teacher.dateOfBirth)} />
        <Row label="Gender" value={teacher.gender ?? "Not recorded"} />
        <Pressable style={styles.btn} onPress={onEdit} accessibilityRole="button">
          <Text style={styles.btnText}>Edit</Text>
        </Pressable>
        <Pressable
          style={styles.secondaryBtn}
          onPress={onChangeMobile}
          accessibilityRole="button"
          accessibilityLabel="Change mobile number"
        >
          <Text style={styles.secondaryBtnText}>Change mobile number</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Account access</Text>
        <Row
          label="Status"
          value={teacher.accountStatus === "ACTIVE" ? "Active" : "Inactive"}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable
          style={styles.secondaryBtn}
          onPress={onAccountAccess}
          accessibilityRole="button"
          accessibilityLabel="Account access"
        >
          <Text style={styles.secondaryBtnText}>Account access</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Teaching assignments</Text>
        {(teacher.assignments ?? []).length === 0 ? (
          <Text style={styles.mutedLeft}>No teaching assignments yet.</Text>
        ) : (
          groupAssignments(teacher.assignments).map((group) => (
            <View key={group.yearId} style={styles.yearBlock}>
              <Text style={styles.yearHeading}>
                {group.yearName} · {group.yearStatus}
              </Text>
              {group.items.map((row) => (
                <Text key={row.id} style={styles.assignment}>
                  {row.subject.name}
                  {"\n"}
                  Class {row.class.name} • Section {row.section.name}
                </Text>
              ))}
            </View>
          ))
        )}
        <Pressable
          style={styles.secondaryBtn}
          onPress={onEditAssignments}
          accessibilityRole="button"
          accessibilityLabel="Manage assignments"
        >
          <Text style={styles.secondaryBtnText}>Manage Assignments</Text>
        </Pressable>
      </View>

      <Text style={styles.meta}>Added {formatDate(teacher.createdAt)}</Text>
    </ScrollView>
  );
}

function groupAssignments(assignments: TeacherAssignment[]) {
  const order: string[] = [];
  const map = new Map<string, TeacherAssignment[]>();
  for (const row of assignments) {
    const key = row.academicYear.id;
    const existing = map.get(key);
    if (!existing) {
      order.push(key);
      map.set(key, [row]);
    } else {
      existing.push(row);
    }
  }
  return order.map((yearId) => {
    const items = map.get(yearId) ?? [];
    return {
      yearId,
      yearName: items[0]?.academicYear.name ?? "",
      yearStatus: items[0]?.academicYear.status ?? "",
      items,
    };
  });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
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
  photo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignSelf: "center",
    marginBottom: 12,
    backgroundColor: "#E2E8F0",
  },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginBottom: 12 },
  section: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 10,
    textTransform: "uppercase",
  },
  row: { marginBottom: 10 },
  label: { fontSize: 13, color: "#64748B" },
  value: { fontSize: 17, color: "#0F172A", marginTop: 2 },
  meta: { color: "#94A3B8", fontSize: 13, textAlign: "center" },
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  muted: { color: "#64748B", textAlign: "center" },
  mutedLeft: { color: "#64748B", fontSize: 15, marginBottom: 8 },
  yearBlock: { marginBottom: 12 },
  yearHeading: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginBottom: 6 },
  error: { color: "#B91C1C", marginBottom: 10, fontSize: 15 },
  assignment: { fontSize: 16, color: "#0F172A", marginBottom: 8 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 4,
  },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  secondaryBtn: {
    backgroundColor: "#fff",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#0F172A",
  },
  secondaryBtnText: { color: "#0F172A", fontWeight: "600", fontSize: 16 },
});
