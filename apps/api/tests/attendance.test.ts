import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";
import { utcDateOnly } from "../src/lib/dates.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  school: { findUniqueOrThrow: vi.fn() },
  academicYear: { findFirst: vi.fn() },
  class: { findFirst: vi.fn() },
  section: { findFirst: vi.fn() },
  enrollment: { findMany: vi.fn() },
  attendanceRecord: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  attendanceRevision: { create: vi.fn() },
  teacher: { findFirst: vi.fn() },
  teacherAssignment: { findFirst: vi.fn(), findMany: vi.fn() },
  sectionClassTeacher: { findFirst: vi.fn(), findMany: vi.fn() },
  student: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const YEAR_A = "aaaa1111-1111-4111-8111-111111111111";
const CLASS_A = "bbbb1111-1111-4111-8111-111111111111";
const CLASS_B = "bbbb2222-2222-4222-8222-222222222222";
const SECTION_A = "cccc1111-1111-4111-8111-111111111111";
const SECTION_B = "cccc2222-2222-4222-8222-222222222222";
const STUDENT_1 = "dddd1111-1111-4111-8111-111111111111";
const STUDENT_2 = "dddd2222-2222-4222-8222-222222222222";
const STUDENT_FOREIGN = "dddd3333-3333-4333-8333-333333333333";
const ENR_A = "eeee1111-1111-4111-8111-111111111111";
const ENR_B = "eeee2222-2222-4222-8222-222222222222";
const REC_1 = "ffff1111-1111-4111-8111-111111111111";
const TEACHER_ID = "99999999-9999-4999-8999-999999999999";

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return signAccessToken({ sub: USER, sid: schoolId, mid: MID, role });
}

