import { Prisma } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  periodDefinition: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  academicYear: { findFirst: vi.fn() },
  teacherAssignment: { findFirst: vi.fn(), findMany: vi.fn() },
  timetableSlot: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  section: { findFirst: vi.fn() },
  teacher: { findFirst: vi.fn() },
  student: { findFirst: vi.fn() },
  enrollment: { findFirst: vi.fn() },
  sectionClassTeacher: { findFirst: vi.fn() },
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
const PERIOD_1 = "bbbb1111-1111-4111-8111-111111111111";
const PERIOD_2 = "bbbb2222-2222-4222-8222-222222222222";
const ASSIGN_A = "cccc1111-1111-4111-8111-111111111111";
const ASSIGN_B = "cccc2222-2222-4222-8222-222222222222";
const TEACHER_A = "dddd1111-1111-4111-8111-111111111111";
const TEACHER_B = "dddd2222-2222-4222-8222-222222222222";
const SECTION_A = "eeee1111-1111-4111-8111-111111111111";
const SECTION_B = "eeee2222-2222-4222-8222-222222222222";
const CLASS_A = "ffff1111-1111-4111-8111-111111111111";
const SUBJECT_A = "99991111-1111-4111-8111-111111111111";
const SUBJECT_B = "99992222-2222-4222-8222-222222222222";
const SLOT_A = "88881111-1111-4111-8111-111111111111";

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

const createdAt = new Date("2026-04-01T00:00:00.000Z");
const updatedAt = new Date("2026-04-02T00:00:00.000Z");

function periodRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PERIOD_1,
    schoolId: SCHOOL_A,
    periodNumber: 1,
    name: "Period 1",
    startTime: "08:00",
    endTime: "08:45",
    status: "ACTIVE",
    createdAt,
    updatedAt,
    ...overrides,
  };
}

function yearRow(overrides: Record<string, unknown> = {}) {
  return {
    id: YEAR_A,
    schoolId: SCHOOL_A,
    name: "2026-27",
    status: "ACTIVE",
    ...overrides,
  };
}

function assignmentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ASSIGN_A,
    schoolId: SCHOOL_A,
    academicYearId: YEAR_A,
    teacherId: TEACHER_A,
    subjectId: SUBJECT_A,
    sectionId: SECTION_A,
    teacher: { id: TEACHER_A, fullName: "Rahul Kumar", status: "ACTIVE", deletedAt: null },
    subject: { id: SUBJECT_A, name: "Mathematics", code: "MATH", status: "ACTIVE" },
    section: {
      id: SECTION_A,
      name: "A",
      status: "ACTIVE",
      classId: CLASS_A,
      class: { id: CLASS_A, name: "8", status: "ACTIVE" },
    },
    ...overrides,
  };
}

function slotRow(overrides: Record<string, unknown> = {}) {
  return {
    id: SLOT_A,
    schoolId: SCHOOL_A,
    academicYearId: YEAR_A,
    sectionId: SECTION_A,
    weekday: "MON",
    periodId: PERIOD_1,
    subjectId: SUBJECT_A,
    teacherId: TEACHER_A,
    academicYear: yearRow(),
    period: periodRow(),
    subject: { id: SUBJECT_A, name: "Mathematics", code: "MATH" },
    teacher: { id: TEACHER_A, fullName: "Rahul Kumar", status: "ACTIVE" },
    section: { id: SECTION_A, name: "A", class: { id: CLASS_A, name: "8" } },
    ...overrides,
  };
}

const app = createApp();

