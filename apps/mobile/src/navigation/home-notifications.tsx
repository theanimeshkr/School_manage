import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../api";
import { StudentHomeScreen } from "../screens/student/StudentHomeScreen";
import { AccountScreen } from "../screens/account/AccountScreen";
import { NotificationDetailsScreen } from "../screens/notifications/NotificationDetailsScreen";
import {
  NotificationListScreen,
  type NotificationsParamList,
} from "../screens/notifications/NotificationListScreen";
import { TeacherDashboardScreen } from "../screens/teacher/TeacherDashboardScreen";
import { getAccessToken } from "../session";

type StudentHomeParamList = {
  HomeMain: undefined;
  Account: undefined;
} & NotificationsParamList;

type TeacherHomeParamList = {
  HomeMain: undefined;
  Account: undefined;
} & NotificationsParamList;

const StudentStack = createNativeStackNavigator<StudentHomeParamList>();
const TeacherStack = createNativeStackNavigator<TeacherHomeParamList>();

async function fetchUnreadCount(): Promise<number> {
  const token = await getAccessToken();
  if (!token) return 0;
  try {
    const res = await api.getNotificationUnreadCount(token);
    return res.count;
  } catch {
    return 0;
  }
}

export function StudentHomeStack({
  onLogout,
  onUnreadChange,
}: {
  onLogout: () => void;
  onUnreadChange?: (count: number) => void;
}) {
  const refreshBadge = useCallback(async () => {
    const count = await fetchUnreadCount();
    onUnreadChange?.(count);
  }, [onUnreadChange]);

  useFocusEffect(
    useCallback(() => {
      void refreshBadge();
    }, [refreshBadge]),
  );

  return (
    <StudentStack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <StudentStack.Screen
        name="HomeMain"
        options={({ navigation }) => ({
          title: "Home",
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable
                onPress={() => navigation.navigate("NotificationList")}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Notifications"
              >
                <Text style={{ color: "#1D4ED8", fontWeight: "700", paddingHorizontal: 8 }}>
                  Inbox
                </Text>
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate("Account")}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Account"
              >
                <Text style={{ color: "#0F172A", fontWeight: "700", paddingHorizontal: 8 }}>
                  Account
                </Text>
              </Pressable>
            </View>
          ),
        })}
      >
        {() => <StudentHomeScreen />}
      </StudentStack.Screen>
      <StudentStack.Screen name="Account" options={{ title: "Account" }}>
        {() => <AccountScreen onLogout={onLogout} />}
      </StudentStack.Screen>
      <StudentStack.Screen
        name="NotificationList"
        options={{ title: "Notifications" }}
        listeners={{ focus: () => void refreshBadge() }}
      >
        {() => <NotificationListScreen />}
      </StudentStack.Screen>
      <StudentStack.Screen
        name="NotificationDetails"
        options={{ title: "Notification" }}
        listeners={{ blur: () => void refreshBadge() }}
      >
        {() => <NotificationDetailsScreen />}
      </StudentStack.Screen>
    </StudentStack.Navigator>
  );
}

export function TeacherHomeStack({
  onLogout,
  onUnreadChange,
}: {
  onLogout: () => void;
  onUnreadChange?: (count: number) => void;
}) {
  const refreshBadge = useCallback(async () => {
    const count = await fetchUnreadCount();
    onUnreadChange?.(count);
  }, [onUnreadChange]);

  useFocusEffect(
    useCallback(() => {
      void refreshBadge();
    }, [refreshBadge]),
  );

  return (
    <TeacherStack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <TeacherStack.Screen
        name="HomeMain"
        options={({ navigation }) => ({
          title: "Dashboard",
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable
                onPress={() => navigation.navigate("NotificationList")}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Notifications"
              >
                <Text style={{ color: "#1D4ED8", fontWeight: "700", paddingHorizontal: 8 }}>
                  Inbox
                </Text>
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate("Account")}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Account"
              >
                <Text style={{ color: "#0F172A", fontWeight: "700", paddingHorizontal: 8 }}>
                  Account
                </Text>
              </Pressable>
            </View>
          ),
        })}
      >
        {() => <TeacherDashboardScreen />}
      </TeacherStack.Screen>
      <TeacherStack.Screen name="Account" options={{ title: "Account" }}>
        {() => <AccountScreen onLogout={onLogout} />}
      </TeacherStack.Screen>
      <TeacherStack.Screen
        name="NotificationList"
        options={{ title: "Notifications" }}
        listeners={{ focus: () => void refreshBadge() }}
      >
        {() => <NotificationListScreen />}
      </TeacherStack.Screen>
      <TeacherStack.Screen
        name="NotificationDetails"
        options={{ title: "Notification" }}
        listeners={{ blur: () => void refreshBadge() }}
      >
        {() => <NotificationDetailsScreen />}
      </TeacherStack.Screen>
    </TeacherStack.Navigator>
  );
}
