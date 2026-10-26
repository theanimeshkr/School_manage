import { clearSession, getRefreshToken, saveSession } from "./session";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://127.0.0.1:4000";

export type SessionPayload = {
  accessToken: string;
  refreshToken: string;
  membership: {
    membershipId: string;
    schoolId: string;
    schoolName: string;
    schoolCode: string;
    timezone: string;
    role: "STUDENT" | "TEACHER" | "ADMIN";
  };
};

let refreshInFlight: Promise<SessionPayload | null> | null = null;
let onSessionChange: ((session: SessionPayload | null) => void) | null = null;

export function bindSessionListener(listener: ((session: SessionPayload | null) => void) | null) {
  onSessionChange = listener;
}

/** One refresh at a time so a second caller cannot revoke the token the first caller just issued. */
export function refreshStoredSession() {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return null;
      const data = (await request(
        "/api/v1/auth/refresh",
        { method: "POST", body: JSON.stringify({ refreshToken }) },
        undefined,
        false,
      )) as { session?: SessionPayload };
      if (!data.session?.accessToken || !data.session.refreshToken) return null;
      await saveSession(data.session);
      onSessionChange?.(data.session);
      return data.session;
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function request(
  path: string,
  init: RequestInit = {},
  accessToken?: string,
  allowRefresh = true,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const timeout = AbortSignal.timeout?.(20000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers, signal: timeout });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("The school server took too long to respond.");
    }
    if (error instanceof Error && error.message === "Network request failed") {
      throw new Error("Could not reach the school server. Check your connection.");
    }
    throw new Error(error instanceof Error ? error.message : "Could not reach the school server.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && accessToken && allowRefresh) {
    try {
      const next = await refreshStoredSession();
      if (next) return request(path, init, next.accessToken, false);
    } catch {
      /* fall through and sign out */
    }
    await clearSession().catch(() => undefined);
    onSessionChange?.(null);
    throw new Error("Your session expired. Sign in again.");
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && data.error && typeof data.error.message === "string"
        ? data.error.message
        : "Request failed";
    throw new Error(message);
  }
  return data ?? {};
}

