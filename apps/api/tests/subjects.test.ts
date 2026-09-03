import { Prisma } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  subject: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  teacherAssignment: { update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  examPaper: { deleteMany: vi.fn() },
  enrollment: { update: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const SUBJECT_A = "aaaa1111-1111-4111-8111-111111111111";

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

function subjectRow(overrides: Record<string, unknown> = {}) {
  return {
    id: SUBJECT_A,
    schoolId: SCHOOL_A,
    name: "Mathematics",
    code: "MATH",
    status: "ACTIVE",
    createdAt,
    updatedAt,
    ...overrides,
  };
}

const mapped = {
  id: SUBJECT_A,
  name: "Mathematics",
  code: "MATH",
  status: "ACTIVE",
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
};

describe("subject management", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      throw new Error("unexpected transaction");
    });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.subject.findMany.mockResolvedValue([subjectRow()]);
    prisma.subject.findFirst.mockResolvedValue(subjectRow());
    prisma.subject.create.mockResolvedValue(subjectRow());
    prisma.subject.update.mockResolvedValue(subjectRow({ name: "Maths" }));
  });

  it("allows ADMIN to list school-scoped subjects", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/subjects")
      .query({ schoolId: SCHOOL_B, q: "math", status: "ACTIVE" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.subjects).toEqual([mapped]);
    expect(prisma.subject.findMany.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.subject.findMany.mock.calls[0][0].where.status).toBe("ACTIVE");
    expect(prisma.subject.findMany.mock.calls[0][0].where.OR).toBeTruthy();
  });

  it("filters inactive subjects and includes all statuses when requested", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const inactive = await request(app)
      .get("/api/v1/subjects")
      .query({ status: "INACTIVE" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(inactive.status).toBe(200);
    expect(prisma.subject.findMany.mock.calls[0][0].where.status).toBe("INACTIVE");

    const all = await request(app)
      .get("/api/v1/subjects")
      .query({ status: "ALL" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(all.status).toBe(200);
    expect(prisma.subject.findMany.mock.calls[1][0].where.status).toBeUndefined();
  });

  it("forbids TEACHER from listing and creating subjects", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const list = await request(app)
      .get("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    const create = await request(app)
      .post("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ name: "Mathematics", code: "MATH" });
    expect(list.status).toBe(403);
    expect(create.status).toBe(403);
    expect(prisma.subject.create).not.toHaveBeenCalled();
  });

  it("forbids STUDENT from managing subjects", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const list = await request(app)
      .get("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    const details = await request(app)
      .get(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    const create = await request(app)
      .post("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ name: "Mathematics", code: "MATH" });
    const update = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ name: "Maths" });
    expect(list.status).toBe(403);
    expect(details.status).toBe(403);
    expect(create.status).toBe(403);
    expect(update.status).toBe(403);
  });

  it("allows ADMIN to view a same-school subject", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.subject).toEqual(mapped);
    expect(prisma.subject.findFirst.mock.calls[0][0].where).toEqual({
      id: SUBJECT_A,
      schoolId: SCHOOL_A,
    });
  });

  it("returns 404 for an unknown subject", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get("/api/v1/subjects/99999999-9999-4999-8999-999999999999")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
  });

  it("forbids TEACHER from viewing a subject", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
    expect(prisma.subject.findFirst).not.toHaveBeenCalled();
  });

  it("returns 404 for a subject in another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
  });

  it("creates a subject from membership school and normalizes the code", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "  Mathematics  ", code: " math ", schoolId: SCHOOL_B, status: "INACTIVE" });
    expect(res.status).toBe(201);
    expect(prisma.subject.create.mock.calls[0][0].data).toEqual({
      schoolId: SCHOOL_A,
      name: "Mathematics",
      code: "MATH",
      status: "ACTIVE",
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "subject.created" }) }),
    );
  });

  it("returns 409 for a duplicate code", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .post("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Math", code: "MATH" });
    expect(res.status).toBe(409);
  });

  it("rejects invalid create input", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "M", code: "!!" });
    expect(res.status).toBe(400);
    expect(prisma.subject.create).not.toHaveBeenCalled();
  });

  it("allows ADMIN to update name and code", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.update.mockResolvedValue(subjectRow({ name: "Maths", code: "MAT" }));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Maths", code: "mat", schoolId: SCHOOL_B, status: "INACTIVE", id: "nope" });
    expect(res.status).toBe(200);
    expect(prisma.subject.update.mock.calls[0][0].data).toEqual({ name: "Maths", code: "MAT" });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "subject.updated",
          metadata: { fields: ["name", "code"] },
        }),
      }),
    );
    expect(prisma.teacherAssignment.update).not.toHaveBeenCalled();
  });

  it("does not write an audit entry when update fields are unchanged", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Mathematics", code: "MATH" });
    expect(res.status).toBe(200);
    expect(prisma.subject.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("returns 409 when updating to a duplicate code", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ code: "PHY" });
    expect(res.status).toBe(409);
  });

  it("rejects invalid update input without writing", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ code: "??" });
    expect(res.status).toBe(400);
    expect(prisma.subject.update).not.toHaveBeenCalled();
  });

  it("forbids TEACHER from updating subjects", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ name: "Maths" });
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to deactivate without deleting history", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.update.mockResolvedValue(subjectRow({ status: "INACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(200);
    expect(prisma.subject.update.mock.calls[0][0].data).toEqual({ status: "INACTIVE" });
    expect(prisma.subject.delete).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.deleteMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "subject.deactivated" }),
      }),
    );
  });

  it("reactivates a subject and keeps the same id", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.findFirst.mockResolvedValue(subjectRow({ status: "INACTIVE" }));
    prisma.subject.update.mockResolvedValue(subjectRow({ status: "ACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });
    expect(res.status).toBe(200);
    expect(res.body.subject.id).toBe(SUBJECT_A);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "subject.activated" }),
      }),
    );
  });

  it("is idempotent when the status is already set", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.subject.findFirst.mockResolvedValue(subjectRow({ status: "INACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(200);
    expect(prisma.subject.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("forbids STUDENT from changing subject status", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .patch(`/api/v1/subjects/${SUBJECT_A}/status`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(403);
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/subjects")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.subject.findMany).not.toHaveBeenCalled();
  });
});
