import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useLayoutEffect, useState } from "react";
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
import { getAccessToken } from "../../session";
import type { LeaveRequestItem, LeaveStatus } from "../../types/leave";

export type PersonalLeaveParamList = {
  LeaveList: undefined;
  LeaveCreate: undefined;
  LeaveDetails: { leaveId: string };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatLeaveDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return value;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

export function leaveStatusLabel(status: LeaveStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function MyLeaveListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<PersonalLeaveParamList>>();
  const [items, setItems] = useState<LeaveRequestItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => navigation.navigate("LeaveCreate")}
          accessibilityRole="button"
          hitSlop={8}
        >
          <Text style={styles.headerLink}>New</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  const loadPage = useCallback(async (mode: "replace" | "append") => {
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
  }, [cursor]);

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
          const res = await api.listLeaveRequests(token, { take: 30 });
          setItems(res.leaves);
          setCursor(res.nextCursor);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Could not load leave requests.");
        } finally {
          setLoading(false);
        }
      })();
    }, []),
  );

  if (loading && items.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading leave…</Text>
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load leave</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void loadPage("replace")}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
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
            void loadPage("replace");
          }}
        />
      }
      onEndReached={() => {
        if (!cursor || loadingMore) return;
        setLoadingMore(true);
        void loadPage("append");
      }}
      ListEmptyComponent={<Text style={styles.empty}>No leave requests yet.</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate("LeaveDetails", { leaveId: item.id })}
        >
          <Text style={styles.status}>{leaveStatusLabel(item.status)}</Text>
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
  title: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  muted: { color: "#64748B", textAlign: "center" },
  empty: { color: "#64748B", textAlign: "center", marginTop: 24, fontSize: 16 },
  headerLink: { color: "#1D4ED8", fontWeight: "700", fontSize: 16, paddingHorizontal: 8 },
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
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  status: { fontSize: 13, fontWeight: "700", color: "#1E3A8A", marginBottom: 4 },
  dates: { fontSize: 16, fontWeight: "600", color: "#0F172A" },
  reason: { color: "#64748B", marginTop: 6, fontSize: 14 },
});
