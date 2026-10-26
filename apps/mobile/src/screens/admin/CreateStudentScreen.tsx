import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useEffect, useMemo, useState } from "react";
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
import type { ClassOption, StudentDetails } from "../../types/student";

type YearOption = { id: string; name: string; status: string };

export function CreateStudentScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StudentsStackParamList>>();
  const [fullName, setFullName] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [yearId, setYearId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [years, setYears] = useState<YearOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<StudentDetails | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const dirty =
    !created &&
    Boolean(
      fullName || admissionNumber || mobileNumber || dateOfBirth || gender || yearId || classId || sectionId,
    );

  const sections = useMemo(
    () => classes.find((c) => c.id === classId)?.sections ?? [],
    [classes, classId],
  );

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const [y, c] = await Promise.all([api.listAcademicYears(token), api.listClasses(token)]);
        setYears(y.academicYears.filter((row) => row.status !== "CLOSED"));
        setClasses(c.classes);
      } catch {
        setCatalogError("Could not load years and classes. Check your connection.");
      }
    })();
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty) return;
      e.preventDefault();
      Alert.alert("Discard student?", "The information you entered will be lost.", [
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

  function Chip({
    label,
    selected,
    onPress,
  }: {
    label: string;
    selected: boolean;
    onPress: () => void;
  }) {
    return (
      <Pressable
        onPress={onPress}
        style={[styles.chip, selected && styles.chipOn]}
        accessibilityRole="button"
        accessibilityState={{ selected }}
      >
        <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
      </Pressable>
    );
  }

  async function submit() {
    if (submitting) return;
    if (fullName.trim().length < 2) {
      setError("Enter the student’s full name.");
      return;
    }
    if (!admissionNumber.trim()) {
      setError("Enter an admission number.");
      return;
    }
    if (!mobileNumber.trim()) {
      setError("Enter the mobile number assigned to this student.");
      return;
    }
    if (!yearId || !classId || !sectionId) {
      setError("Select academic year, class, and section.");
      return;
    }

    Alert.alert(
      "Create student?",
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
    if (!token || !yearId || !classId || !sectionId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createStudent(token, {
        fullName: fullName.trim(),
        admissionNumber: admissionNumber.trim(),
        mobileNumber: mobileNumber.trim(),
        academicYearId: yearId,
        classId,
        sectionId,
        dateOfBirth: dateOfBirth.trim() || undefined,
        gender: gender.trim() || undefined,
      });
      setCreated(res.student);
    } catch (e) {
      const message =
        e instanceof Error && /network/i.test(e.message)
          ? "Could not reach the school server. Check your connection."
          : e instanceof Error
            ? e.message
            : "Could not create the student.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    const enr = created.currentEnrollment;
    return (
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        <Text style={styles.successTitle}>Student created</Text>
        <View style={styles.card}>
          <Text style={styles.value}>{created.fullName}</Text>
          <Text style={styles.meta}>Admission {created.admissionNumber}</Text>
          <Text style={styles.meta}>{created.mobileNumber}</Text>
          <Text style={styles.meta}>
            {enr ? `${enr.className} · Section ${enr.sectionName}` : "Not enrolled"}
          </Text>
        </View>
        <Pressable
          style={styles.btn}
          onPress={() => navigation.replace("StudentDetails", { studentId: created.id })}
        >
          <Text style={styles.btnText}>View student</Text>
        </Pressable>
        <Pressable style={styles.btnSecondary} onPress={() => navigation.navigate("StudentList")}>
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
        {catalogError ? <Text style={styles.error}>{catalogError}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.label}>Full name</Text>
        <TextInput style={styles.input} value={fullName} onChangeText={setFullName} autoCapitalize="words" />

        <Text style={styles.label}>Admission number</Text>
        <TextInput
          style={styles.input}
          value={admissionNumber}
          onChangeText={setAdmissionNumber}
          autoCapitalize="characters"
        />

        <Text style={styles.label}>Mobile number</Text>
        <TextInput
          style={styles.input}
          value={mobileNumber}
          onChangeText={setMobileNumber}
          keyboardType="phone-pad"
          placeholder="10-digit number"
          placeholderTextColor="#94A3B8"
        />

        <Text style={styles.label}>Academic year</Text>
        <View style={styles.chips}>
          {years.map((y) => (
            <Chip key={y.id} label={y.name} selected={yearId === y.id} onPress={() => setYearId(y.id)} />
          ))}
        </View>

        <Text style={styles.label}>Class</Text>
        <View style={styles.chips}>
          {classes.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              selected={classId === c.id}
              onPress={() => {
                setClassId(c.id);
                setSectionId(null);
              }}
            />
          ))}
        </View>

        <Text style={styles.label}>Section</Text>
        <View style={styles.chips}>
          {classId && sections.length === 0 ? (
            <Text style={styles.meta}>No sections for this class.</Text>
          ) : null}
          {sections.map((s) => (
            <Chip key={s.id} label={s.name} selected={sectionId === s.id} onPress={() => setSectionId(s.id)} />
          ))}
        </View>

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
            <Chip key={g} label={g} selected={gender === g} onPress={() => setGender(g)} />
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
            <Text style={styles.btnText}>Create student</Text>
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
