import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState } from "react";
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
import type { NoticeAudienceTarget } from "../../types/notice";

const AUDIENCES: Array<{ value: NoticeAudienceTarget; label: string }> = [
  { value: "ALL", label: "Everyone" },
  { value: "STUDENT", label: "Students" },
  { value: "TEACHER", label: "Teachers" },
];

export function AdminNoticeCreateScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<NoticeAudienceTarget>("ALL");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(publish: boolean) {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.createNotice(token, {
        title: title.trim(),
        body: body.trim(),
        audience,
        publish,
      });
      navigation.replace("NoticeDetails", { noticeId: res.notice.id });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not save notice.";
      setError(message);
      Alert.alert("Notice", message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.label}>Title</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="Notice title"
        placeholderTextColor="#94A3B8"
      />
      <Text style={styles.label}>Body</Text>
      <TextInput
        style={[styles.input, styles.area]}
        value={body}
        onChangeText={setBody}
        placeholder="Announcement details"
        placeholderTextColor="#94A3B8"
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
        style={[styles.btn, saving && styles.disabled]}
        disabled={saving}
        onPress={() => void submit(false)}
      >
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Save draft</Text>}
      </Pressable>
      <Pressable
        style={[styles.secondary, saving && styles.disabled]}
        disabled={saving}
        onPress={() => void submit(true)}
      >
        <Text style={styles.secondaryText}>Publish now</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  error: { color: "#B91C1C", marginBottom: 8 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  area: { minHeight: 140, paddingTop: 12, textAlignVertical: "top" },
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
  btn: {
    marginTop: 20,
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  secondary: {
    marginTop: 10,
    backgroundColor: "#DBEAFE",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { color: "#1E3A8A", fontWeight: "700" },
  disabled: { opacity: 0.6 },
});
