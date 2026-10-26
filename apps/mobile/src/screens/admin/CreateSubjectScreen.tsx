import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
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
import type { CatalogSubject } from "../../types/subject";

export function CreateSubjectScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CatalogSubject | null>(null);
  const dirty = !created && (Boolean(name) || Boolean(code));

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty) return;
      e.preventDefault();
      Alert.alert("Discard subject?", "The information you entered will be lost.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation]);

  function submit() {
    if (submitting) return;
    const trimmedName = name.trim();
    const trimmedCode = code.trim();
    if (trimmedName.length < 2) {
      setError("Enter a subject name of at least 2 characters.");
      return;
    }
    if (!trimmedCode) {
      setError("Enter a subject code.");
      return;
    }
    Alert.alert("Create subject?", `${trimmedName} (${trimmedCode.toUpperCase()}) will start as active.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Create", onPress: () => void doCreate() },
    ]);
  }

  async function doCreate() {
    const token = await getAccessToken();
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createSubject(token, { name: name.trim(), code: code.trim() });
      setCreated(res.subject);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the subject.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        {created ? (
          <View style={styles.card}>
            <Text style={styles.success}>Subject created</Text>
            <Text style={styles.value}>{created.name}</Text>
            <Text style={styles.meta}>{created.code}</Text>
            <Pressable
              style={styles.btn}
              onPress={() => navigation.navigate("SubjectDetails", { subjectId: created.id })}
            >
              <Text style={styles.btnText}>Open subject</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Text style={styles.label}>Subject name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Mathematics"
              placeholderTextColor="#94A3B8"
            />
            <Text style={styles.label}>Subject code</Text>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              placeholder="MATH"
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <Pressable style={[styles.btn, submitting && styles.btnDisabled]} onPress={submit} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Create subject</Text>}
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  error: { color: "#B91C1C", fontSize: 15 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16 },
  success: { color: "#166534", fontWeight: "700", marginBottom: 8 },
  value: { fontSize: 20, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 16 },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
