import { useFocusEffect, useNavigation } from "@react-navigation/native";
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
import type { NotificationItem } from "../../types/notification";

export type NotificationsParamList = {
  NotificationList: undefined;
  NotificationDetails: { notificationId: string };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatNotificationTime(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function notificationTypeLabel(type: string) {
  if (type === "NOTICE") return "Notice";
  return type.charAt(0) + type.slice(1).toLowerCase();
}

export function NotificationListScreen() {
  const navigation = useNavigation<{
    navigate: (screen: "NotificationDetails", params: { notificationId: string }) => void;
    setOptions: (options: Record<string, unknown>) => void;
  }>();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasUnread = items.some((n) => !n.read);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: hasUnread
        ? () => (
            <Pressable
              onPress={() => void markAll()}
              disabled={markingAll}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={styles.headerLink}>{markingAll ? "…" : "Read all"}</Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, hasUnread, markingAll]);

  async function markAll() {
    const token = await getAccessToken();
    if (!token) return;
    setMarkingAll(true);
    try {
      await api.markAllNotificationsRead(token);
      setItems((prev) =>
        prev.map((n) =>
          n.read ? n : { ...n, read: true, readAt: new Date().toISOString() },
        ),
      );
    } catch {
      // Keep list; user can retry via refresh
    } finally {
      setMarkingAll(false);
    }
  }

  const loadPage = useCallback(
    async (mode: "replace" | "append") => {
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
        const res = await api.listNotifications(token, {
          cursor: mode === "append" ? cursor ?? undefined : undefined,
          take: 30,
        });
        setItems((prev) =>
          mode === "append" ? [...prev, ...res.notifications] : res.notifications,
        );
        setCursor(res.nextCursor);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load notifications.");
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [cursor],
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
          const res = await api.listNotifications(token, { take: 30 });
          setItems(res.notifications);
          setCursor(res.nextCursor);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Could not load notifications.");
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
        <Text style={styles.muted}>Loading notifications…</Text>
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load inbox</Text>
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
      ListEmptyComponent={<Text style={styles.empty}>No notifications yet.</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={[styles.card, !item.read && styles.cardUnread]}
          onPress={() =>
            navigation.navigate("NotificationDetails", { notificationId: item.id })
          }
        >
          <View style={styles.row}>
            {!item.read ? <View style={styles.dot} /> : <View style={styles.dotSpacer} />}
            <View style={styles.cardBody}>
              <Text style={styles.type}>{notificationTypeLabel(item.type)}</Text>
              <Text style={[styles.cardTitle, !item.read && styles.cardTitleUnread]}>
                {item.title}
              </Text>
              <Text style={styles.meta}>{formatNotificationTime(item.createdAt)}</Text>
              <Text style={styles.preview} numberOfLines={2}>
                {item.body}
              </Text>
            </View>
          </View>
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
  headerLink: { color: "#1D4ED8", fontWeight: "700", fontSize: 15, paddingHorizontal: 8 },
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
  cardUnread: { backgroundColor: "#EFF6FF" },
  row: { flexDirection: "row", alignItems: "flex-start" },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2563EB",
    marginTop: 6,
    marginRight: 10,
  },
  dotSpacer: { width: 8, marginRight: 10 },
  cardBody: { flex: 1 },
  type: { fontSize: 12, fontWeight: "700", color: "#1E3A8A", marginBottom: 2 },
  cardTitle: { fontSize: 16, fontWeight: "600", color: "#0F172A" },
  cardTitleUnread: { fontWeight: "700" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 13 },
  preview: { color: "#475569", marginTop: 6, fontSize: 14, lineHeight: 20 },
});
