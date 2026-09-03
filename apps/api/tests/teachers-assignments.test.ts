import { Prisma } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), findFirst: vi.fn() },
  teacher: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  academicYear: { findFirst: vi.fn() },
  class: { findFirst: vi.fn() },
  section: { findFirst: vi.fn() },
  subject: { findFirst: vi.fn() },
  teacherAssignment: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
    update: vi.fn(),
  },
  studentEnrollment: { create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
  user: { update: vi.fn(), create: vi.fn() },
  fileObject: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const TEACHER_ID = "55555555-5555-4555-8555-555555555555";
const TEACHER_USER = "66666666-6666-4666-8666-666666666666";
const YEAR_A = "aaaa1111-1111-4111-8111-111111111111";
const CLASS_A = "eeee1111-1111-4111-8111-111111111111";
const CLASS_B = "eeee2222-2222-4222-8222-222222222222";
const SECTION_A = "bbbb1111-1111-4111-8111-111111111111";
const SUBJECT_A = "cccc1111-1111-4111-8111-111111111111";
const ASSIGNMENT_ID = "dddd1111-1111-4111-8111-111111111111";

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

const mappedAssignment = {
  id: ASSIGNMENT_ID,
  academicYear: { id: YEAR_A, name: "2026-27", status: "ACTIVE" },
  subject: { id: SUBJECT_A, name: "Mathematics", code: "MATH" },
  class: { id: CLASS_A, name: "Grade 10" },
  section: { id: SECTION_A, name: "A" },
};

const teacherRow = {
  id: TEACHER_ID,
  fullName: "Priya Sharma",
  employeeNumber: "T-202",
  dateOfBirth: null,
  gender: null,
  profileFileId: null,
  createdAt: new Date("2026-04-01"),
  user: {
    id: TEACHER_USER,
    mobileNumber: "+919876543210",
    status: "ACTIVE",
  },
  assignments: [
    {
      id: ASSIGNMENT_ID,
      academicYear: { id: YEAR_A, name: "2026-27", status: "ACTIVE" },
      subject: { id: SUBJECT_A, name: "Mathematics", code: "MATH" },
      section: {
        id: SECTION_A,
        name: "A",
        class: { id: CLASS_A, name: "Grade 10" },
      },
    },
  ],
};

const body = {
  academicYearId: YEAR_A,
  classId: CLASS_A,
  sectionId: SECTION_A,
  subjectId: SUBJECT_A,
};

function mockLookups(overrides?: {
  teacher?: unknown;
  year?: unknown;
  klass?: unknown;
  section?: unknown;
  subject?: unknown;
}) {
  prisma.teacher.findFirst.mockResolvedValue(
    overrides && "teacher" in overrides
      ? overrides.teacher
      : { id: TEACHER_ID, userId: TEACHER_USER, user: { status: "ACTIVE" } },
  );
  prisma.academicYear.findFirst.mockResolvedValue(
    overrides && "year" in overrides
      ? overrides.year
      : { id: YEAR_A, schoolId: SCHOOL_A, name: "2026-27", status: "ACTIVE" },
  );
  prisma.class.findFirst.mockResolvedValue(
    overrides && "klass" in overrides
      ? overrides.klass
      : { id: CLASS_A, schoolId: SCHOOL_A, status: "ACTIVE" },
  );
  prisma.section.findFirst.mockResolvedValue(
    overrides && "section" in overrides
      ? overrides.section
      : { id: SECTION_A, schoolId: SCHOOL_A, classId: CLASS_A, status: "ACTIVE" },
  );
  prisma.subject.findFirst.mockResolvedValue(
    overrides && "subject" in overrides
      ? overrides.subject
      : { id: SUBJECT_A, schoolId: SCHOOL_A, status: "ACTIVE" },
  );
}

describe("teacher teaching assignments", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      throw new Error("unexpected transaction");
    });
    mockLookups();
    prisma.schoolMembership.findFirst.mockResolvedValue({
      id: "teacher-membership",
      userId: TEACHER_USER,
      role: "TEACHER",
    });
    prisma.teacherAssignment.create.mockResolvedValue({ id: ASSIGNMENT_ID });
    prisma.teacherAssignment.findUnique.mockResolvedValue(null);
    prisma.teacherAssignment.findFirst.mockResolvedValue({
      id: ASSIGNMENT_ID,
      academicYear: { id: YEAR_A, status: "ACTIVE" },
      subject: { id: SUBJECT_A },
      section: { id: SECTION_A, classId: CLASS_A },
    });
    prisma.teacherAssignment.delete.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  it("allows ADMIN to create an assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({ id: TEACHER_ID, userId: TEACHER_USER, user: { status: "ACTIVE" } })
      .mockResolvedValueOnce(teacherRow);
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...body, schoolId: SCHOOL_B, teacherId: TEACHER_ID });
    expect(res.status).toBe(201);
    expect(prisma.teacherAssignment.create.mock.calls[0][0].data).toEqual({
      schoolId: SCHOOL_A,
      teacherId: TEACHER_ID,
      academicYearId: YEAR_A,
      sectionId: SECTION_A,
      subjectId: SUBJECT_A,
    });
    expect(prisma.academicYear.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.class.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(res.body.teacher.assignments).toEqual([mappedAssignment]);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "teacher.assignment.created",
          entityType: "TeacherAssignment",
          entityId: ASSIGNMENT_ID,
          metadata: {
            teacherId: TEACHER_ID,
            academicYearId: YEAR_A,
            subjectId: SUBJECT_A,
            classId: CLASS_A,
            sectionId: SECTION_A,
          },
        }),
      }),
    );
    expect(prisma.studentEnrollment.create).not.toHaveBeenCalled();
    expect(prisma.studentEnrollment.update).not.toHaveBeenCalled();
    expect(prisma.teacher.update).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("forbids TEACHER from creating an assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send(body);
    expect(res.status).toBe(403);
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });

  it("forbids STUDENT from creating an assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send(body);
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to list assignments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(teacherRow);
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.assignments).toEqual([mappedAssignment]);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
  });

  it("forbids TEACHER from listing assignments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
  });

  it("rejects a teacher from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(404);
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });

  it("rejects a subject from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({ subject: null });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_subject");
    expect(prisma.subject.findFirst.mock.calls[0][0].where).toEqual({
      id: SUBJECT_A,
      schoolId: SCHOOL_A,
    });
  });

  it("rejects a class from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({ klass: null });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_class");
  });

  it("rejects a section from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({ section: null });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_section");
  });

  it("rejects an academic year from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({ year: null });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_academic_year");
  });

  it("rejects a section that belongs to another class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({
      section: { id: SECTION_A, schoolId: SCHOOL_A, classId: CLASS_B, status: "ACTIVE" },
    });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_section");
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });

  it("rejects assignment for an inactive teacher", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({ teacher: { id: TEACHER_ID, userId: TEACHER_USER, user: { status: "INACTIVE" } } });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("inactive_teacher");
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a deleted teacher", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(404);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where).toEqual({
      id: TEACHER_ID,
      schoolId: SCHOOL_A,
      deletedAt: null,
    });
  });

  it("rejects an inactive subject", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({
      subject: { id: SUBJECT_A, schoolId: SCHOOL_A, status: "INACTIVE" },
    });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_subject");
  });

  it("rejects an inactive class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({ klass: { id: CLASS_A, schoolId: SCHOOL_A, status: "INACTIVE" } });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_class");
  });

  it("rejects an inactive section", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({
      section: { id: SECTION_A, schoolId: SCHOOL_A, classId: CLASS_A, status: "INACTIVE" },
    });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_section");
  });

  it("rejects a new assignment for a closed academic year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockLookups({
      year: { id: YEAR_A, schoolId: SCHOOL_A, name: "2025-26", status: "CLOSED" },
    });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_academic_year");
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });

  it("returns 409 for a duplicate assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacherAssignment.findUnique.mockResolvedValue({ id: ASSIGNMENT_ID });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe(
      "Teacher is already assigned to this subject and class/section.",
    );
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });

  it("maps a unique-constraint race to 409", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacherAssignment.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe(
      "Teacher is already assigned to this subject and class/section.",
    );
    expect(JSON.stringify(res.body)).not.toMatch(/P2002|Prisma/i);
  });

  it("rolls back the assignment when audit write fails", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.auditLog.create.mockRejectedValue(new Error("audit down"));
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg !== "function") throw new Error("unexpected transaction");
      try {
        return await (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
      } catch (e) {
        prisma.teacherAssignment.delete.mockResolvedValue({});
        throw e;
      }
    });
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(500);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.studentEnrollment.create).not.toHaveBeenCalled();
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("ignores client schoolId and uses the admin membership school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({ id: TEACHER_ID, userId: TEACHER_USER, user: { status: "ACTIVE" } })
      .mockResolvedValueOnce(teacherRow);
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...body, schoolId: SCHOOL_B });
    expect(res.status).toBe(201);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.teacherAssignment.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
  });

  it("does not let an admin use a teacher id from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_B));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send(body);
    expect(res.status).toBe(404);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where).toEqual({
      id: TEACHER_ID,
      schoolId: SCHOOL_B,
      deletedAt: null,
    });
  });

  it("allows ADMIN to remove an assignment for an open year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({ id: TEACHER_ID })
      .mockResolvedValueOnce({ ...teacherRow, assignments: [] });
    const res = await request(app)
      .delete(`/api/v1/teachers/${TEACHER_ID}/assignments/${ASSIGNMENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(prisma.teacherAssignment.delete).toHaveBeenCalledWith({ where: { id: ASSIGNMENT_ID } });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "teacher.assignment.removed" }),
      }),
    );
    expect(prisma.teacher.update).not.toHaveBeenCalled();
    expect(prisma.studentEnrollment.update).not.toHaveBeenCalled();
  });

  it("preserves historical assignments for a closed academic year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const historical = {
      ...teacherRow,
      assignments: [
        {
          ...teacherRow.assignments[0],
          academicYear: { id: YEAR_A, name: "2025-26", status: "CLOSED" },
        },
      ],
    };
    prisma.teacher.findFirst.mockResolvedValue(historical);
    const list = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(list.status).toBe(200);
    expect(list.body.assignments[0].academicYear.status).toBe("CLOSED");

    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID });
    prisma.teacherAssignment.findFirst.mockResolvedValue({
      id: ASSIGNMENT_ID,
      academicYear: { id: YEAR_A, status: "CLOSED" },
      subject: { id: SUBJECT_A },
      section: { id: SECTION_A, classId: CLASS_A },
    });
    const del = await request(app)
      .delete(`/api/v1/teachers/${TEACHER_ID}/assignments/${ASSIGNMENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(del.status).toBe(400);
    expect(del.body.error.code).toBe("historical_assignment");
    expect(prisma.teacherAssignment.delete).not.toHaveBeenCalled();
  });

  it("forbids TEACHER from removing an assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .delete(`/api/v1/teachers/${TEACHER_ID}/assignments/${ASSIGNMENT_ID}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
    expect(prisma.teacherAssignment.delete).not.toHaveBeenCalled();
  });

  it("forbids STUDENT from removing an assignment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .delete(`/api/v1/teachers/${TEACHER_ID}/assignments/${ASSIGNMENT_ID}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
    expect(prisma.teacherAssignment.delete).not.toHaveBeenCalled();
  });

  it("returns 404 when removing an assignment that is already gone", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID });
    prisma.teacherAssignment.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .delete(`/api/v1/teachers/${TEACHER_ID}/assignments/${ASSIGNMENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
    expect(prisma.teacherAssignment.delete).not.toHaveBeenCalled();
  });

  it("lists assignments ordered with the active year first", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({
      ...teacherRow,
      assignments: [
        {
          id: "dddd2222-2222-4222-8222-222222222222",
          academicYear: { id: YEAR_A, name: "2025-26", status: "CLOSED" },
          subject: { id: SUBJECT_A, name: "Science", code: "SCI" },
          section: {
            id: SECTION_A,
            name: "B",
            class: { id: CLASS_A, name: "Grade 9" },
          },
        },
        teacherRow.assignments[0],
      ],
    });
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.assignments.map((row: { academicYear: { status: string } }) => row.academicYear.status)).toEqual([
      "ACTIVE",
      "CLOSED",
    ]);
    expect(res.body.assignments[0]).toMatchObject(mappedAssignment);
  });

  it("creates an assignment through POST /teacher-assignments using the shared service", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({ id: TEACHER_ID, userId: TEACHER_USER, user: { status: "ACTIVE" } })
      .mockResolvedValueOnce(teacherRow);
    const res = await request(app)
      .post("/api/v1/teacher-assignments")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...body, teacherId: TEACHER_ID, schoolId: SCHOOL_B });
    expect(res.status).toBe(201);
    expect(res.body.assignment).toEqual(mappedAssignment);
    expect(prisma.teacherAssignment.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
  });

  it("forbids TEACHER and STUDENT from POST /teacher-assignments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const teacherRes = await request(app)
      .post("/api/v1/teacher-assignments")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ ...body, teacherId: TEACHER_ID });
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const studentRes = await request(app)
      .post("/api/v1/teacher-assignments")
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ ...body, teacherId: TEACHER_ID });
    expect(teacherRes.status).toBe(403);
    expect(studentRes.status).toBe(403);
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });

  it("rejects a forged school JWT on POST /teacher-assignments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .post("/api/v1/teacher-assignments")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ ...body, teacherId: TEACHER_ID });
    expect(res.status).toBe(401);
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });

  it("rejects assignment when the teacher has no TEACHER membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.schoolMembership.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/teachers/${TEACHER_ID}/assignments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_teacher");
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
  });
});
