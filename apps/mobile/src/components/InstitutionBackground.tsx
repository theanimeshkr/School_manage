import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ImageBackground, StyleSheet, View } from "react-native";
import { api } from "../api";
import { getAccessToken } from "../session";
import { colors } from "../theme";

type BrandingContextValue = {
  imageUri: string | null;
  headers: Record<string, string> | null;
  reload: () => Promise<void>;
};

const BrandingContext = createContext<BrandingContextValue>({
  imageUri: null,
  headers: null,
  reload: async () => undefined,
});

export function useInstitutionBranding() {
  return useContext(BrandingContext);
}

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://127.0.0.1:4000";

export function InstitutionBrandingProvider({
  schoolKey,
  children,
}: {
  schoolKey: string;
  children: ReactNode;
}) {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setImageUri(null);
      setHeaders(null);
      return;
    }
    try {
      const res = (await api.get("/api/v1/schools/current/branding", token)) as {
        branding?: { configured?: boolean; updatedAt?: string };
      };
      if (!res.branding?.configured) {
        setImageUri(null);
        setHeaders(null);
        setFailed(false);
        return;
      }
      const version = encodeURIComponent(res.branding.updatedAt ?? "");
      setHeaders({ Authorization: `Bearer ${token}` });
      setImageUri(`${API_URL}/api/v1/schools/current/branding/image?v=${version}`);
      setFailed(false);
    } catch {
      setImageUri(null);
      setHeaders(null);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, schoolKey]);

  const value = useMemo(() => ({ imageUri, headers, reload }), [imageUri, headers, reload]);
  const showImage = Boolean(imageUri && headers && !failed);

  return (
    <BrandingContext.Provider value={value}>
      <ImageBackground
        source={showImage ? { uri: imageUri!, headers: headers! } : undefined}
        style={styles.fill}
        resizeMode="cover"
        onError={() => setFailed(true)}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        <View style={[styles.fill, showImage ? styles.overlay : styles.fallback]}>{children}</View>
      </ImageBackground>
    </BrandingContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { backgroundColor: "rgba(244,246,248,0.86)" },
  fallback: { backgroundColor: colors.bg },
});
