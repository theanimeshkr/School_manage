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
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken } from "../../session";
import type { NoticeItem, NoticeStatus } from "../../types/notice";
import { audienceLabel, formatNoticeDate } from "./NoticeListScreen";

type StatusFilter = NoticeStatus | "ALL";

function statusLabel(status: NoticeStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function AdminNoticeListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [items, setItems] = useState<NoticeItem[]>([]);
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => navigation.navigate("NoticeCreate")} hitSlop={8}>
          <Text style={styles.headerLink}>New</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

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
        const res = await api.listNotices(token, {
          status: nextStatus,
          cursor: mode === "append" ? cursor ?? undefined : undefined,
          take: 30,
        });
        setItems((prev) => (mode === "append" ? [...prev, ...res.notices] : res.notices));
        setCursor(res.nextCursor);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load notices.");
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
          const res = await api.listNotices(token, { status, take: 30 });
          setItems(res.notices);
          setCursor(res.nextCursor);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Could not load notices.");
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
        <Text style={styles.muted}>Loading notices…</Text>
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
          {(["ALL", "DRAFT", "PUBLISHED", "ARCHIVED"] as StatusFilter[]).map((value) => (
            <Pressable
              key={value}
              style={[styles.chip, status === value && styles.chipOn]}
              onPress={() => setStatus(value)}
            >
              <Text style={[styles.chipText, status === value && styles.chipTextOn]}>
                {value === "ALL" ? "All" : statusLabel(value)}
              </Text>
            </Pressable>
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>No notices in this filter.</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate("NoticeDetails", { noticeId: item.id })}
        >
          <Text style={styles.status}>{statusLabel(item.status)}</Text>
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.meta}>
            {audienceLabel(item.audience)} • {formatNoticeDate(item.publishedAt ?? item.createdAt)}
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
  headerLink: { color: "#1D4ED8", fontWeight: "700", fontSize: 16, paddingHorizontal: 8 },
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
  status: { fontSize: 12, fontWeight: "700", color: "#1E3A8A", marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 13 },
});
