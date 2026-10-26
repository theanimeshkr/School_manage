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
import {
  academicYearStatusLabel,
  formatAcademicDate,
  type AcademicYear,
  type AcademicYearStatus,
} from "../../types/academic";

type StatusFilter = "ALL" | AcademicYearStatus;

export function AcademicYearsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [status, setStatus] = useState<StatusFilter>("ALL");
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
      const res = await api.listAcademicYears(token, { status });
      setYears(res.academicYears);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load academic years.");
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
        <Pressable
          onPress={() => navigation.navigate("CreateAcademicYear")}
          accessibilityRole="button"
          accessibilityLabel="Add academic year"
        >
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

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        <Chip label="All" selected={status === "ALL"} onPress={() => setStatus("ALL")} />
        <Chip
          label="Upcoming"
          selected={status === "PLANNING"}
          onPress={() => setStatus("PLANNING")}
        />
        <Chip label="Active" selected={status === "ACTIVE"} onPress={() => setStatus("ACTIVE")} />
        <Chip label="Closed" selected={status === "CLOSED"} onPress={() => setStatus("CLOSED")} />
      </View>

      {loading && years.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>Loading academic years…</Text>
        </View>
      ) : error && years.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Couldn’t load academic years</Text>
          <Text style={styles.muted}>{error}</Text>
          <Pressable style={styles.btn} onPress={() => void load()}>
            <Text style={styles.btnText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={years}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
            />
          }
          contentContainerStyle={years.length === 0 ? styles.flexGrow : styles.content}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.errorTitle}>No academic years found</Text>
              <Text style={styles.muted}>Try a different filter or add a year.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              style={[styles.card, item.status === "ACTIVE" && styles.cardActive]}
              onPress={() => navigation.navigate("AcademicYearDetails", { academicYearId: item.id })}
              accessibilityRole="button"
            >
              <View style={styles.cardTop}>
                <Text style={styles.name}>{item.name}</Text>
                <Text
                  style={[
                    styles.badge,
                    item.status === "ACTIVE" && styles.badgeActive,
                    item.status === "CLOSED" && styles.badgeClosed,
                  ]}
                >
                  {academicYearStatusLabel(item.status)}
                </Text>
              </View>
              <Text style={styles.dates}>
                {formatAcademicDate(item.startDate)} → {formatAcademicDate(item.endDate)}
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
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingTop: 16, marginBottom: 8 },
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
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  flexGrow: { flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 12,
  },
  headerAction: { color: "#0F172A", fontWeight: "700", fontSize: 16 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, marginBottom: 10 },
  cardActive: { borderWidth: 2, borderColor: "#166534" },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontSize: 18, fontWeight: "700", color: "#0F172A", flex: 1, paddingRight: 8 },
  dates: { color: "#64748B", marginTop: 4, fontSize: 15 },
  badge: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
  },
  badgeActive: { color: "#166534", backgroundColor: "#DCFCE7" },
  badgeClosed: { color: "#9A3412", backgroundColor: "#FFEDD5" },
  muted: { color: "#64748B", textAlign: "center" },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  btn: {
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 160,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "600" },
});
