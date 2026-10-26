import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import type { TeachersStackParamList } from "../../navigation/teachers";
import { getAccessToken } from "../../session";
import type { TeacherAssignment, TeacherDetails } from "../../types/teacher";

export function EditTeacherAssignmentsScreen({ teacherId }: { teacherId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<TeachersStackParamList>>();
  const [teacher, setTeacher] = useState<TeacherDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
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
      setError(e instanceof Error ? e.message : "Could not load assignments.");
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

  const canAssign = teacher?.accountStatus === "ACTIVE";

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        canAssign ? (
          <Pressable
            onPress={() => navigation.navigate("CreateTeacherAssignment", { teacherId })}
            accessibilityRole="button"
          >
            <Text style={styles.headerAction}>+ Add</Text>
          </Pressable>
        ) : null,
    });
  }, [canAssign, navigation, teacherId]);

  const { current, historical } = useMemo(() => {
    const rows = teacher?.assignments ?? [];
    return {
      current: rows.filter((row) => row.academicYear.status !== "CLOSED"),
      historical: rows.filter((row) => row.academicYear.status === "CLOSED"),
    };
  }, [teacher]);

  function confirmRemove(row: TeacherAssignment) {
    Alert.alert(
      "Remove assignment?",
      `${row.subject.name}\nClass ${row.class.name} — Section ${row.section.name}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            void removeAssignment(row.id);
          },
        },
      ],
    );
  }

  async function removeAssignment(assignmentId: string) {
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.removeTeacherAssignment(token, teacherId, assignmentId);
      setTeacher(res.teacher);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove the assignment.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !teacher) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading assignments…</Text>
      </View>
    );
  }

  if (!teacher) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load assignments</Text>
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
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.lead}>{teacher.fullName}</Text>
      {!canAssign ? (
        <Text style={styles.muted}>Activate this teacher before adding assignments.</Text>
      ) : null}

      <Text style={styles.section}>Current assignments</Text>
      {current.length === 0 ? (
        <Text style={styles.muted}>No current teaching assignments.</Text>
      ) : (
        current.map((row) => (
          <AssignmentCard
            key={row.id}
            row={row}
            onRemove={saving ? undefined : () => confirmRemove(row)}
          />
        ))
      )}

      <Text style={styles.section}>Historical assignments</Text>
      {historical.length === 0 ? (
        <Text style={styles.muted}>No historical assignments.</Text>
      ) : (
        historical.map((row) => <AssignmentCard key={row.id} row={row} />)
      )}
    </ScrollView>
  );
}

function AssignmentCard({
  row,
  onRemove,
}: {
  row: TeacherAssignment;
  onRemove?: () => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.value}>{row.subject.name}</Text>
      <Text style={styles.meta}>
        Class {row.class.name} — Section {row.section.name}
      </Text>
      <Text style={styles.meta}>Academic Year {row.academicYear.name}</Text>
      <Text style={styles.status}>{row.academicYear.status}</Text>
      {onRemove ? (
        <Pressable style={styles.removeBtn} onPress={onRemove} accessibilityRole="button">
          <Text style={styles.removeText}>Remove</Text>
        </Pressable>
      ) : row.academicYear.status === "CLOSED" ? (
        <Text style={styles.historyNote}>Closed year — kept for history</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    padding: 24,
    gap: 8,
  },
  headerAction: { color: "#0F172A", fontWeight: "700", fontSize: 16 },
  lead: { fontSize: 20, fontWeight: "700", color: "#0F172A", marginBottom: 8 },
  section: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 16,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginBottom: 10 },
  value: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 15 },
  status: { color: "#0F172A", marginTop: 8, fontWeight: "700", fontSize: 13 },
  historyNote: { color: "#64748B", marginTop: 8, fontSize: 13 },
  muted: { color: "#64748B" },
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  error: { color: "#B91C1C", fontSize: 15, marginBottom: 8 },
  removeBtn: { marginTop: 10, alignSelf: "flex-start" },
  removeText: { color: "#B91C1C", fontWeight: "700" },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 160,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
