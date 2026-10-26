import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken } from "../../session";
import type { LeaveRequestItem, LeaveStatus } from "../../types/leave";
import { formatLeaveDate, leaveStatusLabel } from "./MyLeaveListScreen";

type StatusFilter = LeaveStatus | "ALL";

export function AdminLeaveListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [items, setItems] = useState<LeaveRequestItem[]>([]);
  const [status, setStatus] = useState<StatusFilter>("PENDING");
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "replace" | "append", nextStatus = status) => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
        return;
      }
      try {
        setError(null);
        const res = await api.listLeaveRequests(token, {
          status: nextStatus,
          cursor: mode === "append" ? cursor ?? undefined : undefined,
          take: 30,
        });
        setItems((prev) => (mode === "append" ? [...prev, ...res.leaves] : res.leaves));
        setCursor(res.nextCursor);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load leave requests.");
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [cursor, status],
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      setCursor(null);
      void (async () => {
        const token = await getAccessToken();
        if (!token) {
          setError("You are not signed in.");
          setLoading(false);
          return;
        }
        try {
          setError(null);
          const res = await api.listLeaveRequests(token, { status, take: 30 });
          setItems(res.leaves);
          setCursor(res.nextCursor);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Could not load leave requests.");
        } finally {
          setLoading(false);
        }
      })();
    }, [status]),
  );

  if (loading && items.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading leave requests…</Text>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.wrap}
      contentContainerStyle={styles.content}
      data={items}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            setCursor(null);
            void load("replace");
          }}
        />
      }
      onEndReached={() => {
        if (!cursor || loadingMore) return;
        setLoadingMore(true);
        void load("append");
      }}
      ListHeaderComponent={
        <View style={styles.chips}>
          {(["PENDING", "APPROVED", "REJECTED", "ALL"] as StatusFilter[]).map((value) => (
            <Pressable
              key={value}
              style={[styles.chip, status === value && styles.chipOn]}
              onPress={() => setStatus(value)}
            >
              <Text style={[styles.chipText, status === value && styles.chipTextOn]}>
                {value === "ALL" ? "All" : leaveStatusLabel(value)}
              </Text>
            </Pressable>
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>No leave requests in this filter.</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate("LeaveDetails", { leaveId: item.id })}
        >
          <Text style={styles.name}>{item.requesterName ?? item.requesterType}</Text>
          <Text style={styles.meta}>
            {leaveStatusLabel(item.status)} • {item.requesterType}
          </Text>
          <Text style={styles.dates}>
            {formatLeaveDate(item.startDate)} → {formatLeaveDate(item.endDate)}
          </Text>
          <Text style={styles.reason} numberOfLines={2}>
            {item.reason}
          </Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40, flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 8,
  },
  muted: { color: "#64748B" },
  empty: { color: "#64748B", textAlign: "center", marginTop: 24 },
  error: { color: "#B91C1C", marginTop: 8, width: "100%" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: "#0F172A" },
  chipText: { color: "#334155", fontWeight: "600" },
  chipTextOn: { color: "#fff" },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 10 },
  name: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 13 },
  dates: { marginTop: 6, fontSize: 15, fontWeight: "600", color: "#0F172A" },
  reason: { color: "#64748B", marginTop: 6, fontSize: 14 },
});
