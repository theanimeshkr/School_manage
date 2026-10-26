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

export function ChangeStudentMobileScreen({ studentId }: { studentId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<StudentsStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentNumber, setCurrentNumber] = useState("");
  const [newNumber, setNewNumber] = useState("");
  const [studentName, setStudentName] = useState("");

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
        setCurrentNumber(student.mobileNumber);
        setStudentName(student.fullName);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load this student.");
      } finally {
        setLoading(false);
      }
    })();
  }, [studentId]);

  const dirty = newNumber.trim().length > 0;

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty || saving) return;
      e.preventDefault();
      Alert.alert("Discard change?", "The new mobile number will not be saved.", [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [dirty, navigation, saving]);

  function confirmChange() {
    const next = newNumber.trim();
    if (!next) {
      setError("Enter the new mobile number.");
      return;
    }
    Alert.alert(
      "Change login number?",
      "This student’s login number will change. The old number will no longer work for OTP login, and they may be signed out of existing sessions. They must use the new number for future login.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm change", style: "destructive", onPress: () => void submit(next) },
      ],
    );
  }

  async function submit(next: string) {
    if (saving) return;
    const token = await getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await api.changeStudentMobile(token, studentId, next);
      navigation.goBack();
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not change the mobile number.";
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
        {studentName ? <Text style={styles.name}>{studentName}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.label}>Current number</Text>
        <Text style={styles.readonly}>{currentNumber || "—"}</Text>

        <Text style={styles.label}>New mobile number</Text>
        <TextInput
          style={styles.input}
          value={newNumber}
          onChangeText={setNewNumber}
          keyboardType="phone-pad"
          placeholder="10-digit number"
          placeholderTextColor="#94A3B8"
          editable={!saving}
          autoComplete="tel"
        />

        <Text style={styles.warning}>
          The student’s login number will change. The old number will no longer be used for login.
          Existing student sessions may be signed out. The student must use the new number for future
          OTP login.
        </Text>

        <Pressable
          style={[styles.btn, saving && styles.btnDisabled]}
          onPress={confirmChange}
          disabled={saving}
          accessibilityRole="button"
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Confirm change</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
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
  muted: { color: "#64748B" },
  name: { fontSize: 18, fontWeight: "700", color: "#0F172A", marginBottom: 12 },
  error: { color: "#B91C1C", marginBottom: 12, fontSize: 15 },
  label: { fontSize: 13, fontWeight: "600", color: "#64748B", marginBottom: 6, marginTop: 8 },
  readonly: {
    fontSize: 17,
    color: "#0F172A",
    backgroundColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 17,
    color: "#0F172A",
  },
  warning: { marginTop: 16, fontSize: 14, lineHeight: 20, color: "#334155" },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
