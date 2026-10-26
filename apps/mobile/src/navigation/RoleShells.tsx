import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StudentAttendanceScreen } from "../screens/student/StudentAttendanceScreen";
import { TeacherAttendanceClassesScreen } from "../screens/teacher/TeacherAttendanceClassesScreen";
import { TeacherAttendanceRevisionHistoryScreen } from "../screens/teacher/TeacherAttendanceRevisionHistoryScreen";
import { TeacherAttendanceSheetScreen } from "../screens/teacher/TeacherAttendanceSheetScreen";
import type { TeacherAttendanceParamList } from "./teacher-attendance";
import {
  ADMIN_TAB_ICONS,
  STUDENT_TAB_ICONS,
  TEACHER_TAB_ICONS,
  tabBarIconFor,
} from "./tabIcons";
import { AcademicYearDetailsScreen } from "../screens/admin/AcademicYearDetailsScreen";
import { AcademicYearsScreen } from "../screens/admin/AcademicYearsScreen";
import { AdminDashboardScreen } from "../screens/admin/AdminDashboardScreen";
import { AdminExamsScreen } from "../screens/admin/AdminExamsScreen";
import { AdminMoreScreen } from "../screens/admin/AdminMoreScreen";
import { AdminSettingsScreen } from "../screens/admin/AdminSettingsScreen";
import { ChangeStudentMobileScreen } from "../screens/admin/ChangeStudentMobileScreen";
import { AdminAttendanceScreen } from "../screens/admin/AdminAttendanceScreen";
import { AttendanceRevisionHistoryScreen } from "../screens/admin/AttendanceRevisionHistoryScreen";
import { AdminTimetableScreen } from "../screens/admin/AdminTimetableScreen";
import { ClassDetailsScreen } from "../screens/admin/ClassDetailsScreen";
import { ClassesScreen } from "../screens/admin/ClassesScreen";
import { CreateClassScreen } from "../screens/admin/CreateClassScreen";
import { CreateSectionScreen } from "../screens/admin/CreateSectionScreen";
import { EditClassScreen } from "../screens/admin/EditClassScreen";
import { EditSectionScreen } from "../screens/admin/EditSectionScreen";
import { CreateSubjectScreen } from "../screens/admin/CreateSubjectScreen";
import { EditSubjectScreen } from "../screens/admin/EditSubjectScreen";
import { SectionDetailsScreen } from "../screens/admin/SectionDetailsScreen";
import { SubjectDetailsScreen } from "../screens/admin/SubjectDetailsScreen";
import { SubjectsScreen } from "../screens/admin/SubjectsScreen";
import { CreatePeriodScreen } from "../screens/admin/CreatePeriodScreen";
import { CreateTimetableEntryScreen } from "../screens/admin/CreateTimetableEntryScreen";
import { EditPeriodScreen } from "../screens/admin/EditPeriodScreen";
import { PeriodDetailsScreen } from "../screens/admin/PeriodDetailsScreen";
import { PeriodsScreen } from "../screens/admin/PeriodsScreen";
import { MyTimetableScreen } from "../screens/timetable/MyTimetableScreen";
import { CreateAcademicYearScreen } from "../screens/admin/CreateAcademicYearScreen";
import { CreateStudentScreen } from "../screens/admin/CreateStudentScreen";
import { EditAcademicYearScreen } from "../screens/admin/EditAcademicYearScreen";
import { EditStudentScreen } from "../screens/admin/EditStudentScreen";
import { EnrollmentHistoryScreen } from "../screens/admin/EnrollmentHistoryScreen";
import { StudentDetailsScreen } from "../screens/admin/StudentDetailsScreen";
import { StudentListScreen } from "../screens/admin/StudentListScreen";
import { ChangeTeacherMobileScreen } from "../screens/admin/ChangeTeacherMobileScreen";
import { CreateTeacherAssignmentScreen } from "../screens/admin/CreateTeacherAssignmentScreen";
import { CreateTeacherScreen } from "../screens/admin/CreateTeacherScreen";
import { EditTeacherAssignmentsScreen } from "../screens/admin/EditTeacherAssignmentsScreen";
import { EditTeacherScreen } from "../screens/admin/EditTeacherScreen";
import { TeacherAccountAccessScreen } from "../screens/admin/TeacherAccountAccessScreen";
import { TeacherDetailsScreen } from "../screens/admin/TeacherDetailsScreen";
import { TeacherListScreen } from "../screens/admin/TeacherListScreen";
import { TransferStudentScreen } from "../screens/admin/TransferStudentScreen";
import { AdminLeaveDetailsScreen } from "../screens/leave/AdminLeaveDetailsScreen";
import { AdminLeaveListScreen } from "../screens/leave/AdminLeaveListScreen";
import { AdminNoticeCreateScreen } from "../screens/notices/AdminNoticeCreateScreen";
import { AdminNoticeDetailsScreen } from "../screens/notices/AdminNoticeDetailsScreen";
import { AdminNoticeListScreen } from "../screens/notices/AdminNoticeListScreen";
import { NotificationDetailsScreen } from "../screens/notifications/NotificationDetailsScreen";
import { NotificationListScreen } from "../screens/notifications/NotificationListScreen";
import { PersonalLeaveStack } from "./leave";
import { StudentHomeStack, TeacherHomeStack } from "./home-notifications";
import { ConsumerNoticesStack } from "./notices";
import type { MoreStackParamList } from "./more";
import type { StudentsStackParamList } from "./students";
import type { TeachersStackParamList } from "./teachers";
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../api";
import { getAccessToken } from "../session";

