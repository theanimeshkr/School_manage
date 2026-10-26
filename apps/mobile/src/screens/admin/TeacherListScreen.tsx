import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../api";
import type { TeachersStackParamList } from "../../navigation/teachers";
import { getAccessToken } from "../../session";
import type { TeacherListItem } from "../../types/teacher";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

export function TeacherListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<TeachersStackParamList>>();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const loadPage = useCallback(
    async (mode: "replace" | "append") => {
      const token = await getAccessToken();
      if (!token) {
        setError("You are not signed in.");
        setLoading(false);
        return;
      }
      try {
        setError(null);
        const res = await api.listTeachers(token, {
          q: debounced || undefined,
          status: status === "ALL" ? undefined : status,
          cursor: mode === "append" ? cursor ?? undefined : undefined,
          take: 30,
        });
        setTeachers((prev) => (mode === "append" ? [...prev, ...res.teachers] : res.teachers));
        setCursor(res.nextCursor);
      } catch (e) {
        const message =
          e instanceof Error && /network/i.test(e.message)
            ? "Could not reach the school server. Check your connection."
            : e instanceof Error
              ? e.message
              : "Could not load teachers.";
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [cursor, debounced, status],
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadPage("replace");
    }, [debounced, status]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => navigation.navigate("CreateTeacher")}
          style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: "center" }}
          accessibilityRole="button"
          accessibilityLabel="Add teacher"
        >
          <Text style={{ color: "#2563EB", fontWeight: "700", fontSize: 16 }}>Add</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  function onRefresh() {
    setRefreshing(true);
    void loadPage("replace");
  }

  function onEndReached() {
    if (!cursor || loadingMore || loading) return;
    setLoadingMore(true);
    void loadPage("append");
  }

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
      <TextInput
        style={styles.search}
        placeholder="Search name, employee no., or mobile"
        placeholderTextColor="#94A3B8"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      <View style={styles.chips}>
        <Chip label="All" selected={status === "ALL"} onPress={() => setStatus("ALL")} />
        <Chip label="Active" selected={status === "ACTIVE"} onPress={() => setStatus("ACTIVE")} />
        <Chip
          label="Inactive"
          selected={status === "INACTIVE"}
          onPress={() => setStatus("INACTIVE")}
        />
      </View>

      {loading && teachers.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>Loading teachers…</Text>
        </View>
      ) : error && teachers.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Couldn’t load teachers</Text>
          <Text style={styles.muted}>{error}</Text>
          <Pressable style={styles.btn} onPress={() => void loadPage("replace")}>
            <Text style={styles.btnText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={teachers}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          contentContainerStyle={teachers.length === 0 ? styles.flexGrow : styles.list}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.errorTitle}>No teachers found</Text>
              <Text style={styles.muted}>Try a different search or filter.</Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => navigation.navigate("TeacherDetails", { teacherId: item.id })}
              accessibilityRole="button"
              accessibilityLabel={`${item.fullName}, ${item.mobileNumber}`}
            >
              <View style={styles.cardTop}>
                <Text style={styles.name}>{item.fullName}</Text>
                <Text style={[styles.badge, item.accountStatus !== "ACTIVE" && styles.badgeOff]}>
                  {item.accountStatus === "ACTIVE" ? "Active" : "Inactive"}
                </Text>
              </View>
              <Text style={styles.meta}>{item.mobileNumber}</Text>
              {item.employeeNumber ? (
                <Text style={styles.meta}>Employee {item.employeeNumber}</Text>
              ) : null}
              <Text style={styles.meta}>
                {item.assignmentCount} assignment{item.assignmentCount === 1 ? "" : "s"}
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
  search: {
    margin: 16,
    marginBottom: 8,
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
    fontSize: 16,
    color: "#0F172A",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, marginBottom: 8 },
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
  flexGrow: { flexGrow: 1 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
  },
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
  btn: {
    marginTop: 8,
    backgroundColor: "#0F172A",
    minHeight: 48,
    minWidth: 140,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  btnText: { color: "#fff", fontWeight: "600" },
});
