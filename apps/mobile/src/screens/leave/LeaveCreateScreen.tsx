import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../api";
import { getAccessToken } from "../../session";
import type { PersonalLeaveParamList } from "./MyLeaveListScreen";

export function LeaveCreateScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<PersonalLeaveParamList>>();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.createLeaveRequest(token, {
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        reason: reason.trim(),
      });
      navigation.replace("LeaveDetails", { leaveId: res.leave.id });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not submit leave request.";
      setError(message);
      Alert.alert("Leave request", message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.lead}>Dates use YYYY-MM-DD (school calendar days).</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.label}>Start date</Text>
      <TextInput
        style={styles.input}
        value={startDate}
        onChangeText={setStartDate}
        placeholder="2026-09-10"
        placeholderTextColor="#94A3B8"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Text style={styles.label}>End date</Text>
      <TextInput
        style={styles.input}
        value={endDate}
        onChangeText={setEndDate}
        placeholder="2026-09-12"
        placeholderTextColor="#94A3B8"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Text style={styles.label}>Reason</Text>
      <TextInput
        style={[styles.input, styles.area]}
        value={reason}
        onChangeText={setReason}
        placeholder="Why do you need leave?"
        placeholderTextColor="#94A3B8"
        multiline
      />
      <Pressable
        style={[styles.btn, saving && styles.btnDisabled]}
        disabled={saving}
        onPress={() => void submit()}
      >
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Submit request</Text>}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  lead: { color: "#64748B", marginBottom: 12, fontSize: 15 },
  error: { color: "#B91C1C", marginBottom: 8 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#0F172A",
  },
  area: { minHeight: 120, paddingTop: 12, textAlignVertical: "top" },
  btn: {
    marginTop: 20,
    backgroundColor: "#0F172A",
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontWeight: "700" },
});