function membership(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return {
    id: MID,
    userId: USER,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
}

function yearRow(overrides: Record<string, unknown> = {}) {
  return {
    id: YEAR_A,
    schoolId: SCHOOL_A,
    name: "2026-27",
    startDate: utcDateOnly("2026-04-01"),
    endDate: utcDateOnly("2027-03-31"),
    status: "ACTIVE",
    ...overrides,
  };
}

function classRow(id = CLASS_A, name = "8", status = "ACTIVE") {
  return { id, schoolId: SCHOOL_A, name, status };
}

function sectionRow(id = SECTION_A, classId = CLASS_A, name = "A", status = "ACTIVE") {
  return {
    id,
    schoolId: SCHOOL_A,
    classId,
    name,
    status,
    class: { id: classId, name: classId === CLASS_A ? "8" : "8", status: "ACTIVE" },
  };
}

function enrollmentRow(overrides: {
  id?: string;
  studentId?: string;
  classId?: string;
  sectionId?: string;
  startDate?: string;
  endDate?: string | null;
  name?: string;
  admissionNumber?: string;
  status?: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED" | null;
  recordId?: string;
} = {}) {
  const studentId = overrides.studentId ?? STUDENT_1;
  const status = overrides.status ?? null;
  return {
    id: overrides.id ?? ENR_A,
    studentId,
    schoolId: SCHOOL_A,
    academicYearId: YEAR_A,
    classId: overrides.classId ?? CLASS_A,
    sectionId: overrides.sectionId ?? SECTION_A,
    startDate: utcDateOnly(overrides.startDate ?? "2026-04-01"),
    endDate: overrides.endDate ? utcDateOnly(overrides.endDate) : overrides.endDate === null ? null : null,
    student: {
      id: studentId,
      fullName: overrides.name ?? "Aarav Kumar",
      admissionNumber: overrides.admissionNumber ?? "1001",
    },
    attendance: status
      ? [{ id: overrides.recordId ?? REC_1, status }]
      : [],
  };
}

const app = createApp();

function stubPlacement(opts: { year?: Record<string, unknown>; klass?: ReturnType<typeof classRow>; section?: ReturnType<typeof sectionRow> } = {}) {
  prisma.academicYear.findFirst.mockResolvedValue(yearRow(opts.year));
  prisma.class.findFirst.mockResolvedValue(opts.klass ?? classRow());
  prisma.section.findFirst.mockResolvedValue(opts.section ?? sectionRow());
}

describe("attendance management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      throw new Error("unexpected transaction");
    });
    prisma.school.findUniqueOrThrow.mockResolvedValue({ timezone: "Asia/Kolkata" });
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID, status: "ACTIVE" });
    prisma.teacherAssignment.findFirst.mockResolvedValue({ id: "asg" });
    prisma.sectionClassTeacher.findFirst.mockResolvedValue(null);
    prisma.teacherAssignment.findMany.mockResolvedValue([]);
    prisma.sectionClassTeacher.findMany.mockResolvedValue([]);
    prisma.attendanceRevision.create.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    prisma.attendanceRecord.findFirst.mockResolvedValue(null);
    prisma.attendanceRecord.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: REC_1,
      ...data,
    }));
    prisma.attendanceRecord.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: REC_1,
      ...data,
    }));
  });

  describe("GET /api/v1/attendance/sheet", () => {
    it("returns eligible students and existing statuses", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([
        enrollmentRow({ status: "PRESENT" }),
        enrollmentRow({
          id: ENR_B,
          studentId: STUDENT_2,
          name: "Rahul Singh",
          admissionNumber: "1002",
          status: "ABSENT",
          recordId: "ffff2222-2222-4222-8222-222222222222",
        }),
      ]);

      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);

      expect(res.status).toBe(200);
      expect(res.body.sheet.date).toBe("2026-08-20");
      expect(res.body.sheet.class.name).toBe("8");
      expect(res.body.sheet.section.name).toBe("A");
      expect(res.body.sheet.students).toEqual([
        {
          studentId: STUDENT_1,
          name: "Aarav Kumar",
          admissionNumber: "1001",
          status: "PRESENT",
          attendanceRecordId: REC_1,
        },
        {
          studentId: STUDENT_2,
          name: "Rahul Singh",
          admissionNumber: "1002",
          status: "ABSENT",
          attendanceRecordId: "ffff2222-2222-4222-8222-222222222222",
        },
      ]);
      expect(res.body.sheet.canMark).toBe(false);
      expect(res.body.sheet.summary.PRESENT).toBe(1);
      expect(res.body.sheet.summary.ABSENT).toBe(1);
      expect(res.body.sheet.summary.total).toBe(2);
      expect(JSON.stringify(res.body)).not.toMatch(/mobileNumber|password|otp|refresh/i);
    });

    it("respects historical enrollment windows", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      stubPlacement();
      prisma.enrollment.findMany.mockImplementation(async ({ where }: { where: { classId: string } }) => {
        if (where.classId === CLASS_A) {
          return [enrollmentRow({ endDate: "2026-08-14" })];
        }
        return [
          enrollmentRow({
            id: ENR_B,
            classId: CLASS_B,
            sectionId: SECTION_B,
            startDate: "2026-08-15",
          }),
        ];
      });

      prisma.class.findFirst.mockImplementation(async ({ where }: { where: { id: string } }) =>
        classRow(where.id, "8"),
      );
      prisma.section.findFirst.mockImplementation(async ({ where }: { where: { id: string } }) =>
        where.id === SECTION_A
          ? sectionRow(SECTION_A, CLASS_A, "A")
          : { ...sectionRow(SECTION_B, CLASS_B, "B"), class: { id: CLASS_B, name: "8", status: "ACTIVE" } },
      );

      const first = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-10" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(first.status).toBe(200);
      expect(first.body.sheet.students[0].studentId).toBe(STUDENT_1);
      expect(prisma.enrollment.findMany.mock.calls[0][0].where.startDate).toEqual({ lte: utcDateOnly("2026-08-10") });

      const second = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_B, sectionId: SECTION_B, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(second.status).toBe(200);
      expect(second.body.sheet.section.name).toBe("B");
    });

    it("returns an empty section", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([]);
      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(200);
      expect(res.body.sheet.students).toEqual([]);
      expect(res.body.sheet.summary.total).toBe(0);
    });

    it("rejects an invalid date", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "20-08-2026" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_date");
    });

    it("allows reading a CLOSED academic year", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      stubPlacement({ year: { status: "CLOSED" } });
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow({ status: "LATE" })]);
      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(200);
      expect(res.body.sheet.canMark).toBe(false);
      expect(res.body.sheet.students[0].status).toBe("LATE");
    });
  });

  describe("PUT /api/v1/attendance/sheet", () => {
    function putBody(records = [{ studentId: STUDENT_1, status: "PRESENT" as const }]) {
      return {
        academicYearId: YEAR_A,
        classId: CLASS_A,
        sectionId: SECTION_A,
        date: "2026-08-20",
        schoolId: SCHOOL_B,
        records,
      };
    }

    it("bulk creates daily records with class/section snapshots", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow()]);

      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());

      expect(res.status).toBe(200);
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.attendanceRecord.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          schoolId: SCHOOL_A,
          enrollmentId: ENR_A,
          status: "PRESENT",
          classNameSnap: "8",
          sectionNameSnap: "A",
          markedByUserId: USER,
        }),
      });
      expect(prisma.attendanceRevision.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ fromStatus: null, toStatus: "PRESENT", actorUserId: USER }),
      });
    });

    it("updates existing records and writes a revision", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow({ status: "ABSENT" })]);
      prisma.attendanceRecord.findFirst.mockResolvedValue({
        id: REC_1,
        status: "ABSENT",
        classNameSnap: "8",
        sectionNameSnap: "A",
      });

      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody([{ studentId: STUDENT_1, status: "PRESENT" }]));

      expect(res.status).toBe(200);
      expect(prisma.attendanceRecord.update).toHaveBeenCalledWith({
        where: { id: REC_1 },
        data: { status: "PRESENT", markedByUserId: USER },
      });
      expect(prisma.attendanceRevision.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ fromStatus: "ABSENT", toStatus: "PRESENT" }),
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "attendance.revise",
          metadata: expect.objectContaining({
            studentId: STUDENT_1,
            onDate: "2026-08-20",
            from: "ABSENT",
            to: "PRESENT",
          }),
        }),
      });
      expect(prisma.attendanceRecord.update.mock.calls[0][0].data.classNameSnap).toBeUndefined();
    });

    it("rolls back when a write fails inside the transaction", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow()]);
      prisma.attendanceRecord.create.mockRejectedValue(new Error("disk full"));

      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());

      expect(res.status).toBe(500);
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it("rejects a student who is not enrolled on that date", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow()]);

      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody([{ studentId: STUDENT_2, status: "PRESENT" }]));

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_student");
      expect(prisma.attendanceRecord.create).not.toHaveBeenCalled();
    });

    it("rejects a foreign-school student", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow()]);

      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody([{ studentId: STUDENT_FOREIGN, status: "ABSENT" }]));

      expect(res.status).toBe(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("rejects an invalid status", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody([{ studentId: STUDENT_1, status: "HOLIDAY" as unknown as "PRESENT" }]));
      expect(res.status).toBe(400);
    });

    it("rejects new attendance for a CLOSED academic year", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement({ year: { status: "CLOSED" } });
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_academic_year");
      expect(prisma.attendanceRecord.create).not.toHaveBeenCalled();
    });

    it("rejects an inactive class for new attendance", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement({ klass: classRow(CLASS_A, "8", "INACTIVE") });
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_class");
    });

    it("rejects an inactive section for new attendance", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement({ section: sectionRow(SECTION_A, CLASS_A, "A", "INACTIVE") });
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_section");
    });

    it("ignores a client-supplied schoolId", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow()]);
      await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());
      expect(prisma.academicYear.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
      expect(prisma.attendanceRecord.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
    });

    it("rejects a foreign-school class", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.academicYear.findFirst.mockResolvedValue(yearRow());
      prisma.class.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_class");
    });

    it("rejects a foreign-school section", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.academicYear.findFirst.mockResolvedValue(yearRow());
      prisma.class.findFirst.mockResolvedValue(classRow());
      prisma.section.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send(putBody());
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_section");
    });
  });

  describe("teacher authorization", () => {
    it("allows an assigned teacher", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow()]);
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send({
          academicYearId: YEAR_A,
          classId: CLASS_A,
          sectionId: SECTION_A,
          date: "2026-08-20",
          records: [{ studentId: STUDENT_1, status: "LATE" }],
        });
      expect(res.status).toBe(200);
      expect(prisma.teacherAssignment.findFirst).toHaveBeenCalled();
    });

    it("forbids an unassigned teacher", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.teacherAssignment.findFirst.mockResolvedValue(null);
      prisma.sectionClassTeacher.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("TEACHER")}`);
      expect(res.status).toBe(403);
      expect(prisma.enrollment.findMany).not.toHaveBeenCalled();
    });

    it("rejects a teacher from another school", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER", SCHOOL_B));
      prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID, status: "ACTIVE" });
      prisma.teacherAssignment.findFirst.mockResolvedValue({ id: "asg" });
      prisma.academicYear.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER", SCHOOL_B)}`)
        .send({
          academicYearId: YEAR_A,
          classId: CLASS_A,
          sectionId: SECTION_A,
          date: "2026-08-20",
          records: [{ studentId: STUDENT_1, status: "PRESENT" }],
        });
      expect(res.status).toBe(400);
      expect(prisma.academicYear.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_B);
    });

    it("forbids an inactive teacher from marking", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.teacher.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send({
          academicYearId: YEAR_A,
          classId: CLASS_A,
          sectionId: SECTION_A,
          date: "2026-08-20",
          records: [{ studentId: STUDENT_1, status: "PRESENT" }],
        });
      expect(res.status).toBe(403);
    });
  });

  describe("admin access", () => {
    it("can view school-wide attendance sheets as read-only", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([enrollmentRow({ status: "EXCUSED" })]);
      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(200);
      expect(res.body.sheet.canMark).toBe(false);
      expect(res.body.sheet.students[0].attendanceRecordId).toBe(REC_1);
      expect(prisma.teacherAssignment.findFirst).not.toHaveBeenCalled();
    });

    it("cannot use the normal attendance marking endpoint", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({
          academicYearId: YEAR_A,
          classId: CLASS_A,
          sectionId: SECTION_A,
          date: "2026-08-20",
          records: [{ studentId: STUDENT_1, status: "PRESENT" }],
        });
      expect(res.status).toBe(403);
      expect(prisma.attendanceRecord.create).not.toHaveBeenCalled();
    });

    it("cannot use legacy mark endpoint", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .post("/api/v1/attendance/mark")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({
          academicYearId: YEAR_A,
          sectionId: SECTION_A,
          onDate: "2026-08-20",
          entries: [{ enrollmentId: ENR_A, status: "PRESENT" }],
        });
      expect(res.status).toBe(403);
    });

    it("can perform an administrative correction with a reason", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.attendanceRecord.findFirst.mockResolvedValue({
        id: REC_1,
        schoolId: SCHOOL_A,
        academicYearId: YEAR_A,
        onDate: utcDateOnly("2026-08-20"),
        status: "ABSENT",
        periodId: null,
        enrollment: { sectionId: SECTION_A, academicYearId: YEAR_A, studentId: STUDENT_1 },
      });
      prisma.academicYear.findFirst.mockResolvedValue(yearRow());

      const res = await request(app)
        .post("/api/v1/attendance/admin-correction")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({
          attendanceRecordId: REC_1,
          status: "PRESENT",
          reason: "Parent verified medical leave was incorrect",
          schoolId: SCHOOL_B,
        });

      expect(res.status).toBe(200);
      expect(res.body.attendanceRecord).toMatchObject({
        id: REC_1,
        studentId: STUDENT_1,
        status: "PRESENT",
        onDate: "2026-08-20",
      });
      expect(prisma.attendanceRecord.findFirst.mock.calls[0][0].where).toMatchObject({
        id: REC_1,
        schoolId: SCHOOL_A,
      });
      expect(prisma.attendanceRevision.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          recordId: REC_1,
          fromStatus: "ABSENT",
          toStatus: "PRESENT",
          reason: "Parent verified medical leave was incorrect",
        }),
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: "attendance.admin_correct" }),
      });
    });

    it("rejects administrative correction without a reason", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.attendanceRecord.findFirst.mockResolvedValue({
        id: REC_1,
        schoolId: SCHOOL_A,
        academicYearId: YEAR_A,
        onDate: utcDateOnly("2026-08-20"),
        status: "ABSENT",
        periodId: null,
        enrollment: { sectionId: SECTION_A, academicYearId: YEAR_A, studentId: STUDENT_1 },
      });
      const res = await request(app)
        .post("/api/v1/attendance/admin-correction")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ attendanceRecordId: REC_1, status: "PRESENT", reason: " " });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("invalid_reason");
      expect(prisma.attendanceRecord.update).not.toHaveBeenCalled();
    });

    it("cannot correct attendance from another school", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.attendanceRecord.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .post("/api/v1/attendance/admin-correction")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ attendanceRecordId: REC_1, status: "PRESENT", reason: "Cross-check" });
      expect(res.status).toBe(404);
    });

    it("forbids TEACHER from using admin-correction", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      const res = await request(app)
        .post("/api/v1/attendance/admin-correction")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send({
          attendanceRecordId: REC_1,
          status: "PRESENT",
          reason: "Should not be allowed",
        });
      expect(res.status).toBe(403);
      expect(prisma.attendanceRecord.update).not.toHaveBeenCalled();
    });
  });

  describe("student access", () => {
    it("cannot mark attendance", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .put("/api/v1/attendance/sheet")
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({
          academicYearId: YEAR_A,
          classId: CLASS_A,
          sectionId: SECTION_A,
          date: "2026-08-20",
          records: [{ studentId: STUDENT_1, status: "PRESENT" }],
        });
      expect(res.status).toBe(403);
    });

    it("cannot use admin-correction", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .post("/api/v1/attendance/admin-correction")
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({
          attendanceRecordId: REC_1,
          status: "PRESENT",
          reason: "Should not be allowed",
        });
      expect(res.status).toBe(403);
    });

    it("cannot load another class attendance sheet", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(403);
    });

    it("returns only the authenticated student's records on /attendance/me", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      prisma.student.findFirst.mockResolvedValue({ id: STUDENT_1 });
      prisma.enrollment.findMany.mockResolvedValue([{ id: ENR_A }]);
      prisma.attendanceRecord.findMany.mockResolvedValue([
        {
          id: REC_1,
          onDate: utcDateOnly("2026-08-10"),
          status: "PRESENT",
          classNameSnap: "8",
          sectionNameSnap: "A",
          academicYearId: YEAR_A,
          academicYear: { id: YEAR_A, name: "2026-27" },
        },
      ]);
      const res = await request(app)
        .get("/api/v1/attendance/me")
        .query({ studentId: STUDENT_2 })
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(prisma.student.findFirst.mock.calls[0][0].where).toEqual({
        schoolId: SCHOOL_A,
        userId: USER,
        deletedAt: null,
      });
      expect(res.body.records).toHaveLength(1);
      expect(res.body.records[0]).toMatchObject({
        date: "2026-08-10",
        status: "PRESENT",
        className: "8",
        sectionName: "A",
        academicYearId: YEAR_A,
        academicYearName: "2026-27",
      });
      expect(res.body.summary).toMatchObject({
        total: 1,
        PRESENT: 1,
        percentage: 100,
      });
      expect(prisma.attendanceRecord.findMany.mock.calls[0][0].select.academicYear).toEqual({
        select: { id: true, name: true },
      });
    });

    it("returns academic year name from the attendance record, not current enrollment", async () => {
      const YEAR_OLD = "aaaa2222-2222-4222-8222-222222222222";
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      prisma.student.findFirst.mockResolvedValue({ id: STUDENT_1 });
      // Current + historical enrollments both returned; year must come from the record relation.
      prisma.enrollment.findMany.mockResolvedValue([{ id: ENR_A }, { id: ENR_B }]);
      prisma.attendanceRecord.findMany.mockResolvedValue([
        {
          id: REC_1,
          onDate: utcDateOnly("2025-09-01"),
          status: "ABSENT",
          classNameSnap: "7",
          sectionNameSnap: "B",
          academicYearId: YEAR_OLD,
          academicYear: { id: YEAR_OLD, name: "2025-26" },
        },
      ]);
      const res = await request(app)
        .get("/api/v1/attendance/me")
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(res.body.records[0].academicYearId).toBe(YEAR_OLD);
      expect(res.body.records[0].academicYearName).toBe("2025-26");
      expect(res.body.records[0].className).toBe("7");
      expect(res.body.records[0].sectionName).toBe("B");
    });

    it("returns 401 without a token on /attendance/me", async () => {
      const res = await request(app).get("/api/v1/attendance/me");
      expect(res.status).toBe(401);
    });

    it("scopes /attendance/me to the membership school", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT", SCHOOL_A));
      prisma.student.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .get("/api/v1/attendance/me")
        .set("Authorization", `Bearer ${token("STUDENT", SCHOOL_B)}`);
      expect(res.status).toBe(401);
    });
  });

  describe("historical integrity", () => {
    it("does not rewrite earlier attendance after a later transfer", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      stubPlacement();
      prisma.enrollment.findMany.mockResolvedValue([
        enrollmentRow({
          status: "ABSENT",
          endDate: "2026-08-14",
        }),
      ]);
      prisma.attendanceRecord.findFirst.mockResolvedValue({
        id: REC_1,
        status: "ABSENT",
        classNameSnap: "8",
        sectionNameSnap: "A",
      });

      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-10" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);

      expect(res.status).toBe(200);
      expect(res.body.sheet.students[0].status).toBe("ABSENT");
      expect(res.body.sheet.class.name).toBe("8");
      expect(res.body.sheet.section.name).toBe("A");
      expect(prisma.attendanceRecord.update).not.toHaveBeenCalled();
    });
  });

  describe("security", () => {
    it("rejects a forged school JWT", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
      const res = await request(app)
        .get("/api/v1/attendance/sheet")
        .query({ academicYearId: YEAR_A, classId: CLASS_A, sectionId: SECTION_A, date: "2026-08-20" })
        .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
      expect(res.status).toBe(401);
      expect(prisma.enrollment.findMany).not.toHaveBeenCalled();
    });
  });

  describe("GET /api/v1/attendance/classes", () => {
    it("returns assigned class/section pairs for a teacher", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.teacherAssignment.findMany.mockResolvedValue([
        {
          academicYearId: YEAR_A,
          sectionId: SECTION_A,
          section: { name: "A", class: { id: CLASS_A, name: "8" } },
        },
        {
          academicYearId: YEAR_A,
          sectionId: SECTION_A,
          section: { name: "A", class: { id: CLASS_A, name: "8" } },
        },
      ]);
      const res = await request(app)
        .get("/api/v1/attendance/classes")
        .set("Authorization", `Bearer ${token("TEACHER")}`);
      expect(res.status).toBe(200);
      expect(res.body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(res.body.classes).toEqual([
        {
          academicYearId: YEAR_A,
          classId: CLASS_A,
          className: "8",
          sectionId: SECTION_A,
          sectionName: "A",
        },
      ]);
    });
  });
});