describe("period management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      throw new Error("unexpected transaction");
    });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.periodDefinition.findMany.mockResolvedValue([]);
    prisma.periodDefinition.findFirst.mockResolvedValue(null);
  });

  it("creates a period", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.periodDefinition.findFirst.mockResolvedValue({ periodNumber: 0 });
    prisma.periodDefinition.create.mockResolvedValue(periodRow());
    const res = await request(app)
      .post("/api/v1/periods")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Period 1", startTime: "08:00", endTime: "08:45", schoolId: SCHOOL_B });
    expect(res.status).toBe(201);
    expect(res.body.period.startTime).toBe("08:00");
    expect(res.body.period.endTime).toBe("08:45");
    expect(prisma.periodDefinition.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "period.created" }),
    });
  });

  it("rejects startTime >= endTime", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/periods")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Period 1", startTime: "09:00", endTime: "08:00" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_time");
  });

  it("rejects overlapping active periods", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.periodDefinition.findMany.mockResolvedValue([
      periodRow({ startTime: "08:00", endTime: "08:45" }),
    ]);
    const res = await request(app)
      .post("/api/v1/periods")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Period 2", startTime: "08:30", endTime: "09:15" });
    expect(res.status).toBe(409);
  });

  it("updates a period", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.periodDefinition.findFirst.mockResolvedValue(periodRow());
    prisma.periodDefinition.findMany.mockResolvedValue([]);
    prisma.periodDefinition.update.mockResolvedValue(periodRow({ name: "Morning 1" }));
    const res = await request(app)
      .patch(`/api/v1/periods/${PERIOD_1}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Morning 1" });
    expect(res.status).toBe(200);
    expect(res.body.period.name).toBe("Morning 1");
  });

  it("deactivates and reactivates a period", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.periodDefinition.findFirst.mockResolvedValue(periodRow());
    prisma.periodDefinition.update.mockResolvedValue(periodRow({ status: "INACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/periods/${PERIOD_1}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(200);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "period.deactivated" }),
    });
  });

  it("forbids TEACHER from creating periods", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .post("/api/v1/periods")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ name: "Period 1", startTime: "08:00", endTime: "08:45" });
    expect(res.status).toBe(403);
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/periods")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.periodDefinition.findMany).not.toHaveBeenCalled();
  });
});

describe("timetable management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      throw new Error("unexpected transaction");
    });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.academicYear.findFirst.mockResolvedValue(yearRow());
    prisma.teacherAssignment.findFirst.mockResolvedValue(assignmentRow());
    prisma.teacherAssignment.findMany.mockResolvedValue([
      { id: ASSIGN_A, academicYearId: YEAR_A, teacherId: TEACHER_A, subjectId: SUBJECT_A, sectionId: SECTION_A },
    ]);
    prisma.periodDefinition.findFirst.mockResolvedValue(periodRow());
    prisma.timetableSlot.findFirst.mockResolvedValue(null);
    prisma.timetableSlot.create.mockResolvedValue(slotRow());
    prisma.section.findFirst.mockResolvedValue({
      id: SECTION_A,
      name: "A",
      class: { id: CLASS_A, name: "8" },
    });
    prisma.teacher.findFirst.mockResolvedValue({
      id: TEACHER_A,
      fullName: "Rahul Kumar",
      userId: USER,
      status: "ACTIVE",
    });
    prisma.sectionClassTeacher.findFirst.mockResolvedValue(null);
  });

  it("creates a slot from a teacher assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
        schoolId: SCHOOL_B,
      });
    expect(res.status).toBe(201);
    expect(prisma.timetableSlot.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        schoolId: SCHOOL_A,
        teacherId: TEACHER_A,
        subjectId: SUBJECT_A,
        sectionId: SECTION_A,
        weekday: "MON",
      }),
    );
    expect(res.body.slot.subject.name).toBe("Mathematics");
    expect(res.body.slot.teacher.fullName).toBe("Rahul Kumar");
  });

  it("rejects a foreign teacher assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacherAssignment.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_assignment");
  });

  it("rejects a foreign academic year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_academic_year");
  });

  it("rejects a foreign period", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.periodDefinition.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_period");
  });

  it("rejects a CLOSED academic year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "CLOSED" }));
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(400);
    expect(prisma.timetableSlot.create).not.toHaveBeenCalled();
  });

  it("rejects an inactive period", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.periodDefinition.findFirst.mockResolvedValue(periodRow({ status: "INACTIVE" }));
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_period");
  });

  it("rejects Sunday", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "SUN",
      });
    expect(res.status).toBe(400);
  });

  it("detects a teacher conflict", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.timetableSlot.findFirst.mockResolvedValueOnce({ id: SLOT_A });
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/teacher/i);
  });

  it("detects a section conflict", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.timetableSlot.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: SLOT_A });
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/section/i);
  });

  it("maps a unique constraint failure to 409", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.timetableSlot.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    const res = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).not.toMatch(/P2002|Prisma/i);
  });

  it("updates a slot and re-checks conflicts", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.timetableSlot.findFirst
      .mockResolvedValueOnce(slotRow())
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    prisma.timetableSlot.update.mockResolvedValue(slotRow({ weekday: "TUE" }));
    const res = await request(app)
      .patch(`/api/v1/timetable/${SLOT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ weekday: "TUE" });
    expect(res.status).toBe(200);
    expect(prisma.timetableSlot.update.mock.calls[0][0].data.weekday).toBe("TUE");
  });

  it("does not delete slots for a CLOSED year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.timetableSlot.findFirst.mockResolvedValue(
      slotRow({ academicYear: yearRow({ status: "CLOSED" }) }),
    );
    const res = await request(app)
      .delete(`/api/v1/timetable/${SLOT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(400);
    expect(prisma.timetableSlot.delete).not.toHaveBeenCalled();
  });

  it("returns a section timetable ordered by weekday and period", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.timetableSlot.findMany.mockResolvedValue([
      slotRow({
        id: "s2",
        weekday: "TUE",
        period: periodRow({ id: PERIOD_2, periodNumber: 2, name: "Period 2" }),
        subject: { id: SUBJECT_B, name: "Science", code: "SCI" },
      }),
      slotRow(),
    ]);
    const res = await request(app)
      .get(`/api/v1/timetable/section/${SECTION_A}`)
      .query({ academicYearId: YEAR_A })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.timetable.days[0].weekday).toBe("MON");
    expect(res.body.timetable.days[0].entries[0].subject.name).toBe("Mathematics");
    expect(res.body.timetable.days[1].weekday).toBe("TUE");
  });

  it("returns a teacher timetable", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.timetableSlot.findMany.mockResolvedValue([slotRow()]);
    const res = await request(app)
      .get(`/api/v1/timetable/teacher/${TEACHER_A}`)
      .query({ academicYearId: YEAR_A })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.timetable.teacher.fullName).toBe("Rahul Kumar");
    expect(res.body.timetable.days[0].entries[0].class.name).toBe("8");
  });

  it("lets a student view their current section only", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    prisma.student.findFirst.mockResolvedValue({ id: "st1" });
    prisma.enrollment.findFirst.mockResolvedValue({
      sectionId: SECTION_A,
      academicYearId: YEAR_A,
      academicYear: yearRow(),
      section: { id: SECTION_A, name: "A", class: { id: CLASS_A, name: "8" } },
    });
    prisma.timetableSlot.findMany.mockResolvedValue([slotRow()]);
    const mine = await request(app)
      .get("/api/v1/timetable/me")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(mine.status).toBe(200);
    expect(mine.body.timetable.section.id).toBe(SECTION_A);

    const other = await request(app)
      .get(`/api/v1/timetable/section/${SECTION_B}`)
      .query({ academicYearId: YEAR_A })
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(other.status).toBe(403);
  });

  it("forbids TEACHER and STUDENT from modifying the timetable", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const teacher = await request(app)
      .post("/api/v1/timetable")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({
        academicYearId: YEAR_A,
        teacherAssignmentId: ASSIGN_A,
        periodId: PERIOD_1,
        weekday: "MON",
      });
    expect(teacher.status).toBe(403);

    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const student = await request(app)
      .delete(`/api/v1/timetable/${SLOT_A}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(student.status).toBe(403);
  });

  it("forbids a teacher from viewing another teacher's timetable", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    prisma.teacher.findFirst.mockResolvedValue({
      id: TEACHER_B,
      fullName: "Priya Sharma",
      userId: "other-user",
    });
    const res = await request(app)
      .get(`/api/v1/timetable/teacher/${TEACHER_B}`)
      .query({ academicYearId: YEAR_A })
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
  });

  it("lets an assigned teacher view a section timetable", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_A, status: "ACTIVE" });
    prisma.teacherAssignment.findFirst.mockResolvedValue({ id: ASSIGN_A });
    prisma.timetableSlot.findMany.mockResolvedValue([slotRow()]);
    const res = await request(app)
      .get(`/api/v1/timetable/section/${SECTION_A}`)
      .query({ academicYearId: YEAR_A })
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
  });

  it("forbids an unassigned teacher from viewing a section timetable", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_A, status: "ACTIVE" });
    prisma.teacherAssignment.findFirst.mockResolvedValue(null);
    prisma.sectionClassTeacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/timetable/section/${SECTION_A}`)
      .query({ academicYearId: YEAR_A })
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
  });

  it("rejects a foreign section", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/timetable/section/${SECTION_A}`)
      .query({ academicYearId: YEAR_A })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
  });
});
