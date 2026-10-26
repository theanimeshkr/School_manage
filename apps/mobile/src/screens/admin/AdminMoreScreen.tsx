import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { MoreStackParamList } from "../../navigation/more";

type MoreMenuKey = Exclude<
  keyof MoreStackParamList,
  | "MoreHome"
  | "CreateAcademicYear"
  | "AcademicYearDetails"
  | "EditAcademicYear"
  | "CreateClass"
  | "ClassDetails"
  | "EditClass"
  | "CreateSection"
  | "SectionDetails"
  | "EditSection"
  | "CreateSubject"
  | "SubjectDetails"
  | "EditSubject"
  | "CreatePeriod"
  | "PeriodDetails"
  | "EditPeriod"
  | "CreateTimetableEntry"
  | "LeaveDetails"
  | "NoticeCreate"
  | "NoticeDetails"
  | "NotificationDetails"
>;

const ITEMS: Array<{
  key: MoreMenuKey;
  label: string;
  hint: string;
}> = [
  { key: "AcademicYears", label: "Academic years", hint: "Calendar and year status" },
  { key: "Classes", label: "Classes & Sections", hint: "Classes and sections" },
  { key: "Subjects", label: "Subjects", hint: "School subject catalog" },
  { key: "Periods", label: "Periods", hint: "School day time slots" },
  { key: "Timetable", label: "Timetable", hint: "Weekly class schedule" },
  { key: "Attendance", label: "Attendance", hint: "Registers and corrections" },
  {
    key: "AttendanceRevisionHistory",
    label: "Attendance revisions",
    hint: "Who changed what, and when",
  },
  { key: "Exams", label: "Exams", hint: "Papers, marks, results" },
  { key: "Leave", label: "Leave", hint: "Approve or reject requests" },
  { key: "Notices", label: "Notices", hint: "School announcements" },
  { key: "Notifications", label: "Notifications", hint: "Your inbox" },
  { key: "Settings", label: "Settings", hint: "School and sign out" },
];

export function AdminMoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>School administration</Text>
      {ITEMS.map((item) => (
        <Pressable
          key={item.key}
          style={styles.row}
          onPress={() => navigation.navigate(item.key)}
          accessibilityRole="button"
          accessibilityLabel={item.label}
        >
          <View>
            <Text style={styles.label}>{item.label}</Text>
            <Text style={styles.hint}>{item.hint}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 32 },
  lead: { fontSize: 16, color: "#64748B", marginBottom: 12 },
  row: {
    backgroundColor: "#fff",
    minHeight: 64,
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: { fontSize: 17, fontWeight: "600", color: "#0F172A" },
  hint: { fontSize: 14, color: "#64748B", marginTop: 2 },
  chevron: { fontSize: 28, color: "#94A3B8" },
});
