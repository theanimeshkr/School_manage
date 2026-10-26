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
import type { AcademicYear } from "../../types/academic";

export function CreateAcademicYearScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<AcademicYear | null>(null);

  const dirty = !created && Boolean(name || startDate || endDate);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty) return;
      e.preventDefault();
      Alert.alert("Discard academic year?", "The information you entered will be lost.", [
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
    if (submitting) return;
    if (name.trim().length < 2) {
      setError("Enter an academic year name, such as 2027–28.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim()) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate.trim())) {
      setError("Enter start and end dates as YYYY-MM-DD.");
      return;
    }
    Alert.alert("Create academic year?", `${name.trim()} will start as upcoming.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Create",
        onPress: () => {
          void doCreate();
        },
      },
    ]);
  }

  async function doCreate() {
    const token = await getAccessToken();
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createAcademicYear(token, {
        name: name.trim(),
        startDate: startDate.trim(),
        endDate: endDate.trim(),
      });
      setCreated(res.academicYear);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the academic year.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
        {created ? (
          <View style={styles.card}>
            <Text style={styles.success}>Academic year created</Text>
            <Text style={styles.value}>{created.name}</Text>
            <Text style={styles.muted}>It starts as upcoming. You can activate it from the year details.</Text>
            <Pressable
              style={styles.btn}
              onPress={() => navigation.navigate("AcademicYearDetails", { academicYearId: created.id })}
            >
              <Text style={styles.btnText}>Open details</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Text style={styles.label}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="2027–28"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
            />
            <Text style={styles.label}>Start date</Text>
            <TextInput
              style={styles.input}
              value={startDate}
              onChangeText={setStartDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
            />
            <Text style={styles.label}>End date</Text>
            <TextInput
              style={styles.input}
              value={endDate}
              onChangeText={setEndDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
            />
            <Text style={styles.hint}>Status is set to upcoming automatically.</Text>
            <Pressable style={[styles.btn, submitting && styles.btnDisabled]} onPress={submit} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Create academic year</Text>}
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
  hint: { color: "#64748B", marginTop: 12, fontSize: 14 },
  error: { color: "#B91C1C", fontSize: 15 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16 },
  success: { color: "#166534", fontWeight: "700", marginBottom: 8 },
  value: { fontSize: 20, fontWeight: "700", color: "#0F172A" },
  muted: { color: "#64748B", marginTop: 8, marginBottom: 16 },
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
