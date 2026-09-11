import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";
import { utcDateOnly } from "../src/lib/dates.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  teacher: { findFirst: vi.fn() },
  teacherAssignment: { findMany: vi.fn() },
  sectionClassTeacher: { findMany: vi.fn() },
  attendanceRevision: { findMany: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const ACTOR_B = "33333333-3333-4333-8333-333333333334";
const MID = "44444444-4444-4444-4444-444444444444";
const YEAR_A = "aaaa1111-1111-4111-8111-111111111111";
const SECTION_A = "cccc1111-1111-4111-8111-111111111111";
const SECTION_B = "cccc2222-2222-4222-8222-222222222222";
const STUDENT_1 = "dddd1111-1111-4111-8111-111111111111";
const REC_1 = "ffff1111-1111-4111-8111-111111111111";
const REC_2 = "ffff2222-2222-4222-8222-222222222222";
const REV_1 = "77777777-1111-4111-8111-111111111111";
const REV_2 = "77777777-2222-4222-8222-222222222222";
const REV_3 = "77777777-3333-4333-8333-333333333333";
const TEACHER_ID = "99999999-9999-4999-8999-999999999999";

const app = createApp();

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

function revisionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REV_1,
    recordId: REC_1,
    fromStatus: "PRESENT",
    toStatus: "ABSENT",
    actorUserId: USER,
    reason: "Correction",
    createdAt: new Date("2026-08-21T10:00:00.000Z"),
    actor: {
      id: USER,
      mobileNumber: "+919876543210",
      teacherProfiles: [{ fullName: "Rahul Kumar" }],
    },
    record: {
      id: REC_1,
      onDate: utcDateOnly("2026-08-20"),
      classNameSnap: "8",
      sectionNameSnap: "A",
      academicYearId: YEAR_A,
      enrollment: {
        sectionId: SECTION_A,
        student: {
          id: STUDENT_1,
          fullName: "Asha Patel",
          admissionNumber: "ADM-1",
        },
      },
    },
    ...overrides,
  };
}

