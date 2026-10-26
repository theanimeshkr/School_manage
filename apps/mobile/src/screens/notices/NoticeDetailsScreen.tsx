import { useFocusEffect, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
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
import type { NoticeItem } from "../../types/notice";
import {
  audienceLabel,
  formatNoticeDate,
  type ConsumerNoticesParamList,
} from "./NoticeListScreen";

export function NoticeDetailsScreen() {
  const route = useRoute<RouteProp<ConsumerNoticesParamList, "NoticeDetails">>();
  const noticeId = route.params.noticeId;
  const [notice, setNotice] = useState<NoticeItem | null>(null);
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
      const res = await api.getNotice(token, noticeId);
      setNotice(res.notice);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notice.");
    } finally {
      setLoading(false);
    }
  }, [noticeId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading && !notice) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (error && !notice) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load notice</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!notice) return null;

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.meta}>
        {formatNoticeDate(notice.publishedAt ?? notice.createdAt)}
        {" • "}
        {audienceLabel(notice.audience)}
      </Text>
      <Text style={styles.heading}>{notice.title}</Text>
      <Text style={styles.body}>{notice.body}</Text>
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
  meta: { color: "#64748B", fontSize: 13, marginBottom: 8 },
  heading: { fontSize: 22, fontWeight: "700", color: "#0F172A", marginBottom: 16 },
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
