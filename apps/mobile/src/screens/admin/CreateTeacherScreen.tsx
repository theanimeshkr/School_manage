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
import type { TeachersStackParamList } from "../../navigation/teachers";
import { getAccessToken } from "../../session";
import type { TeacherDetails } from "../../types/teacher";

export function CreateTeacherScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<TeachersStackParamList>>();
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<TeacherDetails | null>(null);

  const dirty = !created && Boolean(fullName || mobileNumber || employeeNumber || dateOfBirth || gender);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty) return;
      e.preventDefault();
      Alert.alert("Discard teacher?", "The information you entered will be lost.", [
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

  async function submit() {
    if (submitting) return;
    if (fullName.trim().length < 2) {
      setError("Enter the teacher’s full name.");
      return;
    }
    if (!mobileNumber.trim()) {
      setError("Enter the mobile number assigned to this teacher.");
      return;
    }

    Alert.alert(
      "Create teacher?",
      `${fullName.trim()} will be able to sign in with the assigned mobile number.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Create",
          onPress: () => {
            void doCreate();
          },
        },
      ],
    );
  }

  async function doCreate() {
    const token = await getAccessToken();
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createTeacher(token, {
        fullName: fullName.trim(),
        mobileNumber: mobileNumber.trim(),
        employeeNumber: employeeNumber.trim() || undefined,
        dateOfBirth: dateOfBirth.trim() || undefined,
        gender: gender.trim() || undefined,
      });
      setCreated(res.teacher);
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not create the teacher.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        <Text style={styles.successTitle}>Teacher created successfully</Text>
        <View style={styles.card}>
          <Text style={styles.value}>{created.fullName}</Text>
          <Text style={styles.meta}>{created.mobileNumber}</Text>
          {created.employeeNumber ? (
            <Text style={styles.meta}>Employee {created.employeeNumber}</Text>
          ) : null}
        </View>
        <Pressable
          style={styles.btn}
          onPress={() => navigation.replace("TeacherDetails", { teacherId: created.id })}
        >
          <Text style={styles.btnText}>View teacher</Text>
        </Pressable>
        <Pressable style={styles.btnSecondary} onPress={() => navigation.navigate("TeacherList")}>
          <Text style={styles.btnSecondaryText}>Back to list</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.wrap}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.label}>Full name</Text>
        <TextInput style={styles.input} value={fullName} onChangeText={setFullName} autoCapitalize="words" />

        <Text style={styles.label}>Mobile number</Text>
        <TextInput
          style={styles.input}
          value={mobileNumber}
          onChangeText={setMobileNumber}
          keyboardType="phone-pad"
          placeholder="10-digit number"
          placeholderTextColor="#94A3B8"
        />

        <Text style={styles.label}>Employee number (optional)</Text>
        <TextInput
          style={styles.input}
          value={employeeNumber}
          onChangeText={setEmployeeNumber}
          autoCapitalize="characters"
        />

        <Text style={styles.label}>Date of birth (optional)</Text>
        <TextInput
          style={styles.input}
          value={dateOfBirth}
          onChangeText={setDateOfBirth}
          placeholder="YYYY-MM-DD"
          placeholderTextColor="#94A3B8"
        />

        <Text style={styles.label}>Gender (optional)</Text>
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

        <Pressable
          style={[styles.btn, submitting && styles.btnDisabled]}
          onPress={() => void submit()}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.btnText}>Create teacher</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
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
  error: { color: "#B91C1C", fontSize: 15, marginBottom: 8 },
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
  btnSecondary: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    backgroundColor: "#E2E8F0",
  },
  btnSecondaryText: { color: "#0F172A", fontWeight: "700", fontSize: 16 },
  successTitle: { fontSize: 22, fontWeight: "700", color: "#0F172A", marginBottom: 12 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginBottom: 16 },
  value: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 15 },
});
