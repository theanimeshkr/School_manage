import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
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
import type { NoticeAudienceTarget, NoticeItem } from "../../types/notice";
import { audienceLabel, formatNoticeDate } from "./NoticeListScreen";

const AUDIENCES: Array<{ value: NoticeAudienceTarget; label: string }> = [
  { value: "ALL", label: "Everyone" },
  { value: "STUDENT", label: "Students" },
  { value: "TEACHER", label: "Teachers" },
];

export function AdminNoticeDetailsScreen() {
  const route = useRoute<RouteProp<MoreStackParamList, "NoticeDetails">>();
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const noticeId = route.params.noticeId;
  const [notice, setNotice] = useState<NoticeItem | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<NoticeAudienceTarget>("ALL");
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
      const res = await api.getNotice(token, noticeId);
      setNotice(res.notice);
      setTitle(res.notice.title);
      setBody(res.notice.body);
      setAudience(res.notice.audience);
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

  async function saveEdits() {
    const token = await getAccessToken();
    if (!token || !notice) return;
    setBusy(true);
    try {
      const res = await api.updateNotice(token, notice.id, {
        title: title.trim(),
        body: body.trim(),
        audience,
      });
      setNotice(res.notice);
      setEditing(false);
    } catch (e) {
      Alert.alert("Notice", e instanceof Error ? e.message : "Could not update.");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: "PUBLISHED" | "ARCHIVED") {
    const token = await getAccessToken();
    if (!token || !notice) return;
    setBusy(true);
    try {
      const res = await api.setNoticeStatus(token, notice.id, status);
      setNotice(res.notice);
    } catch (e) {
      Alert.alert("Notice", e instanceof Error ? e.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const token = await getAccessToken();
    if (!token || !notice) return;
    setBusy(true);
    try {
      await api.deleteNotice(token, notice.id);
      navigation.goBack();
    } catch (e) {
      Alert.alert("Notice", e instanceof Error ? e.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  }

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
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.status}>{notice.status}</Text>
      <Text style={styles.meta}>
        {audienceLabel(notice.audience)} • {formatNoticeDate(notice.publishedAt ?? notice.createdAt)}
      </Text>

      {editing ? (
        <>
          <Text style={styles.label}>Title</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} />
          <Text style={styles.label}>Body</Text>
          <TextInput
            style={[styles.input, styles.area]}
            value={body}
            onChangeText={setBody}
            multiline
          />
          <Text style={styles.label}>Audience</Text>
          <View style={styles.chips}>
            {AUDIENCES.map((item) => (
              <Pressable
                key={item.value}
                style={[styles.chip, audience === item.value && styles.chipOn]}
                onPress={() => setAudience(item.value)}
              >
                <Text style={[styles.chipText, audience === item.value && styles.chipTextOn]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={[styles.btn, busy && styles.disabled]}
            disabled={busy}
            onPress={() => void saveEdits()}
          >
            <Text style={styles.btnText}>Save changes</Text>
          </Pressable>
          <Pressable style={styles.linkBtn} onPress={() => setEditing(false)}>
            <Text style={styles.linkText}>Cancel edit</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.heading}>{notice.title}</Text>
          <Text style={styles.body}>{notice.body}</Text>
          {notice.status !== "ARCHIVED" ? (
            <Pressable style={styles.linkBtn} onPress={() => setEditing(true)}>
              <Text style={styles.linkText}>Edit</Text>
            </Pressable>
          ) : null}
        </>
      )}

      {notice.status === "DRAFT" ? (
        <View style={styles.actions}>
          <Pressable
            style={[styles.btn, busy && styles.disabled]}
            disabled={busy}
            onPress={() => void setStatus("PUBLISHED")}
          >
            <Text style={styles.btnText}>Publish</Text>
          </Pressable>
          <Pressable
            style={[styles.warn, busy && styles.disabled]}
            disabled={busy}
            onPress={() => void setStatus("ARCHIVED")}
          >
            <Text style={styles.warnText}>Archive</Text>
          </Pressable>
          <Pressable
            style={[styles.danger, busy && styles.disabled]}
            disabled={busy}
            onPress={() =>
              Alert.alert("Delete draft?", "This cannot be undone.", [
                { text: "Keep", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => void remove() },
              ])
            }
          >
            <Text style={styles.dangerText}>Delete draft</Text>
          </Pressable>
        </View>
      ) : null}

      {notice.status === "PUBLISHED" ? (
        <Pressable
          style={[styles.warn, busy && styles.disabled]}
          disabled={busy}
          onPress={() => void setStatus("ARCHIVED")}
        >
          <Text style={styles.warnText}>Archive</Text>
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
  status: { fontSize: 13, fontWeight: "700", color: "#1E3A8A" },
  meta: { color: "#64748B", marginTop: 4, marginBottom: 12 },
  heading: { fontSize: 22, fontWeight: "700", color: "#0F172A", marginBottom: 12 },
  body: { fontSize: 16, color: "#0F172A", lineHeight: 24 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  area: { minHeight: 120, paddingTop: 12, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
  actions: { marginTop: 8 },
  btn: {
    marginTop: 14,
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  warn: {
    marginTop: 10,
    backgroundColor: "#FEF3C7",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  warnText: { color: "#92400E", fontWeight: "700" },
  danger: {
    marginTop: 10,
    backgroundColor: "#FEE2E2",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerText: { color: "#991B1B", fontWeight: "700" },
  linkBtn: { marginTop: 12, alignItems: "center" },
  linkText: { color: "#1D4ED8", fontWeight: "700" },
  disabled: { opacity: 0.6 },
});
