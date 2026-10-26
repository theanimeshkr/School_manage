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
import type { StudentsStackParamList } from "../../navigation/students";
import { getAccessToken } from "../../session";

function toDateInput(value: string | null) {
  if (!value) return "";
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function EditStudentScreen({ studentId }: { studentId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<StudentsStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [placement, setPlacement] = useState("Not enrolled");
  const [original, setOriginal] = useState({ fullName: "", dateOfBirth: "", gender: "" });

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        const { student } = await api.getStudent(token, studentId);
        const dob = toDateInput(student.dateOfBirth);
        const g = student.gender ?? "";
        setFullName(student.fullName);
        setDateOfBirth(dob);
        setGender(g);
        setAdmissionNumber(student.admissionNumber);
        setMobileNumber(student.mobileNumber);
        setPlacement(
          student.currentEnrollment
            ? `${student.currentEnrollment.className} · Section ${student.currentEnrollment.sectionName}`
            : "Not enrolled",
        );
        setOriginal({ fullName: student.fullName, dateOfBirth: dob, gender: g });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load this student.");
      } finally {
        setLoading(false);
      }
    })();
  }, [studentId]);

  const dirty =
    fullName !== original.fullName ||
    dateOfBirth !== original.dateOfBirth ||
    gender !== original.gender;

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty || saving) return;
      e.preventDefault();
      Alert.alert("Discard changes?", "Your edits will be lost.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation, saving]);

  async function save() {
    if (saving) return;
    if (fullName.trim().length < 2) {
      setError("Enter the student’s full name.");
      return;
    }
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await api.updateStudent(token, studentId, {
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim() ? dateOfBirth.trim() : null,
        gender: gender ? gender : null,
      });
      navigation.goBack();
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not save changes.";
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading student…</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.label}>Full name</Text>
        <TextInput style={styles.input} value={fullName} onChangeText={setFullName} autoCapitalize="words" />

        <Text style={styles.label}>Date of birth</Text>
        <TextInput
          style={styles.input}
          value={dateOfBirth}
          onChangeText={setDateOfBirth}
          placeholder="YYYY-MM-DD"
          placeholderTextColor="#94A3B8"
        />

        <Text style={styles.label}>Gender</Text>
        <View style={styles.chips}>
          {["Female", "Male", "Other"].map((g) => (
            <Pressable
              key={g}
              onPress={() => setGender(gender === g ? "" : g)}
              style={[styles.chip, gender === g && styles.chipOn]}
            >
              <Text style={[styles.chipText, gender === g && styles.chipTextOn]}>{g}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.readonlyLabel}>Admission number</Text>
        <Text style={styles.readonly}>{admissionNumber}</Text>
        <Text style={styles.readonlyLabel}>Mobile number</Text>
        <Text style={styles.readonly}>{mobileNumber}</Text>
        <Text style={styles.readonlyLabel}>Class / section</Text>
        <Text style={styles.readonly}>{placement}</Text>

        <Pressable style={[styles.btn, saving && styles.btnDisabled]} onPress={() => void save()} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Save</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "transparent", gap: 8 },
  muted: { color: "#64748B" },
  error: { color: "#B91C1C", marginBottom: 12, fontSize: 15 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: "#0F172A" },
  chipText: { color: "#334155", fontWeight: "600" },
  chipTextOn: { color: "#fff" },
  readonlyLabel: { fontSize: 13, color: "#64748B", marginTop: 16 },
  readonly: { fontSize: 16, color: "#0F172A", marginTop: 4 },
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