export const api = {
  requestOtp: (mobileNumber: string) =>
    request("/api/v1/auth/otp/request", {
      method: "POST",
      body: JSON.stringify({ mobileNumber }),
    }) as Promise<{ message: string; devOtp?: string }>,

  verifyOtp: (mobileNumber: string, code: string) =>
    request("/api/v1/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify({ mobileNumber, code }),
    }) as Promise<{
      memberships: SessionPayload["membership"][];
      session: SessionPayload | null;
      pickToken: string | null;
    }>,

  selectMembership: (pickToken: string, membershipId: string) =>
    request("/api/v1/auth/session/select", {
      method: "POST",
      body: JSON.stringify({ pickToken, membershipId }),
    }) as Promise<{ session: SessionPayload }>,

  refresh: (refreshToken: string) =>
    request(
      "/api/v1/auth/refresh",
      { method: "POST", body: JSON.stringify({ refreshToken }) },
      undefined,
      false,
    ) as Promise<{ session: SessionPayload }>,

  me: (accessToken: string) => request("/api/v1/auth/me", { method: "GET" }, accessToken),

  logout: (accessToken: string, refreshToken: string) =>
    request(
      "/api/v1/auth/logout",
      { method: "POST", body: JSON.stringify({ refreshToken }) },
      accessToken,
      false,
    ),

  get: (path: string, accessToken: string) => request(path, { method: "GET" }, accessToken),

  post: (path: string, body: unknown, accessToken: string) =>
    request(path, { method: "POST", body: JSON.stringify(body) }, accessToken),

  put: (path: string, body: unknown, accessToken: string) =>
    request(path, { method: "PUT", body: JSON.stringify(body) }, accessToken),

  delete: (path: string, accessToken: string) =>
    request(path, { method: "DELETE" }, accessToken),

  adminDashboard: (accessToken: string) =>
    request("/api/v1/admin/dashboard", { method: "GET" }, accessToken) as Promise<{
      dashboard: import("./types/admin").AdminDashboard;
    }>,

  teacherDashboard: (accessToken: string) =>
    request("/api/v1/teacher/dashboard", { method: "GET" }, accessToken) as Promise<{
      dashboard: import("./types/teacher").TeacherDashboard;
    }>,

  listStudents: (
    accessToken: string,
    params: {
      q?: string;
      classId?: string;
      sectionId?: string;
      status?: "ACTIVE" | "INACTIVE";
      cursor?: string;
      take?: number;
    } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.classId) query.set("classId", params.classId);
    if (params.sectionId) query.set("sectionId", params.sectionId);
    if (params.status) query.set("status", params.status);
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.take) query.set("take", String(params.take));
    const qs = query.toString();
    return request(
      `/api/v1/students${qs ? `?${qs}` : ""}`,
      { method: "GET" },
      accessToken,
    ) as Promise<{
      students: import("./types/student").StudentListItem[];
      nextCursor: string | null;
    }>;
  },

  listClasses: (accessToken: string, params: { status?: "ACTIVE" | "INACTIVE" | "ALL" } = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.set("status", params.status);
    const suffix = q.toString() ? `?${q.toString()}` : "";
    return request(`/api/v1/classes${suffix}`, { method: "GET" }, accessToken) as Promise<{
      classes: import("./types/student").ClassOption[];
    }>;
  },

  listManagedClasses: (accessToken: string) =>
    request("/api/v1/classes?status=ALL", { method: "GET" }, accessToken) as Promise<{
      classes: import("./types/catalog").CatalogClass[];
    }>,

  getClass: (accessToken: string, classId: string) =>
    request(`/api/v1/classes/${classId}`, { method: "GET" }, accessToken) as Promise<{
      class: import("./types/catalog").CatalogClass;
    }>,

  createClass: (accessToken: string, body: { name: string }) =>
    request("/api/v1/classes", { method: "POST", body: JSON.stringify(body) }, accessToken) as Promise<{
      class: import("./types/catalog").CatalogClass;
    }>,

  updateClass: (accessToken: string, classId: string, body: { name?: string }) =>
    request(`/api/v1/classes/${classId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ class: import("./types/catalog").CatalogClass }>,

  setClassStatus: (accessToken: string, classId: string, status: "ACTIVE" | "INACTIVE") =>
    request(`/api/v1/classes/${classId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }, accessToken) as Promise<{ class: import("./types/catalog").CatalogClass }>,

  listClassSections: (accessToken: string, classId: string) =>
    request(`/api/v1/classes/${classId}/sections`, { method: "GET" }, accessToken) as Promise<{
      sections: import("./types/catalog").CatalogSection[];
    }>,

  createSection: (accessToken: string, classId: string, body: { name: string }) =>
    request(`/api/v1/classes/${classId}/sections`, {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ section: import("./types/catalog").CatalogSection }>,

  getSection: (accessToken: string, sectionId: string) =>
    request(`/api/v1/sections/${sectionId}`, { method: "GET" }, accessToken) as Promise<{
      section: import("./types/catalog").CatalogSection;
    }>,

  updateSection: (accessToken: string, sectionId: string, body: { name?: string }) =>
    request(`/api/v1/sections/${sectionId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ section: import("./types/catalog").CatalogSection }>,

  setSectionStatus: (accessToken: string, sectionId: string, status: "ACTIVE" | "INACTIVE") =>
    request(`/api/v1/sections/${sectionId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }, accessToken) as Promise<{ section: import("./types/catalog").CatalogSection }>,

  getStudent: (accessToken: string, studentId: string) =>
    request(`/api/v1/students/${studentId}`, { method: "GET" }, accessToken) as Promise<{
      student: import("./types/student").StudentDetails;
    }>,

  listAcademicYears: (
    accessToken: string,
    params: { status?: "PLANNING" | "ACTIVE" | "CLOSED" | "ALL" } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/academic-years${suffix}`, { method: "GET" }, accessToken) as Promise<{
      academicYears: import("./types/academic").AcademicYear[];
    }>;
  },

  getAcademicYear: (accessToken: string, academicYearId: string) =>
    request(`/api/v1/academic-years/${academicYearId}`, { method: "GET" }, accessToken) as Promise<{
      academicYear: import("./types/academic").AcademicYear;
    }>,

  createAcademicYear: (
    accessToken: string,
    body: { name: string; startDate: string; endDate: string },
  ) =>
    request(
      "/api/v1/academic-years",
      { method: "POST", body: JSON.stringify(body) },
      accessToken,
    ) as Promise<{ academicYear: import("./types/academic").AcademicYear }>,

  updateAcademicYear: (
    accessToken: string,
    academicYearId: string,
    body: { name?: string; startDate?: string; endDate?: string },
  ) =>
    request(
      `/api/v1/academic-years/${academicYearId}`,
      { method: "PATCH", body: JSON.stringify(body) },
      accessToken,
    ) as Promise<{ academicYear: import("./types/academic").AcademicYear }>,

  setAcademicYearStatus: (
    accessToken: string,
    academicYearId: string,
    status: "ACTIVE" | "CLOSED",
  ) =>
    request(
      `/api/v1/academic-years/${academicYearId}/status`,
      { method: "PATCH", body: JSON.stringify({ status }) },
      accessToken,
    ) as Promise<{ academicYear: import("./types/academic").AcademicYear }>,

  createStudent: (
    accessToken: string,
    body: {
      fullName: string;
      admissionNumber: string;
      mobileNumber: string;
      academicYearId: string;
      classId: string;
      sectionId: string;
      dateOfBirth?: string;
      gender?: string;
    },
  ) =>
    request("/api/v1/students", { method: "POST", body: JSON.stringify(body) }, accessToken) as Promise<{
      student: import("./types/student").StudentDetails;
    }>,

  updateStudent: (
    accessToken: string,
    studentId: string,
    body: { fullName?: string; dateOfBirth?: string | null; gender?: string | null },
  ) =>
    request(`/api/v1/students/${studentId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ student: import("./types/student").StudentDetails }>,

  changeStudentMobile: (accessToken: string, studentId: string, mobileNumber: string) =>
    request(
      `/api/v1/students/${studentId}/mobile`,
      { method: "PATCH", body: JSON.stringify({ mobileNumber }) },
      accessToken,
    ) as Promise<{ student: import("./types/student").StudentDetails }>,

  setStudentStatus: (
    accessToken: string,
    studentId: string,
    status: "ACTIVE" | "INACTIVE",
  ) =>
    request(
      `/api/v1/students/${studentId}/status`,
      { method: "PATCH", body: JSON.stringify({ status }) },
      accessToken,
    ) as Promise<{ student: import("./types/student").StudentDetails }>,

  listStudentEnrollments: (accessToken: string, studentId: string) =>
    request(`/api/v1/students/${studentId}/enrollments`, {}, accessToken) as Promise<{
      student: { id: string; fullName: string };
      enrollments: import("./types/student").EnrollmentHistoryItem[];
    }>,

  transferStudent: (
    accessToken: string,
    studentId: string,
    body: {
      academicYearId: string;
      classId: string;
      sectionId: string;
      effectiveDate: string;
    },
  ) =>
    request(
      `/api/v1/students/${studentId}/transfer`,
      { method: "POST", body: JSON.stringify(body) },
      accessToken,
    ) as Promise<{ student: import("./types/student").StudentDetails }>,

  listTeachers: (
    accessToken: string,
    params: {
      q?: string;
      status?: "ACTIVE" | "INACTIVE";
      cursor?: string;
      take?: number;
    } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.status) query.set("status", params.status);
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.take) query.set("take", String(params.take));
    const qs = query.toString();
    return request(`/api/v1/teachers${qs ? `?${qs}` : ""}`, { method: "GET" }, accessToken) as Promise<{
      teachers: import("./types/teacher").TeacherListItem[];
      nextCursor: string | null;
    }>;
  },

  getTeacher: (accessToken: string, teacherId: string) =>
    request(`/api/v1/teachers/${teacherId}`, { method: "GET" }, accessToken) as Promise<{
      teacher: import("./types/teacher").TeacherDetails;
    }>,

  createTeacher: (
    accessToken: string,
    body: {
      fullName: string;
      mobileNumber: string;
      employeeNumber?: string;
      dateOfBirth?: string;
      gender?: string;
    },
  ) =>
    request("/api/v1/teachers", { method: "POST", body: JSON.stringify(body) }, accessToken) as Promise<{
      teacher: import("./types/teacher").TeacherDetails;
    }>,

  updateTeacher: (
    accessToken: string,
    teacherId: string,
    body: {
      fullName?: string;
      employeeNumber?: string | null;
      dateOfBirth?: string | null;
      gender?: string | null;
    },
  ) =>
    request(`/api/v1/teachers/${teacherId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ teacher: import("./types/teacher").TeacherDetails }>,

  changeTeacherMobile: (accessToken: string, teacherId: string, mobileNumber: string) =>
    request(
      `/api/v1/teachers/${teacherId}/mobile`,
      { method: "PATCH", body: JSON.stringify({ mobileNumber }) },
      accessToken,
    ) as Promise<{ teacher: import("./types/teacher").TeacherDetails }>,

  setTeacherStatus: (
    accessToken: string,
    teacherId: string,
    status: "ACTIVE" | "INACTIVE",
  ) =>
    request(
      `/api/v1/teachers/${teacherId}/status`,
      { method: "PATCH", body: JSON.stringify({ status }) },
      accessToken,
    ) as Promise<{ teacher: import("./types/teacher").TeacherDetails }>,

  listSubjects: (
    accessToken: string,
    params: { q?: string; status?: "ACTIVE" | "INACTIVE" | "ALL" } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.status) query.set("status", params.status);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/subjects${suffix}`, { method: "GET" }, accessToken) as Promise<{
      subjects: import("./types/subject").CatalogSubject[];
    }>;
  },

  getSubject: (accessToken: string, subjectId: string) =>
    request(`/api/v1/subjects/${subjectId}`, { method: "GET" }, accessToken) as Promise<{
      subject: import("./types/subject").CatalogSubject;
    }>,

  createSubject: (accessToken: string, body: { name: string; code: string }) =>
    request("/api/v1/subjects", {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ subject: import("./types/subject").CatalogSubject }>,

  updateSubject: (
    accessToken: string,
    subjectId: string,
    body: { name?: string; code?: string },
  ) =>
    request(`/api/v1/subjects/${subjectId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ subject: import("./types/subject").CatalogSubject }>,

  setSubjectStatus: (
    accessToken: string,
    subjectId: string,
    status: "ACTIVE" | "INACTIVE",
  ) =>
    request(`/api/v1/subjects/${subjectId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }, accessToken) as Promise<{ subject: import("./types/subject").CatalogSubject }>,

  listTeacherAssignments: (accessToken: string, teacherId: string) =>
    request(`/api/v1/teachers/${teacherId}/assignments`, { method: "GET" }, accessToken) as Promise<{
      assignments: import("./types/teacher").TeacherAssignment[];
    }>,

  addTeacherAssignment: (
    accessToken: string,
    teacherId: string,
    body: { academicYearId: string; classId: string; sectionId: string; subjectId: string },
  ) =>
    request("/api/v1/teacher-assignments", {
      method: "POST",
      body: JSON.stringify({ teacherId, ...body }),
    }, accessToken) as Promise<{
      assignment: import("./types/teacher").TeacherAssignment;
      teacher: import("./types/teacher").TeacherDetails;
    }>,

  removeTeacherAssignment: (accessToken: string, teacherId: string, assignmentId: string) =>
    request(`/api/v1/teachers/${teacherId}/assignments/${assignmentId}`, {
      method: "DELETE",
    }, accessToken) as Promise<{ teacher: import("./types/teacher").TeacherDetails }>,

  listAttendanceClasses: (
    accessToken: string,
    params: { academicYearId?: string } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.academicYearId) query.set("academicYearId", params.academicYearId);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/attendance/classes${suffix}`, { method: "GET" }, accessToken) as Promise<{
      today: string;
      classes: import("./types/attendance").AttendanceClassOption[];
    }>;
  },

  getAttendanceSheet: (
    accessToken: string,
    params: { academicYearId: string; classId: string; sectionId: string; date: string },
  ) => {
    const query = new URLSearchParams(params);
    return request(`/api/v1/attendance/sheet?${query.toString()}`, { method: "GET" }, accessToken) as Promise<{
      sheet: import("./types/attendance").AttendanceSheet;
    }>;
  },

  saveAttendanceSheet: (
    accessToken: string,
    body: {
      academicYearId: string;
      classId: string;
      sectionId: string;
      date: string;
      records: Array<{ studentId: string; status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED" }>;
    },
  ) =>
    request("/api/v1/attendance/sheet", {
      method: "PUT",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ sheet: import("./types/attendance").AttendanceSheet }>,

  adminCorrectAttendance: (
    accessToken: string,
    body: {
      attendanceRecordId: string;
      status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
      reason: string;
    },
  ) =>
    request("/api/v1/attendance/admin-correction", {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{
      attendanceRecord: {
        id: string;
        studentId: string;
        status: string;
        onDate: string;
      };
    }>,

  /** Own attendance only — school/student resolved from the access token. */
  getMyAttendance: (accessToken: string) =>
    request("/api/v1/attendance/me", { method: "GET" }, accessToken) as Promise<
      import("./types/attendance").StudentAttendanceMe
    >,

  listAttendanceRevisions: (
    accessToken: string,
    params: {
      attendanceRecordId?: string;
      studentId?: string;
      actorUserId?: string;
      sectionId?: string;
      fromDate?: string;
      toDate?: string;
      cursor?: string;
      take?: number;
    } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.attendanceRecordId) query.set("attendanceRecordId", params.attendanceRecordId);
    if (params.studentId) query.set("studentId", params.studentId);
    if (params.actorUserId) query.set("actorUserId", params.actorUserId);
    if (params.sectionId) query.set("sectionId", params.sectionId);
    if (params.fromDate) query.set("fromDate", params.fromDate);
    if (params.toDate) query.set("toDate", params.toDate);
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.take) query.set("take", String(params.take));
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/attendance/revisions${suffix}`, { method: "GET" }, accessToken) as Promise<{
      revisions: import("./types/attendance").AttendanceRevisionItem[];
      nextCursor: string | null;
    }>;
  },

  listPeriods: (accessToken: string, params: { status?: "ACTIVE" | "INACTIVE" | "ALL" } = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/periods${suffix}`, { method: "GET" }, accessToken) as Promise<{
      periods: import("./types/timetable").PeriodDefinition[];
    }>;
  },

  getPeriod: (accessToken: string, periodId: string) =>
    request(`/api/v1/periods/${periodId}`, { method: "GET" }, accessToken) as Promise<{
      period: import("./types/timetable").PeriodDefinition;
    }>,

  createPeriod: (
    accessToken: string,
    body: { name: string; startTime: string; endTime: string; periodNumber?: number },
  ) =>
    request("/api/v1/periods", {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ period: import("./types/timetable").PeriodDefinition }>,

  updatePeriod: (
    accessToken: string,
    periodId: string,
    body: { name?: string; startTime?: string; endTime?: string; periodNumber?: number },
  ) =>
    request(`/api/v1/periods/${periodId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ period: import("./types/timetable").PeriodDefinition }>,

  setPeriodStatus: (accessToken: string, periodId: string, status: "ACTIVE" | "INACTIVE") =>
    request(`/api/v1/periods/${periodId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }, accessToken) as Promise<{ period: import("./types/timetable").PeriodDefinition }>,

  listTimetableAssignments: (accessToken: string, academicYearId: string, sectionId: string) => {
    const query = new URLSearchParams({ academicYearId, sectionId });
    return request(`/api/v1/timetable/assignments?${query.toString()}`, { method: "GET" }, accessToken) as Promise<{
      assignments: import("./types/timetable").TimetableAssignmentOption[];
    }>;
  },

  getMyTimetable: (accessToken: string, academicYearId?: string) => {
    const query = academicYearId ? `?academicYearId=${academicYearId}` : "";
    return request(`/api/v1/timetable/me${query}`, { method: "GET" }, accessToken) as Promise<{
      timetable: import("./types/timetable").TimetableView;
    }>;
  },

  getSectionTimetable: (accessToken: string, sectionId: string, academicYearId: string) =>
    request(
      `/api/v1/timetable/section/${sectionId}?academicYearId=${academicYearId}`,
      { method: "GET" },
      accessToken,
    ) as Promise<{ timetable: import("./types/timetable").TimetableView }>,

  createTimetableSlot: (
    accessToken: string,
    body: {
      academicYearId: string;
      teacherAssignmentId: string;
      periodId: string;
      weekday: import("./types/timetable").Weekday;
    },
  ) =>
    request("/api/v1/timetable", {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ slot: import("./types/timetable").TimetableSlot }>,

  updateTimetableSlot: (
    accessToken: string,
    slotId: string,
    body: {
      teacherAssignmentId?: string;
      periodId?: string;
      weekday?: import("./types/timetable").Weekday;
    },
  ) =>
    request(`/api/v1/timetable/${slotId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ slot: import("./types/timetable").TimetableSlot }>,

  deleteTimetableSlot: (accessToken: string, slotId: string) =>
    request(`/api/v1/timetable/${slotId}`, { method: "DELETE" }, accessToken),

  listLeaveRequests: (
    accessToken: string,
    params: {
      status?: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "ALL";
      requesterType?: "STUDENT" | "TEACHER";
      cursor?: string;
      take?: number;
    } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.requesterType) query.set("requesterType", params.requesterType);
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.take) query.set("take", String(params.take));
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/leave-requests${suffix}`, { method: "GET" }, accessToken) as Promise<{
      leaves: import("./types/leave").LeaveRequestItem[];
      nextCursor: string | null;
    }>;
  },

  getLeaveRequest: (accessToken: string, leaveId: string) =>
    request(`/api/v1/leave-requests/${leaveId}`, { method: "GET" }, accessToken) as Promise<{
      leave: import("./types/leave").LeaveRequestItem;
    }>,

  createLeaveRequest: (
    accessToken: string,
    body: { startDate: string; endDate: string; reason: string },
  ) =>
    request("/api/v1/leave-requests", {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ leave: import("./types/leave").LeaveRequestItem }>,

  decideLeaveRequest: (
    accessToken: string,
    leaveId: string,
    body: { status: "APPROVED" | "REJECTED"; note?: string },
  ) =>
    request(`/api/v1/leave-requests/${leaveId}/decide`, {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ leave: import("./types/leave").LeaveRequestItem }>,

  cancelLeaveRequest: (accessToken: string, leaveId: string) =>
    request(`/api/v1/leave-requests/${leaveId}/cancel`, {
      method: "POST",
    }, accessToken) as Promise<{ leave: import("./types/leave").LeaveRequestItem }>,

  listNotices: (
    accessToken: string,
    params: {
      status?: "DRAFT" | "PUBLISHED" | "ARCHIVED" | "ALL";
      cursor?: string;
      take?: number;
    } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.take) query.set("take", String(params.take));
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/notices${suffix}`, { method: "GET" }, accessToken) as Promise<{
      notices: import("./types/notice").NoticeItem[];
      nextCursor: string | null;
    }>;
  },

  getNotice: (accessToken: string, noticeId: string) =>
    request(`/api/v1/notices/${noticeId}`, { method: "GET" }, accessToken) as Promise<{
      notice: import("./types/notice").NoticeItem;
    }>,

  createNotice: (
    accessToken: string,
    body: {
      title: string;
      body: string;
      audience?: "ALL" | "STUDENT" | "TEACHER";
      publish?: boolean;
    },
  ) =>
    request("/api/v1/notices", {
      method: "POST",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ notice: import("./types/notice").NoticeItem }>,

  updateNotice: (
    accessToken: string,
    noticeId: string,
    body: {
      title?: string;
      body?: string;
      audience?: "ALL" | "STUDENT" | "TEACHER";
    },
  ) =>
    request(`/api/v1/notices/${noticeId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, accessToken) as Promise<{ notice: import("./types/notice").NoticeItem }>,

  setNoticeStatus: (
    accessToken: string,
    noticeId: string,
    status: "PUBLISHED" | "ARCHIVED",
  ) =>
    request(`/api/v1/notices/${noticeId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }, accessToken) as Promise<{ notice: import("./types/notice").NoticeItem }>,

  deleteNotice: (accessToken: string, noticeId: string) =>
    request(`/api/v1/notices/${noticeId}`, { method: "DELETE" }, accessToken) as Promise<{
      ok: true;
    }>,

  listNotifications: (
    accessToken: string,
    params: { cursor?: string; take?: number; unreadOnly?: boolean } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.take) query.set("take", String(params.take));
    if (params.unreadOnly) query.set("unreadOnly", "true");
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/v1/notifications${suffix}`, { method: "GET" }, accessToken) as Promise<{
      notifications: import("./types/notification").NotificationItem[];
      nextCursor: string | null;
    }>;
  },

  getNotificationUnreadCount: (accessToken: string) =>
    request("/api/v1/notifications/unread-count", { method: "GET" }, accessToken) as Promise<{
      count: number;
    }>,

  getNotification: (accessToken: string, notificationId: string) =>
    request(`/api/v1/notifications/${notificationId}`, { method: "GET" }, accessToken) as Promise<{
      notification: import("./types/notification").NotificationItem;
    }>,

  markNotificationRead: (accessToken: string, notificationId: string) =>
    request(`/api/v1/notifications/${notificationId}/read`, {
      method: "POST",
    }, accessToken) as Promise<{ notification: import("./types/notification").NotificationItem }>,

  markAllNotificationsRead: (accessToken: string) =>
    request("/api/v1/notifications/read-all", { method: "POST" }, accessToken) as Promise<{
      updated: number;
    }>,

  listExams: (accessToken: string) =>
    request("/api/v1/exams", { method: "GET" }, accessToken) as Promise<{
      exams: Array<{
        id: string;
        name: string;
        status: "DRAFT" | "OPEN" | "PUBLISHED" | "LOCKED";
        startsOn: string | null;
        endsOn: string | null;
        academicYearId: string;
        papers: Array<{ id: string; subject?: { name: string }; class?: { name: string } }>;
      }>;
    }>,

  createExam: (
    accessToken: string,
    body: { academicYearId: string; name: string; startsOn?: string; endsOn?: string },
  ) =>
    request("/api/v1/exams", { method: "POST", body: JSON.stringify(body) }, accessToken) as Promise<{
      exam: { id: string; name: string; status: string };
    }>,

  setExamStatus: (
    accessToken: string,
    examId: string,
    status: "DRAFT" | "OPEN" | "PUBLISHED" | "LOCKED",
  ) =>
    request(`/api/v1/exams/${examId}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }, accessToken),
};
