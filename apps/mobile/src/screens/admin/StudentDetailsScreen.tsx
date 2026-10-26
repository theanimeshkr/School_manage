import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import type { StudentDetails } from "../../types/student";

function formatDate(value: string | null | undefined) {
  if (!value) return "Not recorded";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Not recorded";
  return d.toLocaleDateString();
}

export function StudentDetailsScreen({
  studentId,
  onViewHistory,
  onEdit,
  onChangeMobile,
  onTransfer,
}: {
  studentId: string;
  onViewHistory: () => void;
  onEdit: () => void;
  onChangeMobile: () => void;
  onTransfer: () => void;
}) {
  const [student, setStudent] = useState<StudentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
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
      const res = await api.getStudent(token, studentId);
      setStudent(res.student);
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not load this student.";
      setError(message);
      setStudent(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [studentId]);

  async function applyStatus(next: "ACTIVE" | "INACTIVE") {
    if (statusSaving) return;
    const token = await getAccessToken();
    if (!token) return;
    setStatusSaving(true);
    setError(null);
    try {
      const res = await api.setStudentStatus(token, studentId, next);
      setStudent(res.student);
      Alert.alert(
        next === "INACTIVE" ? "Account deactivated" : "Account activated",
        next === "INACTIVE"
          ? "This student can no longer log in. Academic records were kept."
          : "This student can log in again with the assigned mobile number and OTP.",
      );
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not update account status.";
      setError(message);
    } finally {
      setStatusSaving(false);
    }
  }

  function confirmDeactivate() {
    Alert.alert(
      "Deactivate account?",
      "The student will no longer be able to log in. Existing refresh sessions will be revoked. Academic records will not be deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Deactivate",
          style: "destructive",
          onPress: () => void applyStatus("INACTIVE"),
        },
      ],
    );
  }

  function confirmActivate() {
    Alert.alert(
      "Activate account?",
      "The student will be able to log in again using the assigned mobile number and OTP. Old sessions stay signed out.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Activate", onPress: () => void applyStatus("ACTIVE") },
      ],
    );
  }

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading && !student) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading student…</Text>
      </View>
    );
  }

  if (error && !student) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load student</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!student) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Student not found</Text>
      </View>
    );
  }

  const enr = student.currentEnrollment;

  return (
    <ScrollView
      style={styles.wrap}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />
      }
    >
      {student.profileImageUrl ? (
        <Image source={{ uri: student.profileImageUrl }} style={styles.photo} />
      ) : null}

      <View style={styles.card}>
        <Text style={styles.section}>Student</Text>
        <Row label="Name" value={student.fullName} />
        <Row label="Admission no." value={student.admissionNumber} />
        <Row label="Mobile" value={student.mobileNumber} />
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
          value={student.accountStatus === "ACTIVE" ? "ACTIVE" : "INACTIVE"}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {student.accountStatus === "ACTIVE" ? (
          <Pressable
            style={[styles.dangerBtn, statusSaving && styles.btnDisabled]}
            onPress={confirmDeactivate}
            disabled={statusSaving}
            accessibilityRole="button"
            accessibilityLabel="Deactivate account"
          >
            {statusSaving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>Deactivate account</Text>
            )}
          </Pressable>
        ) : (
          <Pressable
            style={[styles.btn, statusSaving && styles.btnDisabled]}
            onPress={confirmActivate}
            disabled={statusSaving}
            accessibilityRole="button"
            accessibilityLabel="Activate account"
          >
            {statusSaving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>Activate account</Text>
            )}
          </Pressable>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Academic</Text>
        {enr ? (
          <>
            <Row label="Academic year" value={enr.academicYearName} />
            <Row label="Class" value={enr.className} />
            <Row label="Section" value={enr.sectionName} />
            <Row label="Enrollment" value={enr.status} />
          </>
        ) : (
          <Text style={styles.empty}>Not currently enrolled.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Profile</Text>
        <Row label="Date of birth" value={formatDate(student.dateOfBirth)} />
        <Row label="Gender" value={student.gender ?? "Not recorded"} />
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Enrollment</Text>
        {enr ? (
          <Text style={styles.body}>
            {enr.className} · Section {enr.sectionName} · from {formatDate(enr.startDate)}
          </Text>
        ) : (
          <Text style={styles.empty}>No current enrollment.</Text>
        )}
        <Pressable
          style={styles.btn}
          onPress={onViewHistory}
          accessibilityRole="button"
          accessibilityLabel="View enrollment history"
        >
          <Text style={styles.btnText}>View history</Text>
        </Pressable>
        {enr ? (
          <Pressable
            style={styles.secondaryBtn}
            onPress={onTransfer}
            accessibilityRole="button"
            accessibilityLabel="Transfer student"
          >
            <Text style={styles.secondaryBtnText}>Transfer student</Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.meta}>Added {formatDate(student.createdAt)}</Text>
    </ScrollView>
  );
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
  section: { fontSize: 13, fontWeight: "700", color: "#64748B", marginBottom: 10, textTransform: "uppercase" },
  row: { marginBottom: 10 },
  label: { fontSize: 13, color: "#64748B" },
  value: { fontSize: 17, color: "#0F172A", marginTop: 2 },
  body: { fontSize: 16, color: "#334155", marginBottom: 12 },
  empty: { fontSize: 16, color: "#64748B", marginBottom: 12 },
  meta: { color: "#94A3B8", fontSize: 13, textAlign: "center" },
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  muted: { color: "#64748B", textAlign: "center" },
  error: { color: "#B91C1C", marginBottom: 10, fontSize: 15 },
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
  dangerBtn: {
    backgroundColor: "#B91C1C",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 4,
  },
  btnDisabled: { opacity: 0.6 },
});
