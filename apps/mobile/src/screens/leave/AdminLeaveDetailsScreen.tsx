import { useFocusEffect, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../api";
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken } from "../../session";
import type { LeaveRequestItem } from "../../types/leave";
import { formatLeaveDate, leaveStatusLabel } from "./MyLeaveListScreen";

export function AdminLeaveDetailsScreen() {
  const route = useRoute<RouteProp<MoreStackParamList, "LeaveDetails">>();
  const leaveId = route.params.leaveId;
  const [leave, setLeave] = useState<LeaveRequestItem | null>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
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
      const res = await api.getLeaveRequest(token, leaveId);
      setLeave(res.leave);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load leave request.");
    } finally {
      setLoading(false);
    }
  }, [leaveId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  async function decide(status: "APPROVED" | "REJECTED") {
    const token = await getAccessToken();
    if (!token || !leave) return;
    setBusy(true);
    try {
      const res = await api.decideLeaveRequest(token, leave.id, {
        status,
        note: status === "REJECTED" ? note.trim() : note.trim() || undefined,
      });
      setLeave(res.leave);
    } catch (e) {
      Alert.alert("Leave decision", e instanceof Error ? e.message : "Could not update.");
    } finally {
      setBusy(false);
    }
  }

  if (loading && !leave) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (error && !leave) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load request</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!leave) return null;

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.status}>{leaveStatusLabel(leave.status)}</Text>
      <Text style={styles.name}>{leave.requesterName ?? leave.requesterType}</Text>
      <Text style={styles.meta}>{leave.requesterType}</Text>
      <Text style={styles.dates}>
        {formatLeaveDate(leave.startDate)} → {formatLeaveDate(leave.endDate)}
      </Text>
      <Text style={styles.label}>Reason</Text>
      <Text style={styles.body}>{leave.reason}</Text>
      {leave.decisionNote ? (
        <>
          <Text style={styles.label}>Decision note</Text>
          <Text style={styles.body}>{leave.decisionNote}</Text>
        </>
      ) : null}

      {leave.status === "PENDING" ? (
        <View style={styles.actions}>
          <Text style={styles.label}>Decision note (required to reject)</Text>
          <TextInput
            style={styles.input}
            value={note}
            onChangeText={setNote}
            placeholder="Optional for approve; required for reject"
            placeholderTextColor="#94A3B8"
            multiline
          />
          <Pressable
            style={[styles.btn, busy && { opacity: 0.6 }]}
            disabled={busy}
            onPress={() => void decide("APPROVED")}
          >
            <Text style={styles.btnText}>Approve</Text>
          </Pressable>
          <Pressable
            style={[styles.reject, busy && { opacity: 0.6 }]}
            disabled={busy}
            onPress={() => void decide("REJECTED")}
          >
            <Text style={styles.rejectText}>Reject</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  muted: { color: "#64748B", textAlign: "center" },
  status: { fontSize: 14, fontWeight: "700", color: "#1E3A8A" },
  name: { fontSize: 22, fontWeight: "700", color: "#0F172A", marginTop: 6 },
  meta: { color: "#64748B", marginTop: 2 },
  dates: { fontSize: 18, fontWeight: "700", color: "#0F172A", marginTop: 14 },
  label: { fontSize: 14, fontWeight: "600", color: "#64748B", marginTop: 14, marginBottom: 4 },
  body: { fontSize: 16, color: "#0F172A", lineHeight: 22 },
  actions: { marginTop: 8 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 88,
    paddingHorizontal: 14,
    paddingTop: 12,
    fontSize: 16,
    color: "#0F172A",
    textAlignVertical: "top",
  },
  btn: {
    marginTop: 14,
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  reject: {
    marginTop: 10,
    backgroundColor: "#FEE2E2",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rejectText: { color: "#991B1B", fontWeight: "700" },
});
