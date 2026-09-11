import { Ionicons } from "@expo/vector-icons";

type IconMap = Record<string, { focused: keyof typeof Ionicons.glyphMap; idle: keyof typeof Ionicons.glyphMap }>;

export function tabBarIconFor(
  routeName: string,
  icons: IconMap,
  color: string,
  size: number | undefined,
  focused: boolean,
) {
  const entry = icons[routeName];
  const name = entry ? (focused ? entry.focused : entry.idle) : "ellipse-outline";
  return (
    <Ionicons
      name={name}
      size={size ?? 22}
      color={color}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

export const STUDENT_TAB_ICONS: IconMap = {
  Home: { focused: "home", idle: "home-outline" },
  Timetable: { focused: "calendar", idle: "calendar-outline" },
  Attendance: { focused: "checkbox", idle: "checkbox-outline" },
  Leave: { focused: "document-text", idle: "document-text-outline" },
  Notices: { focused: "megaphone", idle: "megaphone-outline" },
};

export const TEACHER_TAB_ICONS: IconMap = {
  Home: { focused: "home", idle: "home-outline" },
  Classes: { focused: "calendar", idle: "calendar-outline" },
  Attendance: { focused: "checkbox", idle: "checkbox-outline" },
  Leave: { focused: "document-text", idle: "document-text-outline" },
  Notices: { focused: "megaphone", idle: "megaphone-outline" },
};

export const ADMIN_TAB_ICONS: IconMap = {
  Dashboard: { focused: "home", idle: "home-outline" },
  Students: { focused: "people", idle: "people-outline" },
  Teachers: { focused: "school", idle: "school-outline" },
  More: { focused: "menu", idle: "menu-outline" },
};
