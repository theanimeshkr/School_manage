import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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

export function EditSubjectScreen({ subjectId }: { subjectId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const allowLeave = useRef(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [originalName, setOriginalName] = useState("");
  const [originalCode, setOriginalCode] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const dirty = name !== originalName || code !== originalCode;

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        const res = await api.getSubject(token, subjectId);
        setName(res.subject.name);
        setCode(res.subject.code);
        setOriginalName(res.subject.name);
        setOriginalCode(res.subject.code);
        setStatus(res.subject.status);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load this subject.");
      } finally {
        setLoading(false);
      }
    })();
  }, [subjectId]);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (allowLeave.current || !dirty) return;
      e.preventDefault();
      Alert.alert("Discard changes?", "Edits to this subject will be lost.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation]);

  async function save() {
    const token = await getAccessToken();
    if (!token) return;
    if (name.trim().length < 2) {
      setError("Enter a subject name of at least 2 characters.");
      return;
    }
    if (!code.trim()) {
      setError("Enter a subject code.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.updateSubject(token, subjectId, { name: name.trim(), code: code.trim() });
      allowLeave.current = true;
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the subject.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <ActivityIndicator style={styles.loader} size="large" />;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.label}>Subject name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} />
        <Text style={styles.label}>Subject code</Text>
        <TextInput
          style={styles.input}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <Text style={styles.label}>Status</Text>
        <View style={styles.readonly}>
          <Text style={styles.readonlyText}>{status === "ACTIVE" ? "Active" : "Inactive"}</Text>
        </View>
        <Pressable style={[styles.btn, saving && styles.btnDisabled]} onPress={() => void save()} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Save</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16 },
  loader: { flex: 1, backgroundColor: "transparent" },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  readonly: {
    backgroundColor: "#E2E8F0",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  readonlyText: { fontSize: 16, color: "#475569" },
  error: { color: "#B91C1C" },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
