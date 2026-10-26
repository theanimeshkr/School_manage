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
  View,
} from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";
import type { LeaveRequestItem } from "../../types/leave";
import {
  formatLeaveDate,
  leaveStatusLabel,
  type PersonalLeaveParamList,
} from "./MyLeaveListScreen";

export function LeaveDetailsScreen({ canCancel = true }: { canCancel?: boolean }) {
  const route = useRoute<RouteProp<PersonalLeaveParamList, "LeaveDetails">>();
  const leaveId = route.params.leaveId;
  const [leave, setLeave] = useState<LeaveRequestItem | null>(null);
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

  async function cancel() {
    const token = await getAccessToken();
    if (!token || !leave) return;
    setBusy(true);
    try {
      const res = await api.cancelLeaveRequest(token, leave.id);
      setLeave(res.leave);
    } catch (e) {
      Alert.alert("Cancel leave", e instanceof Error ? e.message : "Could not cancel.");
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
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.status}>{leaveStatusLabel(leave.status)}</Text>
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
      {canCancel && leave.status === "PENDING" ? (
        <Pressable
          style={[styles.secondary, busy && { opacity: 0.6 }]}
          disabled={busy}
          onPress={() =>
            Alert.alert("Cancel request?", "This cannot be undone.", [
              { text: "Keep", style: "cancel" },
              { text: "Cancel request", style: "destructive", onPress: () => void cancel() },
            ])
          }
        >
          <Text style={styles.secondaryText}>Cancel request</Text>
        </Pressable>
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
  status: { fontSize: 14, fontWeight: "700", color: "#1E3A8A", marginBottom: 8 },
  dates: { fontSize: 20, fontWeight: "700", color: "#0F172A", marginBottom: 16 },
  label: { fontSize: 14, fontWeight: "600", color: "#64748B", marginTop: 12, marginBottom: 4 },
  body: { fontSize: 16, color: "#0F172A", lineHeight: 22 },
  btn: {
    marginTop: 8,
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 140,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "600" },
  secondary: {
    marginTop: 24,
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEE2E2",
  },
  secondaryText: { color: "#991B1B", fontWeight: "700" },
});
