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

export function EditPeriodScreen({ periodId }: { periodId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const allowLeave = useRef(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [original, setOriginal] = useState({ name: "", startTime: "", endTime: "" });
  const dirty =
    name !== original.name || startTime !== original.startTime || endTime !== original.endTime;

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        const res = await api.getPeriod(token, periodId);
        setName(res.period.name);
        setStartTime(res.period.startTime);
        setEndTime(res.period.endTime);
        setOriginal({
          name: res.period.name,
          startTime: res.period.startTime,
          endTime: res.period.endTime,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load this period.");
      } finally {
        setLoading(false);
      }
    })();
  }, [periodId]);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (allowLeave.current || !dirty) return;
      e.preventDefault();
      Alert.alert("Discard changes?", "Edits to this period will be lost.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation]);

  async function save() {
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await api.updatePeriod(token, periodId, {
        name: name.trim(),
        startTime: startTime.trim(),
        endTime: endTime.trim(),
      });
      allowLeave.current = true;
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the period.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <ActivityIndicator style={styles.loader} size="large" />;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.label}>Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} />
        <Text style={styles.label}>Start time (HH:MM)</Text>
        <TextInput style={styles.input} value={startTime} onChangeText={setStartTime} autoCapitalize="none" />
        <Text style={styles.label}>End time (HH:MM)</Text>
        <TextInput style={styles.input} value={endTime} onChangeText={setEndTime} autoCapitalize="none" />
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
