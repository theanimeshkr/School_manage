import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api, type SessionPayload } from "../api";

type Props = {
  onAuthenticated: (session: SessionPayload) => void;
};

export function LoginScreen({ onAuthenticated }: Props) {
  const [mobile, setMobile] = useState("9999999999");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"mobile" | "otp" | "pick">("mobile");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [pickToken, setPickToken] = useState<string | null>(null);
  const [memberships, setMemberships] = useState<SessionPayload["membership"][]>([]);

  async function requestOtp() {
    setBusy(true);
    try {
      const res = await api.requestOtp(mobile);
      setHint(res.devOtp ? `Dev OTP: ${res.devOtp}` : res.message);
      setStep("otp");
    } catch (e) {
      Alert.alert("Login", e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    try {
      const res = await api.verifyOtp(mobile, code);
      if (res.session) {
        onAuthenticated(res.session);
        return;
      }
      setMemberships(res.memberships);
      setPickToken(res.pickToken);
      setStep("pick");
    } catch (e) {
      Alert.alert("OTP", e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function pick(membershipId: string) {
    if (!pickToken) return;
    setBusy(true);
    try {
      const res = await api.selectMembership(pickToken, membershipId);
      onAuthenticated(res.session);
    } catch (e) {
      Alert.alert("Role", e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.wrap}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.brand}>SchoolOS</Text>
      <Text style={styles.sub}>Sign in with the mobile number assigned by your school.</Text>

      {step === "mobile" && (
        <>
          <TextInput
            style={styles.input}
            keyboardType="phone-pad"
            placeholder="Mobile number"
            placeholderTextColor="#64748B"
            value={mobile}
            onChangeText={setMobile}
          />
          <Pressable style={styles.btn} onPress={requestOtp} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Send OTP</Text>}
          </Pressable>
        </>
      )}

      {step === "otp" && (
        <>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            placeholder="6-digit OTP"
            placeholderTextColor="#64748B"
            value={code}
            onChangeText={setCode}
            maxLength={6}
          />
          <Pressable style={styles.btn} onPress={verify} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Verify</Text>}
          </Pressable>
          <Pressable onPress={() => setStep("mobile")}>
            <Text style={styles.link}>Change number</Text>
          </Pressable>
        </>
      )}

      {step === "pick" && (
        <View>
          <Text style={styles.sub}>Choose a role</Text>
          {memberships.map((m) => (
            <Pressable key={m.membershipId} style={styles.card} onPress={() => pick(m.membershipId)}>
              <Text style={styles.cardTitle}>{m.role}</Text>
              <Text style={styles.cardSub}>{m.schoolName}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0F172A", padding: 24, justifyContent: "center" },
  brand: { color: "#F8FAFC", fontSize: 32, fontWeight: "700", marginBottom: 8 },
  sub: { color: "#94A3B8", marginBottom: 24, fontSize: 16 },
  input: {
    backgroundColor: "#1E293B",
    color: "#F8FAFC",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    fontSize: 18,
  },
  btn: {
    backgroundColor: "#2563EB",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  hint: { color: "#86EFAC", marginBottom: 12 },
  link: { color: "#93C5FD", marginTop: 16, textAlign: "center" },
  card: {
    backgroundColor: "#1E293B",
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
  },
  cardTitle: { color: "#F8FAFC", fontWeight: "700" },
  cardSub: { color: "#94A3B8", marginTop: 4 },
});
