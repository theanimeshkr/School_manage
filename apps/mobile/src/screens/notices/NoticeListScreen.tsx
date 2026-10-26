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
import { getAccessToken } from "../../session";
import type { NoticeItem } from "../../types/notice";

export type ConsumerNoticesParamList = {
  NoticeList: undefined;
  NoticeDetails: { noticeId: string };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatNoticeDate(value: string | null) {
  if (!value) return "—";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return value;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

export function audienceLabel(audience: NoticeItem["audience"]) {
  if (audience === "ALL") return "Everyone";
  if (audience === "STUDENT") return "Students";
  return "Teachers";
}

export function NoticeListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ConsumerNoticesParamList>>();
  const [items, setItems] = useState<NoticeItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      const res = await api.listNotices(token, {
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
          const res = await api.listNotices(token, { take: 30 });
          setItems(res.notices);
          setCursor(res.nextCursor);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Could not load notices.");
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
        <Text style={styles.muted}>Loading notices…</Text>
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load notices</Text>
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
      ListEmptyComponent={<Text style={styles.empty}>No notices yet.</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate("NoticeDetails", { noticeId: item.id })}
        >
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.meta}>
            {formatNoticeDate(item.publishedAt ?? item.createdAt)}
            {item.audience !== "ALL" ? ` • ${audienceLabel(item.audience)}` : ""}
          </Text>
          <Text style={styles.preview} numberOfLines={2}>
            {item.body}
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
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 13 },
  preview: { color: "#475569", marginTop: 8, fontSize: 14, lineHeight: 20 },
});