const Tab = createBottomTabNavigator();
const TeacherAttendanceStack = createNativeStackNavigator<TeacherAttendanceParamList>();
const MoreStack = createNativeStackNavigator<MoreStackParamList>();
const StudentsStack = createNativeStackNavigator<StudentsStackParamList>();
const TeachersStack = createNativeStackNavigator<TeachersStackParamList>();

function StudentDetailsRoute({
  route,
  navigation,
}: NativeStackScreenProps<StudentsStackParamList, "StudentDetails">) {
  return (
    <StudentDetailsScreen
      studentId={route.params.studentId}
      onViewHistory={() =>
        navigation.navigate("EnrollmentHistory", { studentId: route.params.studentId })
      }
      onEdit={() => navigation.navigate("EditStudent", { studentId: route.params.studentId })}
      onChangeMobile={() =>
        navigation.navigate("ChangeStudentMobile", { studentId: route.params.studentId })
      }
      onTransfer={() => navigation.navigate("TransferStudent", { studentId: route.params.studentId })}
    />
  );
}

function AdminStudentsStack() {
  return (
    <StudentsStack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <StudentsStack.Screen name="StudentList" options={{ title: "Students" }}>
        {() => <StudentListScreen />}
      </StudentsStack.Screen>
      <StudentsStack.Screen name="CreateStudent" options={{ title: "Add student" }}>
        {() => <CreateStudentScreen />}
      </StudentsStack.Screen>
      <StudentsStack.Screen
        name="StudentDetails"
        component={StudentDetailsRoute}
        options={{ title: "Student" }}
      />
      <StudentsStack.Screen
        name="EditStudent"
        options={{ title: "Edit student" }}
      >
        {({ route }: NativeStackScreenProps<StudentsStackParamList, "EditStudent">) => (
          <EditStudentScreen studentId={route.params.studentId} />
        )}
      </StudentsStack.Screen>
      <StudentsStack.Screen
        name="ChangeStudentMobile"
        options={{ title: "Change mobile number" }}
      >
        {({ route }: NativeStackScreenProps<StudentsStackParamList, "ChangeStudentMobile">) => (
          <ChangeStudentMobileScreen studentId={route.params.studentId} />
        )}
      </StudentsStack.Screen>
      <StudentsStack.Screen name="TransferStudent" options={{ title: "Transfer student" }}>
        {({ route }: NativeStackScreenProps<StudentsStackParamList, "TransferStudent">) => (
          <TransferStudentScreen studentId={route.params.studentId} />
        )}
      </StudentsStack.Screen>
      <StudentsStack.Screen name="EnrollmentHistory" options={{ title: "Enrollment history" }}>
        {({ route }: NativeStackScreenProps<StudentsStackParamList, "EnrollmentHistory">) => (
          <EnrollmentHistoryScreen studentId={route.params.studentId} />
        )}
      </StudentsStack.Screen>
    </StudentsStack.Navigator>
  );
}

