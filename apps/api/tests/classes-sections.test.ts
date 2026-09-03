import { Prisma } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  class: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  section: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  enrollment: { update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  teacherAssignment: { update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  student: { update: vi.fn() },
  teacher: { update: vi.fn() },
  user: { update: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const CLASS_A = "aaaa1111-1111-4111-8111-111111111111";
const CLASS_B = "bbbb1111-1111-4111-8111-111111111111";
const SECTION_A = "cccc1111-1111-4111-8111-111111111111";
const SECTION_B = "dddd1111-1111-4111-8111-111111111111";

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

const classRow = {
  id: CLASS_A,
  name: "10",
  status: "ACTIVE",
  sections: [{ id: SECTION_A, name: "A", status: "ACTIVE" }],
};

describe("class and section management", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      throw new Error("unexpected transaction");
    });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.class.findMany.mockResolvedValue([classRow]);
    prisma.class.findFirst.mockResolvedValue({
      id: CLASS_A,
      schoolId: SCHOOL_A,
      name: "10",
      status: "ACTIVE",
      sections: classRow.sections,
    });
    prisma.class.create.mockResolvedValue({ id: CLASS_A, name: "10", status: "ACTIVE" });
    prisma.class.update.mockResolvedValue({
      id: CLASS_A,
      name: "10",
      status: "ACTIVE",
      sections: classRow.sections,
    });
    prisma.section.findMany.mockResolvedValue([
      { id: SECTION_A, name: "A", status: "ACTIVE", classId: CLASS_A },
    ]);
    prisma.section.findFirst.mockResolvedValue({
      id: SECTION_A,
      name: "A",
      status: "ACTIVE",
      classId: CLASS_A,
      class: { name: "10", status: "ACTIVE" },
    });
    prisma.section.create.mockResolvedValue({
      id: SECTION_A,
      name: "A",
      status: "ACTIVE",
      classId: CLASS_A,
    });
    prisma.section.update.mockResolvedValue({
      id: SECTION_A,
      name: "A",
      status: "ACTIVE",
      classId: CLASS_A,
      class: { name: "10", status: "ACTIVE" },
    });
  });

  it("allows ADMIN to list active classes for selectors", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/classes")
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.classes[0]).toMatchObject({
      id: CLASS_A,
      name: "10",
      status: "ACTIVE",
      sections: [{ id: SECTION_A, name: "A", status: "ACTIVE" }],
    });
    expect(prisma.class.findMany.mock.calls[0][0].where).toEqual({
      schoolId: SCHOOL_A,
      status: "ACTIVE",
    });
  });

  it("allows ADMIN to create a class scoped to membership school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/classes")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "  10  ", schoolId: SCHOOL_B, status: "INACTIVE" });
    expect(res.status).toBe(201);
    expect(prisma.class.create.mock.calls[0][0].data).toEqual({
      schoolId: SCHOOL_A,
      name: "10",
      sortOrder: 0,
      status: "ACTIVE",
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "class.create" }) }),
    );
  });

  it("forbids TEACHER from managing classes", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .post("/api/v1/classes")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ name: "10" });
    expect(res.status).toBe(403);
    expect(prisma.class.create).not.toHaveBeenCalled();
  });

  it("forbids STUDENT from managing classes", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get("/api/v1/classes")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
  });

  it("returns 409 for a duplicate class name", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .post("/api/v1/classes")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "10" });
    expect(res.status).toBe(409);
  });

  it("returns 404 for an unknown class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/classes/${CLASS_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
  });

  it("allows ADMIN to update a class name", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.update.mockResolvedValue({
      id: CLASS_A,
      name: "Grade 10",
      status: "ACTIVE",
      sections: classRow.sections,
    });
    const res = await request(app)
      .patch(`/api/v1/classes/${CLASS_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Grade 10", schoolId: SCHOOL_B, status: "INACTIVE" });
    expect(res.status).toBe(200);
    expect(prisma.class.update.mock.calls[0][0].data).toEqual({ name: "Grade 10" });
    expect(prisma.enrollment.update).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.update).not.toHaveBeenCalled();
  });

  it("allows ADMIN to deactivate a class without deleting history", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.findFirst
      .mockResolvedValueOnce({ id: CLASS_A, name: "10", status: "ACTIVE" })
      .mockResolvedValueOnce({
        id: CLASS_A,
        name: "10",
        status: "INACTIVE",
        sections: classRow.sections,
      });
    const res = await request(app)
      .patch(`/api/v1/classes/${CLASS_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(200);
    expect(prisma.class.update.mock.calls[0][0].data).toEqual({ status: "INACTIVE" });
    expect(prisma.class.delete).not.toHaveBeenCalled();
    expect(prisma.enrollment.deleteMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "class.deactivated" }) }),
    );
  });

  it("rejects new sections on an inactive class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.findFirst.mockResolvedValue({
      id: CLASS_A,
      schoolId: SCHOOL_A,
      status: "INACTIVE",
    });
    const res = await request(app)
      .post(`/api/v1/classes/${CLASS_A}/sections`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "B" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_class");
    expect(prisma.section.create).not.toHaveBeenCalled();
  });

  it("allows ADMIN to list sections for a school-scoped class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get(`/api/v1/classes/${CLASS_A}/sections`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.sections).toEqual([
      { id: SECTION_A, classId: CLASS_A, name: "A", status: "ACTIVE" },
    ]);
    expect(prisma.class.findFirst.mock.calls[0][0].where).toEqual({
      id: CLASS_A,
      schoolId: SCHOOL_A,
    });
  });

  it("allows ADMIN to create a section", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post(`/api/v1/classes/${CLASS_A}/sections`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: " A ", schoolId: SCHOOL_B });
    expect(res.status).toBe(201);
    expect(prisma.section.create.mock.calls[0][0].data).toEqual({
      schoolId: SCHOOL_A,
      classId: CLASS_A,
      name: "A",
      status: "ACTIVE",
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "section.create" }) }),
    );
  });

  it("returns 409 for a duplicate section name in the same class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .post(`/api/v1/classes/${CLASS_A}/sections`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "A" });
    expect(res.status).toBe(409);
  });

  it("allows the same section name in a different class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.findFirst.mockResolvedValue({
      id: CLASS_B,
      schoolId: SCHOOL_A,
      status: "ACTIVE",
    });
    prisma.section.create.mockResolvedValue({
      id: SECTION_B,
      name: "A",
      status: "ACTIVE",
      classId: CLASS_B,
    });
    const res = await request(app)
      .post(`/api/v1/classes/${CLASS_B}/sections`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "A" });
    expect(res.status).toBe(201);
    expect(prisma.section.create.mock.calls[0][0].data.classId).toBe(CLASS_B);
  });

  it("rejects a class from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/classes/${CLASS_A}/sections`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "A" });
    expect(res.status).toBe(404);
    expect(prisma.class.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
  });

  it("rejects a section from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/sections/${SECTION_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "B" });
    expect(res.status).toBe(404);
    expect(prisma.section.findFirst.mock.calls[0][0].where).toEqual({
      id: SECTION_A,
      schoolId: SCHOOL_A,
    });
  });

  it("does not move a section between classes through PATCH", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.update.mockResolvedValue({
      id: SECTION_A,
      name: "B",
      status: "ACTIVE",
      classId: CLASS_A,
      class: { name: "10", status: "ACTIVE" },
    });
    const res = await request(app)
      .patch(`/api/v1/sections/${SECTION_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "B", classId: CLASS_B });
    expect(res.status).toBe(200);
    expect(prisma.section.update.mock.calls[0][0].data).toEqual({ name: "B" });
    expect(prisma.section.update.mock.calls[0][0].data.classId).toBeUndefined();
  });

  it("allows ADMIN to update a section name", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.update.mockResolvedValue({
      id: SECTION_A,
      name: "Alpha",
      status: "ACTIVE",
      classId: CLASS_A,
      class: { name: "10", status: "ACTIVE" },
    });
    const res = await request(app)
      .patch(`/api/v1/sections/${SECTION_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Alpha" });
    expect(res.status).toBe(200);
    expect(res.body.section.name).toBe("Alpha");
    expect(prisma.teacherAssignment.update).not.toHaveBeenCalled();
  });

  it("allows ADMIN to deactivate a section without deleting history", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.findFirst
      .mockResolvedValueOnce({ id: SECTION_A, name: "A", status: "ACTIVE" })
      .mockResolvedValueOnce({
        id: SECTION_A,
        name: "A",
        status: "INACTIVE",
        classId: CLASS_A,
        class: { name: "10", status: "ACTIVE" },
      });
    const res = await request(app)
      .patch(`/api/v1/sections/${SECTION_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(200);
    expect(prisma.section.delete).not.toHaveBeenCalled();
    expect(prisma.enrollment.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "section.deactivated" }),
      }),
    );
  });
});
