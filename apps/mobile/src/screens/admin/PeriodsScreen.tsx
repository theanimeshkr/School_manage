import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useLayoutEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../api";
import type { MoreStackParamList } from "../../navigation/more";
import { getAccessToken } from "../../session";
import type { PeriodDefinition } from "../../types/timetable";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

export function PeriodsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [periods, setPeriods] = useState<PeriodDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setError("You are not signed in.");
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const res = await api.listPeriods(token, { status });
      setPeriods(res.periods);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load periods.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => navigation.navigate("CreatePeriod")} accessibilityRole="button">
          <Text style={styles.headerAction}>+ Add</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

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

  if (loading && periods.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading periods…</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        <Chip label="All" selected={status === "ALL"} onPress={() => setStatus("ALL")} />
        <Chip label="Active" selected={status === "ACTIVE"} onPress={() => setStatus("ACTIVE")} />
        <Chip label="Inactive" selected={status === "INACTIVE"} onPress={() => setStatus("INACTIVE")} />
      </View>
      {error && periods.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Couldn’t load periods</Text>
          <Text style={styles.muted}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={periods}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
            />
          }
          ListEmptyComponent={<Text style={styles.muted}>No periods yet.</Text>}
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => navigation.navigate("PeriodDetails", { periodId: item.id })}
            >
              <View style={styles.cardTop}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={[styles.badge, item.status !== "ACTIVE" && styles.badgeOff]}>
                  {item.status}
                </Text>
              </View>
              <Text style={styles.meta}>
                {item.startTime} – {item.endTime}
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  headerAction: { color: "#0F172A", fontWeight: "700", fontSize: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 16, paddingBottom: 8 },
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
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginBottom: 10 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontSize: 17, fontWeight: "700", color: "#0F172A", flex: 1, paddingRight: 8 },
  badge: {
    fontSize: 12,
    fontWeight: "700",
    color: "#166534",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
  },
  badgeOff: { color: "#9A3412", backgroundColor: "#FFEDD5" },
  meta: { color: "#64748B", marginTop: 4, fontSize: 15 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  muted: { color: "#64748B", textAlign: "center" },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
});
