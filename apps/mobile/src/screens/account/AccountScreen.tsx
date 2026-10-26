import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { api } from "../../api";
import { useInstitutionBranding } from "../../components/InstitutionBackground";
import { confirmLogout } from "../../lib/logout";
import { getAccessToken, loadSession } from "../../session";
import { colors, radius, space } from "../../theme";

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Principal",
  TEACHER: "Teacher",
  STUDENT: "Student",
};

export function AccountScreen({ onLogout }: { onLogout: () => void | Promise<void> }) {
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [school, setSchool] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const branding = useInstitutionBranding();

  useEffect(() => {
    (async () => {
      const session = await loadSession();
      setRole(session?.membership.role ?? null);
      setSchool(session?.membership.schoolName ?? null);
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        const me = (await api.me(token)) as {
          role?: string;
          school?: { name?: string };
          student?: { fullName?: string } | null;
          teacher?: { fullName?: string } | null;
        };
        setName(me.student?.fullName || me.teacher?.fullName || null);
        if (me.school?.name) setSchool(me.school.name);
        if (me.role) setRole(me.role);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load your account.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function pickBackground() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Photos", "Allow photo access to choose a school background.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.6,
      allowsEditing: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    if (!asset.base64) {
      Alert.alert("Background", "Could not read that image. Try another one.");
      return;
    }
    const mime = asset.mimeType ?? "image/jpeg";
    if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
      Alert.alert("Background", "Use a JPEG, PNG, or WebP image.");
      return;
    }
    setPreviewUri(asset.uri);
    setUploading(true);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("You are not signed in.");
      await api.put(
        "/api/v1/schools/current/branding",
        { mime, dataBase64: asset.base64 },
        token,
      );
      await branding.reload();
      setPreviewUri(null);
    } catch (e) {
      setPreviewUri(null);
      Alert.alert("Background", e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function removeBackground() {
    setUploading(true);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("You are not signed in.");
      await api.delete("/api/v1/schools/current/branding", token);
      setPreviewUri(null);
      await branding.reload();
    } catch (e) {
      Alert.alert("Background", e instanceof Error ? e.message : "Could not remove the image.");
    } finally {
      setUploading(false);
    }
  }

  function onPressLogout() {
    if (signingOut) return;
    confirmLogout(async () => {
      setSigningOut(true);
      try {
        await onLogout();
      } finally {
        setSigningOut(false);
      }
    });
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <View style={styles.wrap}>
        <Text style={styles.kicker}>Account</Text>
        {loading ? (
          <ActivityIndicator />
        ) : (
          <View style={styles.card}>
            <Text style={styles.name}>{name || "Signed in"}</Text>
            <Text style={styles.role}>{ROLE_LABEL[role ?? ""] ?? role ?? "Member"}</Text>
            {school ? <Text style={styles.school}>{school}</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        )}
        {role === "ADMIN" ? (
          <View style={styles.card}>
            <Text style={styles.section}>School background</Text>
            <Text style={styles.help}>
              Shown behind the app for everyone at this school. JPEG, PNG, or WebP, up to 1.5 MB.
            </Text>
            {previewUri || branding.imageUri ? (
              <Image
                source={
                  previewUri
                    ? { uri: previewUri }
                    : { uri: branding.imageUri!, headers: branding.headers ?? undefined }
                }
                style={styles.preview}
                accessibilityLabel="School background preview"
              />
            ) : (
              <View style={styles.previewEmpty}>
                <Text style={styles.help}>No custom background</Text>
              </View>
            )}
            <Pressable
              style={styles.secondary}
              onPress={() => void pickBackground()}
              disabled={uploading}
              accessibilityRole="button"
              accessibilityLabel="Choose school background"
            >
              {uploading ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <Text style={styles.secondaryText}>
                  {branding.imageUri ? "Replace image" : "Choose image"}
                </Text>
              )}
            </Pressable>
            {branding.imageUri ? (
              <Pressable
                style={styles.remove}
                onPress={() => void removeBackground()}
                disabled={uploading}
                accessibilityRole="button"
                accessibilityLabel="Remove school background"
              >
                <Text style={styles.logoutText}>Remove image</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <Pressable
          style={styles.logout}
          onPress={onPressLogout}
          disabled={signingOut}
          accessibilityRole="button"
          accessibilityLabel="Log out"
        >
          {signingOut ? (
            <ActivityIndicator color={colors.danger} />
          ) : (
            <Text style={styles.logoutText}>Log out</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "transparent" },
  wrap: { flex: 1, padding: space.lg },
  kicker: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: space.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    marginBottom: space.lg,
  },
  name: { fontSize: 22, fontWeight: "700", color: colors.ink },
  role: { marginTop: 4, fontSize: 15, fontWeight: "700", color: colors.muted },
  school: { marginTop: 6, fontSize: 16, color: colors.ink },
  error: { marginTop: space.sm, color: colors.danger, fontSize: 14 },
  section: { fontSize: 17, fontWeight: "700", color: colors.ink },
  help: { marginTop: 6, color: colors.muted, fontSize: 14, lineHeight: 20 },
  preview: { marginTop: 12, height: 140, borderRadius: radius.sm, backgroundColor: "#E2E8F0" },
  previewEmpty: {
    marginTop: 12,
    height: 72,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  secondary: {
    marginTop: 12,
    minHeight: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  remove: { marginTop: 8, minHeight: 44, alignItems: "center", justifyContent: "center" },
  logout: {
    minHeight: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerBg,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutText: { color: colors.danger, fontWeight: "700", fontSize: 16 },
});
