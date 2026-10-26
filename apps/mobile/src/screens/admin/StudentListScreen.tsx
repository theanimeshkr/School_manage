import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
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
import { getAccessToken } from "../../session";
import type { StudentsStackParamList } from "../../navigation/students";
import type { ClassOption, StudentListItem } from "../../types/student";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

export function StudentListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StudentsStackParamList>>();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [classId, setClassId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const sections = useMemo(
    () => classes.find((c) => c.id === classId)?.sections ?? [],
    [classes, classId],
  );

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
        const res = await api.listStudents(token, {
          q: debounced || undefined,
          classId: classId ?? undefined,
          sectionId: sectionId ?? undefined,
          status: status === "ALL" ? undefined : status,
          cursor: mode === "append" ? cursor ?? undefined : undefined,
          take: 30,
        });
        setStudents((prev) => (mode === "append" ? [...prev, ...res.students] : res.students));
        setCursor(res.nextCursor);
      } catch (e) {
        const message =
          e instanceof Error && /network/i.test(e.message)
            ? "Could not reach the school server. Check your connection."
            : e instanceof Error
              ? e.message
              : "Could not load students.";
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [classId, cursor, debounced, sectionId, status],
  );

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const res = await api.listClasses(token);
        setClasses(res.classes);
      } catch {
        /* filters stay empty */
      }
    })();
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => navigation.navigate("CreateStudent")}
          style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: "center" }}
          accessibilityRole="button"
          accessibilityLabel="Add student"
        >
          <Text style={{ color: "#2563EB", fontWeight: "700", fontSize: 16 }}>Add</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadPage("replace");
    }, [debounced, status, classId, sectionId]),
  );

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
        placeholder="Search name, admission no., or mobile"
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

      <View style={styles.chips}>
        <Chip
          label="All classes"
          selected={!classId}
          onPress={() => {
            setClassId(null);
            setSectionId(null);
          }}
        />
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

      {classId && sections.length > 0 ? (
        <View style={styles.chips}>
          <Chip label="All sections" selected={!sectionId} onPress={() => setSectionId(null)} />
          {sections.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              selected={sectionId === s.id}
              onPress={() => setSectionId(s.id)}
            />
          ))}
        </View>
      ) : null}

      {loading && students.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>Loading students…</Text>
        </View>
      ) : error && students.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Couldn’t load students</Text>
          <Text style={styles.muted}>{error}</Text>
          <Pressable style={styles.btn} onPress={() => void loadPage("replace")}>
            <Text style={styles.btnText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={students}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          contentContainerStyle={students.length === 0 ? styles.flexGrow : styles.list}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.errorTitle}>No students found</Text>
              <Text style={styles.muted}>Try a different search or filter.</Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => navigation.navigate("StudentDetails", { studentId: item.id })}
              accessibilityRole="button"
              accessibilityLabel={`${item.fullName}, admission ${item.admissionNumber}`}
            >
              <View style={styles.cardTop}>
                <Text style={styles.name}>{item.fullName}</Text>
                <Text style={[styles.badge, item.accountStatus !== "ACTIVE" && styles.badgeOff]}>
                  {item.accountStatus === "ACTIVE" ? "Active" : "Inactive"}
                </Text>
              </View>
              <Text style={styles.meta}>Admission {item.admissionNumber}</Text>
              <Text style={styles.meta}>{item.mobileNumber}</Text>
              <Text style={styles.meta}>
                {item.className && item.sectionName
                  ? `${item.className} · Section ${item.sectionName}`
                  : "Not enrolled"}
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
