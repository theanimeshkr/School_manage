import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../../api";
import { DayChips, DayEntries } from "../../components/DayTimetable";
import { getAccessToken } from "../../session";
import type { TimetableView, Weekday } from "../../types/timetable";

export function MyTimetableScreen({ variant }: { variant: "teacher" | "student" }) {
  const [view, setView] = useState<TimetableView | null>(null);
  const [day, setDay] = useState<Exclude<Weekday, "SUN">>("MON");
  const [loading, setLoading] = useState(true);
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
      const res = await api.getMyTimetable(token);
      setView(res.timetable);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load timetable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading && !view) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading timetable…</Text>
      </View>
    );
  }

  if (error && !view) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Couldn’t load timetable</Text>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const heading =
    variant === "student" && view?.section
      ? `Class ${view.section.class.name} — ${view.section.name}`
      : "My timetable";

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{heading}</Text>
      {view?.academicYear ? (
        <Text style={styles.meta}>{view.academicYear.name}</Text>
      ) : (
        <Text style={styles.meta}>No timetable available.</Text>
      )}
      <DayChips selected={day} onSelect={setDay} />
      {view ? <DayEntries view={view} weekday={day} variant={variant} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 40 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 8,
  },
  title: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 4, marginBottom: 16, fontSize: 15 },
  muted: { color: "#64748B", textAlign: "center" },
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
