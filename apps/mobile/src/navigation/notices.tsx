import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { NoticeDetailsScreen } from "../screens/notices/NoticeDetailsScreen";
import {
  NoticeListScreen,
  type ConsumerNoticesParamList,
} from "../screens/notices/NoticeListScreen";

const Stack = createNativeStackNavigator<ConsumerNoticesParamList>();

export function ConsumerNoticesStack() {
  return (
    <Stack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <Stack.Screen name="NoticeList" options={{ title: "Notices" }}>
        {() => <NoticeListScreen />}
      </Stack.Screen>
      <Stack.Screen name="NoticeDetails" options={{ title: "Notice" }}>
        {() => <NoticeDetailsScreen />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