function AdminMoreStack({ onLogout }: { onLogout: () => void }) {
  return (
    <MoreStack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <MoreStack.Screen name="MoreHome" options={{ title: "More" }}>
        {() => <AdminMoreScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="AcademicYears" options={{ title: "Academic years" }}>
        {() => <AcademicYearsScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="CreateAcademicYear" options={{ title: "Add academic year" }}>
        {() => <CreateAcademicYearScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="AcademicYearDetails" options={{ title: "Academic year" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "AcademicYearDetails">) => (
          <AcademicYearDetailsScreen academicYearId={route.params.academicYearId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="EditAcademicYear" options={{ title: "Edit academic year" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "EditAcademicYear">) => (
          <EditAcademicYearScreen academicYearId={route.params.academicYearId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="Classes" options={{ title: "Classes & Sections" }}>
        {() => <ClassesScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="CreateClass" options={{ title: "Add class" }}>
        {() => <CreateClassScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="ClassDetails" options={{ title: "Class" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "ClassDetails">) => (
          <ClassDetailsScreen classId={route.params.classId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="EditClass" options={{ title: "Edit class" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "EditClass">) => (
          <EditClassScreen classId={route.params.classId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="CreateSection" options={{ title: "Add section" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "CreateSection">) => (
          <CreateSectionScreen classId={route.params.classId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="SectionDetails" options={{ title: "Section" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "SectionDetails">) => (
          <SectionDetailsScreen sectionId={route.params.sectionId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="EditSection" options={{ title: "Edit section" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "EditSection">) => (
          <EditSectionScreen sectionId={route.params.sectionId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="Subjects" options={{ title: "Subjects" }}>
        {() => <SubjectsScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="CreateSubject" options={{ title: "Add subject" }}>
        {() => <CreateSubjectScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="SubjectDetails" options={{ title: "Subject" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "SubjectDetails">) => (
          <SubjectDetailsScreen subjectId={route.params.subjectId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="EditSubject" options={{ title: "Edit subject" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "EditSubject">) => (
          <EditSubjectScreen subjectId={route.params.subjectId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="Attendance" options={{ title: "Attendance" }}>
        {() => <AdminAttendanceScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="AttendanceRevisionHistory" options={{ title: "Attendance revisions" }}>
        {() => <AttendanceRevisionHistoryScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Periods" options={{ title: "Periods" }}>
        {() => <PeriodsScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="CreatePeriod" options={{ title: "Add period" }}>
        {() => <CreatePeriodScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="PeriodDetails" options={{ title: "Period" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "PeriodDetails">) => (
          <PeriodDetailsScreen periodId={route.params.periodId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="EditPeriod" options={{ title: "Edit period" }}>
        {({ route }: NativeStackScreenProps<MoreStackParamList, "EditPeriod">) => (
          <EditPeriodScreen periodId={route.params.periodId} />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="Timetable" options={{ title: "Timetable" }}>
        {() => <AdminTimetableScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="CreateTimetableEntry" options={{ title: "Timetable entry" }}>
        {() => <CreateTimetableEntryScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Exams" options={{ title: "Exams" }}>
        {() => <AdminExamsScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Leave" options={{ title: "Leave requests" }}>
        {() => <AdminLeaveListScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="LeaveDetails" options={{ title: "Leave request" }}>
        {() => <AdminLeaveDetailsScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Notices" options={{ title: "Notices" }}>
        {() => <AdminNoticeListScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="NoticeCreate" options={{ title: "New notice" }}>
        {() => <AdminNoticeCreateScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="NoticeDetails" options={{ title: "Notice" }}>
        {() => <AdminNoticeDetailsScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Notifications" options={{ title: "Notifications" }}>
        {() => <NotificationListScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="NotificationDetails" options={{ title: "Notification" }}>
        {() => <NotificationDetailsScreen />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Settings" options={{ title: "Settings" }}>
        {() => <AdminSettingsScreen onLogout={onLogout} />}
      </MoreStack.Screen>
    </MoreStack.Navigator>
  );
}

export function StudentShell({ onLogout }: { onLogout: () => void }) {
  const [unread, setUnread] = useState(0);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerTitle: "SchoolOS",
        headerTitleAlign: "center",
        tabBarActiveTintColor: "#0F172A",
        tabBarInactiveTintColor: "#94A3B8",
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
        sceneStyle: { backgroundColor: "transparent" },
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopColor: "#E2E8F0",
          minHeight: 58,
          paddingTop: 4,
          paddingBottom: 6,
        },
        tabBarIcon: ({ color, size, focused }) =>
          tabBarIconFor(route.name, STUDENT_TAB_ICONS, color, size, focused),
      })}
    >
      <Tab.Screen
        name="Home"
        options={{
          headerShown: false,
          tabBarAccessibilityLabel: "Home",
          tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined,
        }}
      >
        {() => <StudentHomeStack onLogout={onLogout} onUnreadChange={setUnread} />}
      </Tab.Screen>
      <Tab.Screen name="Timetable" options={{ tabBarAccessibilityLabel: "Timetable" }}>
        {() => <MyTimetableScreen variant="student" />}
      </Tab.Screen>
      <Tab.Screen
        name="Attendance"
        options={{ title: "Attendance", tabBarAccessibilityLabel: "Attendance" }}
      >
        {() => <StudentAttendanceScreen />}
      </Tab.Screen>
      <Tab.Screen name="Leave" options={{ headerShown: false, tabBarAccessibilityLabel: "Leave" }}>
        {() => <PersonalLeaveStack />}
      </Tab.Screen>
      <Tab.Screen
        name="Notices"
        options={{ headerShown: false, tabBarAccessibilityLabel: "Notices" }}
      >
        {() => <ConsumerNoticesStack />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

function TeacherAttendanceNav() {
  return (
    <TeacherAttendanceStack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <TeacherAttendanceStack.Screen name="MyClasses" options={{ title: "Attendance" }}>
        {() => <TeacherAttendanceClassesScreen />}
      </TeacherAttendanceStack.Screen>
      <TeacherAttendanceStack.Screen name="AttendanceSheet" options={{ title: "Attendance sheet" }}>
        {() => <TeacherAttendanceSheetScreen />}
      </TeacherAttendanceStack.Screen>
      <TeacherAttendanceStack.Screen
        name="AttendanceRevisionHistory"
        options={{ title: "Attendance revisions" }}
      >
        {() => <TeacherAttendanceRevisionHistoryScreen />}
      </TeacherAttendanceStack.Screen>
    </TeacherAttendanceStack.Navigator>
  );
}

export function TeacherShell({ onLogout }: { onLogout: () => void }) {
  const [unread, setUnread] = useState(0);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerTitle: "SchoolOS",
        headerTitleAlign: "center",
        tabBarActiveTintColor: "#0F172A",
        tabBarInactiveTintColor: "#94A3B8",
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
        sceneStyle: { backgroundColor: "transparent" },
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopColor: "#E2E8F0",
          minHeight: 58,
          paddingTop: 4,
          paddingBottom: 6,
        },
        tabBarIcon: ({ color, size, focused }) =>
          tabBarIconFor(route.name, TEACHER_TAB_ICONS, color, size, focused),
      })}
    >
      <Tab.Screen
        name="Home"
        options={{
          headerShown: false,
          title: "Dashboard",
          tabBarAccessibilityLabel: "Home",
          tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined,
        }}
      >
        {() => <TeacherHomeStack onLogout={onLogout} onUnreadChange={setUnread} />}
      </Tab.Screen>
      <Tab.Screen
        name="Classes"
        options={{ title: "Timetable", tabBarAccessibilityLabel: "Timetable" }}
      >
        {() => <MyTimetableScreen variant="teacher" />}
      </Tab.Screen>
      <Tab.Screen
        name="Attendance"
        options={{ headerShown: false, tabBarAccessibilityLabel: "Attendance" }}
      >
        {() => <TeacherAttendanceNav />}
      </Tab.Screen>
      <Tab.Screen
        name="Notices"
        options={{ headerShown: false, tabBarAccessibilityLabel: "Notices" }}
      >
        {() => <ConsumerNoticesStack />}
      </Tab.Screen>
      <Tab.Screen name="Leave" options={{ headerShown: false, tabBarAccessibilityLabel: "Leave" }}>
        {() => <PersonalLeaveStack />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

function AdminTeachersStack() {
  return (
    <TeachersStack.Navigator screenOptions={{ contentStyle: { backgroundColor: "transparent" } }}>
      <TeachersStack.Screen name="TeacherList" options={{ title: "Teachers" }}>
        {() => <TeacherListScreen />}
      </TeachersStack.Screen>
      <TeachersStack.Screen name="CreateTeacher" options={{ title: "Add teacher" }}>
        {() => <CreateTeacherScreen />}
      </TeachersStack.Screen>
      <TeachersStack.Screen name="TeacherDetails" options={{ title: "Teacher" }}>
        {({ route, navigation }: NativeStackScreenProps<TeachersStackParamList, "TeacherDetails">) => (
          <TeacherDetailsScreen
            teacherId={route.params.teacherId}
            onEdit={() => navigation.navigate("EditTeacher", { teacherId: route.params.teacherId })}
            onChangeMobile={() =>
              navigation.navigate("ChangeTeacherMobile", { teacherId: route.params.teacherId })
            }
            onAccountAccess={() =>
              navigation.navigate("TeacherAccountAccess", { teacherId: route.params.teacherId })
            }
            onEditAssignments={() =>
              navigation.navigate("EditTeacherAssignments", { teacherId: route.params.teacherId })
            }
          />
        )}
      </TeachersStack.Screen>
      <TeachersStack.Screen name="EditTeacher" options={{ title: "Edit teacher" }}>
        {({ route }: NativeStackScreenProps<TeachersStackParamList, "EditTeacher">) => (
          <EditTeacherScreen teacherId={route.params.teacherId} />
        )}
      </TeachersStack.Screen>
      <TeachersStack.Screen name="ChangeTeacherMobile" options={{ title: "Change mobile number" }}>
        {({ route }: NativeStackScreenProps<TeachersStackParamList, "ChangeTeacherMobile">) => (
          <ChangeTeacherMobileScreen teacherId={route.params.teacherId} />
        )}
      </TeachersStack.Screen>
      <TeachersStack.Screen name="TeacherAccountAccess" options={{ title: "Account access" }}>
        {({ route }: NativeStackScreenProps<TeachersStackParamList, "TeacherAccountAccess">) => (
          <TeacherAccountAccessScreen teacherId={route.params.teacherId} />
        )}
      </TeachersStack.Screen>
      <TeachersStack.Screen name="EditTeacherAssignments" options={{ title: "Assignments" }}>
        {({ route }: NativeStackScreenProps<TeachersStackParamList, "EditTeacherAssignments">) => (
          <EditTeacherAssignmentsScreen teacherId={route.params.teacherId} />
        )}
      </TeachersStack.Screen>
      <TeachersStack.Screen name="CreateTeacherAssignment" options={{ title: "Add assignment" }}>
        {({ route }: NativeStackScreenProps<TeachersStackParamList, "CreateTeacherAssignment">) => (
          <CreateTeacherAssignmentScreen teacherId={route.params.teacherId} />
        )}
      </TeachersStack.Screen>
    </TeachersStack.Navigator>
  );
}

export function AdminShell({ onLogout }: { onLogout: () => void }) {
  const [unread, setUnread] = useState(0);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const token = await getAccessToken();
        if (!token) {
          setUnread(0);
          return;
        }
        try {
          const res = await api.getNotificationUnreadCount(token);
          setUnread(res.count);
        } catch {
          // keep prior count
        }
      })();
    }, []),
  );

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerTitleAlign: "center",
        tabBarActiveTintColor: "#0F172A",
        tabBarInactiveTintColor: "#94A3B8",
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
        sceneStyle: { backgroundColor: "transparent" },
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopColor: "#E2E8F0",
          minHeight: 58,
          paddingTop: 4,
          paddingBottom: 6,
        },
        tabBarIcon: ({ color, size, focused }) =>
          tabBarIconFor(route.name, ADMIN_TAB_ICONS, color, size, focused),
      })}
    >
      <Tab.Screen
        name="Dashboard"
        options={{ title: "Dashboard", tabBarAccessibilityLabel: "Dashboard" }}
      >
        {() => <AdminDashboardScreen />}
      </Tab.Screen>
      <Tab.Screen
        name="Students"
        options={{ headerShown: false, tabBarAccessibilityLabel: "Students" }}
      >
        {() => <AdminStudentsStack />}
      </Tab.Screen>
      <Tab.Screen
        name="Teachers"
        options={{ headerShown: false, tabBarAccessibilityLabel: "Teachers" }}
      >
        {() => <AdminTeachersStack />}
      </Tab.Screen>
      <Tab.Screen
        name="More"
        options={{
          headerShown: false,
          tabBarAccessibilityLabel: "More",
          tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined,
        }}
      >
        {() => <AdminMoreStack onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}
