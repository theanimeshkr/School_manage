import { useFocusEffect, useRoute } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";
import type { NotificationItem } from "../../types/notification";
import {
  formatNotificationTime,
  notificationTypeLabel,
} from "./NotificationListScreen";

export function NotificationDetailsScreen() {
  const route = useRoute();
  const notificationId = (route.params as { notificationId: string }).notificationId;
  const [item, setItem] = useState<NotificationItem | null>(null);
  const [loading, setLoading] = useState(true);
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
      const res = await api.getNotification(token, notificationId);
      setItem(res.notification);
      if (!res.notification.read) {
        const marked = await api.markNotificationRead(token, notificationId);
        setItem(marked.notification);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notification.");
    } finally {
      setLoading(false);
    }
  }, [notificationId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading && !item) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (error && !item) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load notification</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!item) return null;

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.type}>{notificationTypeLabel(item.type)}</Text>
      <Text style={styles.meta}>{formatNotificationTime(item.createdAt)}</Text>
      <Text style={styles.heading}>{item.title}</Text>
      <Text style={styles.body}>{item.body}</Text>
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
  type: { fontSize: 13, fontWeight: "700", color: "#1E3A8A" },
  meta: { color: "#64748B", marginTop: 4, marginBottom: 12 },
  heading: { fontSize: 22, fontWeight: "700", color: "#0F172A", marginBottom: 12 },
  body: { fontSize: 16, color: "#0F172A", lineHeight: 24 },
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
});
