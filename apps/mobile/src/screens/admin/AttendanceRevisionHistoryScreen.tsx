import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AttendanceRevisionHistoryView } from "../../components/AttendanceRevisionHistoryView";
import type { MoreStackParamList } from "../../navigation/more";

export function AttendanceRevisionHistoryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MoreStackParamList>>();

  return (
    <AttendanceRevisionHistoryView
      lead="Read-only log of attendance changes in your school."
      headerAction={{
        label: "Open attendance register",
        onPress: () => navigation.navigate("Attendance"),
      }}
    />
  );
}
