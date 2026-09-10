import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { HomeScreen, PlaceholderScreen } from "../screens/HomeScreen";
import { StudentAttendanceScreen } from "../screens/student/StudentAttendanceScreen";
import { TeacherAttendanceClassesScreen } from "../screens/teacher/TeacherAttendanceClassesScreen";
import { TeacherAttendanceSheetScreen } from "../screens/teacher/TeacherAttendanceSheetScreen";
import { TeacherDashboardScreen } from "../screens/teacher/TeacherDashboardScreen";
import type { TeacherAttendanceParamList } from "./teacher-attendance";
import { AcademicYearDetailsScreen } from "../screens/admin/AcademicYearDetailsScreen";
import { AcademicYearsScreen } from "../screens/admin/AcademicYearsScreen";
import { AdminDashboardScreen } from "../screens/admin/AdminDashboardScreen";
import { AdminMoreScreen } from "../screens/admin/AdminMoreScreen";
import { AdminSettingsScreen } from "../screens/admin/AdminSettingsScreen";
import { ChangeStudentMobileScreen } from "../screens/admin/ChangeStudentMobileScreen";
import { AdminAttendanceScreen } from "../screens/admin/AdminAttendanceScreen";
import { AdminTimetableScreen } from "../screens/admin/AdminTimetableScreen";
import { ComingSoonScreen } from "../screens/admin/ComingSoonScreen";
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
import type { MoreStackParamList } from "./more";
import type { StudentsStackParamList } from "./students";
import type { TeachersStackParamList } from "./teachers";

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
    <StudentsStack.Navigator>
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
    <MoreStack.Navigator>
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
        {() => <ComingSoonScreen title="Exams" />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Leave" options={{ title: "Leave" }}>
        {() => <ComingSoonScreen title="Leave" />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Notices" options={{ title: "Notices" }}>
        {() => <ComingSoonScreen title="Notices" />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Notifications" options={{ title: "Notifications" }}>
        {() => <ComingSoonScreen title="Notifications" />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Settings" options={{ title: "Settings" }}>
        {() => <AdminSettingsScreen onLogout={onLogout} />}
      </MoreStack.Screen>
    </MoreStack.Navigator>
  );
}

export function StudentShell({ onLogout }: { onLogout: () => void }) {
  return (
    <Tab.Navigator screenOptions={{ headerTitle: "SchoolOS" }}>
      <Tab.Screen name="Home">
        {() => <HomeScreen title="Student home" role="STUDENT" onLogout={onLogout} />}
      </Tab.Screen>
      <Tab.Screen name="Timetable">{() => <MyTimetableScreen variant="student" />}</Tab.Screen>
      <Tab.Screen name="Attendance" options={{ title: "Attendance" }}>
        {() => <StudentAttendanceScreen />}
      </Tab.Screen>
      <Tab.Screen name="Work">{() => <PlaceholderScreen label="Assignments" />}</Tab.Screen>
      <Tab.Screen name="Results">{() => <PlaceholderScreen label="Results" />}</Tab.Screen>
    </Tab.Navigator>
  );
}

function TeacherAttendanceNav() {
  return (
    <TeacherAttendanceStack.Navigator>
      <TeacherAttendanceStack.Screen name="MyClasses" options={{ title: "Attendance" }}>
        {() => <TeacherAttendanceClassesScreen />}
      </TeacherAttendanceStack.Screen>
      <TeacherAttendanceStack.Screen name="AttendanceSheet" options={{ title: "Attendance sheet" }}>
        {() => <TeacherAttendanceSheetScreen />}
      </TeacherAttendanceStack.Screen>
    </TeacherAttendanceStack.Navigator>
  );
}

export function TeacherShell({ onLogout }: { onLogout: () => void }) {
  return (
    <Tab.Navigator screenOptions={{ headerTitle: "SchoolOS" }}>
      <Tab.Screen name="Home" options={{ title: "Dashboard" }}>
        {() => <TeacherDashboardScreen onLogout={onLogout} />}
      </Tab.Screen>
      <Tab.Screen name="Classes" options={{ title: "Timetable" }}>
        {() => <MyTimetableScreen variant="teacher" />}
      </Tab.Screen>
      <Tab.Screen name="Attendance" options={{ headerShown: false }}>
        {() => <TeacherAttendanceNav />}
      </Tab.Screen>
      <Tab.Screen name="Work">{() => <PlaceholderScreen label="Assignments" />}</Tab.Screen>
      <Tab.Screen name="Leave">{() => <PlaceholderScreen label="Leave" />}</Tab.Screen>
    </Tab.Navigator>
  );
}

function AdminTeachersStack() {
  return (
    <TeachersStack.Navigator>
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
  return (
    <Tab.Navigator screenOptions={{ headerTitleAlign: "center" }}>
      <Tab.Screen name="Dashboard" options={{ title: "Dashboard" }}>
        {() => <AdminDashboardScreen />}
      </Tab.Screen>
      <Tab.Screen name="Students" options={{ headerShown: false }}>
        {() => <AdminStudentsStack />}
      </Tab.Screen>
      <Tab.Screen name="Teachers" options={{ headerShown: false }}>
        {() => <AdminTeachersStack />}
      </Tab.Screen>
      <Tab.Screen name="More" options={{ headerShown: false }}>
        {() => <AdminMoreStack onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}
