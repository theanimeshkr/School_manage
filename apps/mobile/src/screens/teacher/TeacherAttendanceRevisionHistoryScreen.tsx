import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Text, View, StyleSheet } from "react-native";
import { api } from "../../api";
import {
  AttendanceRevisionHistoryView,
  type RevisionSectionOption,
} from "../../components/AttendanceRevisionHistoryView";
import { getAccessToken } from "../../session";

export function TeacherAttendanceRevisionHistoryScreen() {
  const [sectionOptions, setSectionOptions] = useState<RevisionSectionOption[]>([]);
  const [loadingSections, setLoadingSections] = useState(true);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const loadSections = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setSectionError("You are not signed in.");
      setLoadingSections(false);
      return;
    }
    try {
      setSectionError(null);
      const res = await api.listAttendanceClasses(token);
      const seen = new Set<string>();
      const options: RevisionSectionOption[] = [];
      for (const row of res.classes) {
        if (seen.has(row.sectionId)) continue;
        seen.add(row.sectionId);
        options.push({
          sectionId: row.sectionId,
          label: `Class ${row.className} — ${row.sectionName}`,
        });
      }
      options.sort((a, b) => a.label.localeCompare(b.label));
      setSectionOptions(options);
    } catch (e) {
      setSectionError(e instanceof Error ? e.message : "Could not load your classes.");
    } finally {
      setLoadingSections(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoadingSections(true);
      void loadSections();
    }, [loadSections]),
  );

  const lead = useMemo(
    () =>
      "Read-only log of attendance changes for classes you are authorized to mark. The school server decides which records you can see.",
    [],
  );

  if (loadingSections && sectionOptions.length === 0 && !sectionError) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading…</Text>
      </View>
    );
  }

  return (
    <AttendanceRevisionHistoryView
      lead={sectionError ? `${lead}\n\n(${sectionError})` : lead}
      sectionOptions={sectionOptions}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "transparent",
    gap: 8,
  },
  muted: { color: "#64748B", textAlign: "center" },
});