describe("GET /api/v1/attendance/revisions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID });
    prisma.teacherAssignment.findMany.mockResolvedValue([
      { academicYearId: YEAR_A, sectionId: SECTION_A },
    ]);
    prisma.sectionClassTeacher.findMany.mockResolvedValue([]);
    prisma.attendanceRevision.findMany.mockResolvedValue([revisionRow()]);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/v1/attendance/revisions");
    expect(res.status).toBe(401);
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to list revisions scoped to membership school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .set("Authorization", `Bearer ${token("ADMIN")}`);

    expect(res.status).toBe(200);
    expect(res.body.revisions).toHaveLength(1);
    expect(res.body.revisions[0]).toMatchObject({
      id: REV_1,
      attendanceRecordId: REC_1,
      date: "2026-08-20",
      fromStatus: "PRESENT",
      toStatus: "ABSENT",
      reason: "Correction",
      className: "8",
      sectionName: "A",
      sectionId: SECTION_A,
      academicYearId: YEAR_A,
      student: {
        id: STUDENT_1,
        fullName: "Asha Patel",
        admissionNumber: "ADM-1",
      },
      actor: {
        userId: USER,
        fullName: "Rahul Kumar",
        mobileLast4: "3210",
      },
    });
    expect(res.body.revisions[0].createdAt).toBe("2026-08-21T10:00:00.000Z");
    expect(prisma.attendanceRevision.findMany.mock.calls[0][0].where.record.schoolId).toBe(
      SCHOOL_A,
    );
    expect(prisma.attendanceRevision.findMany.mock.calls[0][0].orderBy).toEqual([
      { createdAt: "desc" },
      { id: "desc" },
    ]);
  });

  it("filters by studentId, sectionId, actorUserId, dates, and attendanceRecordId", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .query({
        studentId: STUDENT_1,
        sectionId: SECTION_A,
        actorUserId: ACTOR_B,
        attendanceRecordId: REC_1,
        fromDate: "2026-08-01",
        toDate: "2026-08-31",
      })
      .set("Authorization", `Bearer ${token("ADMIN")}`);

    expect(res.status).toBe(200);
    const where = prisma.attendanceRevision.findMany.mock.calls[0][0].where;
    expect(where.actorUserId).toBe(ACTOR_B);
    expect(where.record.id).toBe(REC_1);
    expect(where.record.enrollment).toMatchObject({
      schoolId: SCHOOL_A,
      studentId: STUDENT_1,
      sectionId: SECTION_A,
    });
    expect(where.record.onDate.gte.toISOString()).toBe("2026-08-01T00:00:00.000Z");
    expect(where.record.onDate.lte.toISOString()).toBe("2026-08-31T00:00:00.000Z");
  });

  it("paginates with cursor and returns nextCursor", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.attendanceRevision.findMany.mockResolvedValue([
      revisionRow({ id: REV_1 }),
      revisionRow({
        id: REV_2,
        recordId: REC_2,
        createdAt: new Date("2026-08-20T10:00:00.000Z"),
      }),
      revisionRow({ id: REV_3, createdAt: new Date("2026-08-19T10:00:00.000Z") }),
    ]);

    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .query({ take: 2 })
      .set("Authorization", `Bearer ${token("ADMIN")}`);

    expect(res.status).toBe(200);
    expect(res.body.revisions).toHaveLength(2);
    expect(res.body.nextCursor).toBe(REV_2);
    expect(prisma.attendanceRevision.findMany.mock.calls[0][0].take).toBe(3);
  });

  it("passes cursor into findMany for the next page", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.attendanceRevision.findMany.mockResolvedValue([revisionRow({ id: REV_3 })]);

    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .query({ cursor: REV_2, take: 30 })
      .set("Authorization", `Bearer ${token("ADMIN")}`);

    expect(res.status).toBe(200);
    expect(prisma.attendanceRevision.findMany.mock.calls[0][0]).toMatchObject({
      cursor: { id: REV_2 },
      skip: 1,
    });
    expect(res.body.nextCursor).toBeNull();
  });

  it("returns empty list for unknown attendance record in-school (no leak)", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.attendanceRevision.findMany.mockResolvedValue([]);
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .query({ attendanceRecordId: REC_2 })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.revisions).toEqual([]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("allows an authorized TEACHER for their assigned section", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .set("Authorization", `Bearer ${token("TEACHER")}`);

    expect(res.status).toBe(200);
    expect(res.body.revisions).toHaveLength(1);
    const where = prisma.attendanceRevision.findMany.mock.calls[0][0].where;
    expect(where.record.schoolId).toBe(SCHOOL_A);
    expect(where.record.OR).toEqual([
      {
        academicYearId: YEAR_A,
        enrollment: { sectionId: SECTION_A, schoolId: SCHOOL_A },
      },
    ]);
  });

  it("forbids a TEACHER from filtering to an unauthorized section", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .query({ sectionId: SECTION_B })
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
    expect(prisma.attendanceRevision.findMany).not.toHaveBeenCalled();
  });

  it("returns empty revisions when TEACHER has no assignments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    prisma.teacherAssignment.findMany.mockResolvedValue([]);
    prisma.sectionClassTeacher.findMany.mockResolvedValue([]);
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
    expect(res.body.revisions).toEqual([]);
    expect(prisma.attendanceRevision.findMany).not.toHaveBeenCalled();
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
  });

  it("scopes ADMIN queries to school A and never uses client schoolId", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .get("/api/v1/attendance/revisions")
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(prisma.attendanceRevision.findMany.mock.calls[0][0].where.record.schoolId).toBe(
      SCHOOL_A,
    );
  });

  it("returns null actor fullName for non-teacher actors", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.attendanceRevision.findMany.mockResolvedValue([
      revisionRow({
        actor: {
          id: ACTOR_B,
          mobileNumber: "+919999999999",
          teacherProfiles: [],
        },
      }),
    ]);
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.revisions[0].actor).toEqual({
      userId: ACTOR_B,
      fullName: null,
      mobileLast4: "9999",
    });
  });

  it("rejects an invalid fromDate", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/attendance/revisions")
      .query({ fromDate: "20-08-2026" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(400);
  });
});
