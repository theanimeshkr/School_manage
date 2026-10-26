import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { LeaveCreateScreen } from "../screens/leave/LeaveCreateScreen";
import { LeaveDetailsScreen } from "../screens/leave/LeaveDetailsScreen";
import {
  MyLeaveListScreen,
  type PersonalLeaveParamList,
} from "../screens/leave/MyLeaveListScreen";

const Stack = createNativeStackNavigator<PersonalLeaveParamList>();

export function PersonalLeaveStack() {
  return (
    <Stack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <Stack.Screen name="LeaveList" options={{ title: "My leave" }}>
        {() => <MyLeaveListScreen />}
      </Stack.Screen>
      <Stack.Screen name="LeaveCreate" options={{ title: "Request leave" }}>
        {() => <LeaveCreateScreen />}
      </Stack.Screen>
      <Stack.Screen name="LeaveDetails" options={{ title: "Leave request" }}>
        {() => <LeaveDetailsScreen />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
