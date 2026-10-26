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
import type { CatalogClass } from "../../types/catalog";

export function CreateClassScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CatalogClass | null>(null);
  const dirty = !created && Boolean(name);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty) return;
      e.preventDefault();
      Alert.alert("Discard class?", "The information you entered will be lost.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation]);

  function submit() {
    if (submitting) return;
    if (!name.trim()) {
      setError("Enter a class name, such as 10.");
      return;
    }
    Alert.alert("Create class?", `Class ${name.trim()} will start as active.`, [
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
      const res = await api.createClass(token, { name: name.trim() });
      setCreated(res.class);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the class.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        {created ? (
          <View style={styles.card}>
            <Text style={styles.success}>Class created</Text>
            <Text style={styles.value}>Class {created.name}</Text>
            <Pressable
              style={styles.btn}
              onPress={() => navigation.navigate("ClassDetails", { classId: created.id })}
            >
              <Text style={styles.btnText}>Open class</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Text style={styles.label}>Class name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="10"
              placeholderTextColor="#94A3B8"
            />
            <Pressable style={[styles.btn, submitting && styles.btnDisabled]} onPress={submit} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Create class</Text>}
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
