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

export function EditAcademicYearScreen({ academicYearId }: { academicYearId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const allowLeave = useRef(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("PLANNING");
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [original, setOriginal] = useState({ name: "", startDate: "", endDate: "" });

  const datesLocked = status === "ACTIVE";
  const dirty =
    name !== original.name ||
    (!datesLocked && (startDate !== original.startDate || endDate !== original.endDate));

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        const res = await api.getAcademicYear(token, academicYearId);
        setStatus(res.academicYear.status);
        setName(res.academicYear.name);
        setStartDate(res.academicYear.startDate);
        setEndDate(res.academicYear.endDate);
        setOriginal({
          name: res.academicYear.name,
          startDate: res.academicYear.startDate,
          endDate: res.academicYear.endDate,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load this academic year.");
      } finally {
        setLoading(false);
      }
    })();
  }, [academicYearId]);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (allowLeave.current || !dirty) return;
      e.preventDefault();
      Alert.alert("Discard changes?", "Edits to this academic year will be lost.", [
        { text: "Keep editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => navigation.dispatch(e.data.action),
        },
      ]);
    });
    return unsub;
  }, [dirty, navigation]);

  function submit() {
    if (saving) return;
    if (name.trim().length < 2) {
      setError("Enter a valid academic year name.");
      return;
    }
    Alert.alert("Save academic year?", name.trim(), [
      { text: "Cancel", style: "cancel" },
      {
        text: "Save",
        onPress: () => {
          void doSave();
        },
      },
    ]);
  }

  async function doSave() {
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const body: { name?: string; startDate?: string; endDate?: string } = {};
      if (name.trim() !== original.name) body.name = name.trim();
      if (!datesLocked) {
        if (startDate.trim() !== original.startDate) body.startDate = startDate.trim();
        if (endDate.trim() !== original.endDate) body.endDate = endDate.trim();
      }
      await api.updateAcademicYear(token, academicYearId, body);
      allowLeave.current = true;
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the academic year.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <ActivityIndicator style={styles.loader} size="large" />
    );
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.label}>Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} autoCapitalize="none" />
        <Text style={styles.label}>Start date</Text>
        <TextInput
          style={[styles.input, datesLocked && styles.inputDisabled]}
          value={startDate}
          onChangeText={setStartDate}
          editable={!datesLocked}
          autoCapitalize="none"
        />
        <Text style={styles.label}>End date</Text>
        <TextInput
          style={[styles.input, datesLocked && styles.inputDisabled]}
          value={endDate}
          onChangeText={setEndDate}
          editable={!datesLocked}
          autoCapitalize="none"
        />
        {datesLocked ? (
          <Text style={styles.hint}>Dates for the active year cannot be changed.</Text>
        ) : null}
        <Pressable style={[styles.btn, saving && styles.btnDisabled]} onPress={submit} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Save</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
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
  inputDisabled: { backgroundColor: "#E2E8F0", color: "#64748B" },
  hint: { color: "#64748B", marginTop: 12, fontSize: 14 },
  error: { color: "#B91C1C", fontSize: 15 },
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
