export type TeachersStackParamList = {
  TeacherList: undefined;
  CreateTeacher: undefined;
  TeacherDetails: { teacherId: string };
  EditTeacher: { teacherId: string };
  EditTeacherAssignments: { teacherId: string };
  CreateTeacherAssignment: { teacherId: string };
  ChangeTeacherMobile: { teacherId: string };
  TeacherAccountAccess: { teacherId: string };
};
