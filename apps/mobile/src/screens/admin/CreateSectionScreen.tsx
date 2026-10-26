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
} from "react-native";
import { api } from "../../api";
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken } from "../../session";

export function CreateSectionScreen({ classId }: { classId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const allowLeave = useRef(false);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = Boolean(name);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (allowLeave.current || !dirty) return;
      e.preventDefault();
      Alert.alert("Discard section?", "The information you entered will be lost.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation]);

  async function doCreate() {
    const token = await getAccessToken();
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createSection(token, classId, { name: name.trim() });
      allowLeave.current = true;
      navigation.replace("SectionDetails", { sectionId: res.section.id });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the section.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.label}>Section name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="A"
          placeholderTextColor="#94A3B8"
        />
        <Pressable
          style={[styles.btn, submitting && styles.btnDisabled]}
          onPress={() => {
            if (!name.trim()) {
              setError("Enter a section name, such as A.");
              return;
            }
            Alert.alert("Create section?", name.trim(), [
              { text: "Cancel", style: "cancel" },
              { text: "Create", onPress: () => void doCreate() },
            ]);
          }}
          disabled={submitting}
        >
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Create section</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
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
