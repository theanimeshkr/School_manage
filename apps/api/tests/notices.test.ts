import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), findMany: vi.fn() },
  student: { findFirst: vi.fn() },
  enrollment: { findFirst: vi.fn() },
  notice: {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  noticeAudience: { deleteMany: vi.fn(), create: vi.fn() },
  notification: { createMany: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const OTHER = "33333333-3333-4333-8333-333333333334";
const MID = "44444444-4444-4444-8444-444444444444";
const NOTICE_ID = "aaaa1111-1111-4111-8111-111111111111";
const NOTICE_2 = "aaaa2222-2222-4222-8222-222222222222";
const STUDENT_ID = "dddd1111-1111-4111-8111-111111111111";
const CLASS_ID = "cccc1111-1111-4111-8111-111111111111";
const SECTION_ID = "ssss1111-1111-4111-8111-111111111111";

const app = createApp();

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A, sub = USER) {
  return signAccessToken({ sub, sid: schoolId, mid: MID, role });
}

function membership(
  role: "ADMIN" | "TEACHER" | "STUDENT",
  schoolId = SCHOOL_A,
  userId = USER,
) {
  return {
    id: MID,
    userId,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
}

function noticeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: NOTICE_ID,
    schoolId: SCHOOL_A,
    title: "Holiday notice",
    body: "School closed on Friday.",
    status: "DRAFT",
    publishedAt: null,
    createdAt: new Date("2026-09-01T10:00:00.000Z"),
    updatedAt: new Date("2026-09-01T10:00:00.000Z"),
    audiences: [],
    ...overrides,
  };
}

describe("notices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.auditLog.create.mockResolvedValue({});
    prisma.schoolMembership.findMany.mockResolvedValue([{ userId: OTHER }]);
    prisma.notification.createMany.mockResolvedValue({ count: 1 });
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID });
    prisma.enrollment.findFirst.mockResolvedValue({ classId: CLASS_ID, sectionId: SECTION_ID });
    prisma.notice.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
      const audiences =
        data.audiences && typeof data.audiences === "object" && "create" in (data.audiences as object)
          ? ((data.audiences as { create: Array<{ role: string }> }).create ?? []).map((a, i) => ({
              id: `aud-${i}`,
              role: a.role,
              classId: null,
              sectionId: null,
            }))
          : [];
      return noticeRow({
        ...data,
        audiences,
        publishedAt: data.publishedAt ?? null,
      });
    });
    prisma.notice.findMany.mockResolvedValue([noticeRow({ status: "PUBLISHED", publishedAt: new Date() })]);
    prisma.notice.findFirst.mockResolvedValue(noticeRow());
    prisma.notice.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      noticeRow({ ...data }),
    );
    prisma.notice.delete.mockResolvedValue({});
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => unknown) => fn(prisma));
    prisma.noticeAudience.deleteMany.mockResolvedValue({ count: 0 });
    prisma.noticeAudience.create.mockResolvedValue({});
  });

  describe("POST /api/v1/notices", () => {
    it("lets ADMIN create a draft notice", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .post("/api/v1/notices")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ title: "Holiday notice", body: "School closed on Friday." });
      expect(res.status).toBe(201);
      expect(res.body.notice).toMatchObject({
        title: "Holiday notice",
        status: "DRAFT",
        audience: "ALL",
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "notice.created" }),
        }),
      );
      expect(prisma.notification.createMany).not.toHaveBeenCalled();
    });

    it("publishes immediately and creates inbox notifications", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .post("/api/v1/notices")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({
          title: "Holiday notice",
          body: "School closed on Friday.",
          publish: true,
          audience: "STUDENT",
        });
      expect(res.status).toBe(201);
      expect(res.body.notice.status).toBe("PUBLISHED");
      expect(prisma.schoolMembership.findMany.mock.calls[0][0].where).toMatchObject({
        schoolId: SCHOOL_A,
        status: "ACTIVE",
        role: "STUDENT",
      });
      expect(prisma.notification.createMany).toHaveBeenCalled();
      expect(prisma.notification.createMany.mock.calls[0][0].data[0]).toMatchObject({
        type: "NOTICE",
        data: { noticeId: NOTICE_ID },
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "notice.published" }),
        }),
      );
    });

    it("forbids STUDENT from creating notices", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .post("/api/v1/notices")
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({ title: "x", body: "y" });
      expect(res.status).toBe(403);
    });

    it("rejects empty title/body", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .post("/api/v1/notices")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ title: " ", body: "ok" });
      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/notices", () => {
    it("lists school notices for ADMIN with optional status", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .get("/api/v1/notices")
        .query({ status: "DRAFT" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(200);
      expect(prisma.notice.findMany.mock.calls[0][0].where).toMatchObject({
        schoolId: SCHOOL_A,
        status: "DRAFT",
      });
    });

    it("lists only published audience-matching notices for STUDENT", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .get("/api/v1/notices")
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(prisma.notice.findMany.mock.calls[0][0].where).toMatchObject({
        schoolId: SCHOOL_A,
        status: "PUBLISHED",
      });
      expect(prisma.notice.findMany.mock.calls[0][0].where.OR).toBeDefined();
    });

    it("scopes TEACHER list to school-wide and teacher-targeted published notices", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      await request(app)
        .get("/api/v1/notices")
        .set("Authorization", `Bearer ${token("TEACHER")}`);
      expect(prisma.notice.findMany.mock.calls[0][0].where).toMatchObject({
        schoolId: SCHOOL_A,
        status: "PUBLISHED",
        OR: [{ audiences: { none: {} } }, { audiences: { some: { role: "TEACHER" } } }],
      });
    });
  });

  describe("GET /api/v1/notices/:noticeId", () => {
    it("hides draft notices from students", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      prisma.notice.findFirst.mockResolvedValue(noticeRow({ status: "DRAFT" }));
      const res = await request(app)
        .get(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(404);
    });

    it("hides teacher-only published notices from students", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      prisma.notice.findFirst.mockResolvedValue(
        noticeRow({
          status: "PUBLISHED",
          publishedAt: new Date(),
          audiences: [{ id: "a1", role: "TEACHER", classId: null, sectionId: null }],
        }),
      );
      const res = await request(app)
        .get(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(404);
    });

    it("lets teachers read teacher-targeted published notices", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.notice.findFirst.mockResolvedValue(
        noticeRow({
          status: "PUBLISHED",
          publishedAt: new Date(),
          audiences: [{ id: "a1", role: "TEACHER", classId: null, sectionId: null }],
        }),
      );
      const res = await request(app)
        .get(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("TEACHER")}`);
      expect(res.status).toBe(200);
      expect(res.body.notice.audience).toBe("TEACHER");
    });

    it("hides student-only notices from teachers", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.notice.findFirst.mockResolvedValue(
        noticeRow({
          status: "PUBLISHED",
          publishedAt: new Date(),
          audiences: [{ id: "a1", role: "STUDENT", classId: null, sectionId: null }],
        }),
      );
      const res = await request(app)
        .get(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("TEACHER")}`);
      expect(res.status).toBe(404);
    });
  });

  describe("PATCH /api/v1/notices/:noticeId", () => {
    it("lets ADMIN update a draft notice", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notice.findFirst.mockResolvedValue(noticeRow());
      prisma.notice.update.mockResolvedValue(
        noticeRow({ title: "Updated holiday", body: "Closed Monday too." }),
      );
      const res = await request(app)
        .patch(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ title: "Updated holiday", body: "Closed Monday too." });
      expect(res.status).toBe(200);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "notice.updated" }),
        }),
      );
    });

    it("forbids TEACHER from updating", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      const res = await request(app)
        .patch(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send({ title: "Nope" });
      expect(res.status).toBe(403);
    });
  });

  describe("PATCH /api/v1/notices/:noticeId/status", () => {
    it("publishes a draft", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notice.findFirst.mockResolvedValue(noticeRow({ status: "DRAFT" }));
      prisma.notice.update.mockResolvedValue(
        noticeRow({ status: "PUBLISHED", publishedAt: new Date() }),
      );
      const res = await request(app)
        .patch(`/api/v1/notices/${NOTICE_ID}/status`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "PUBLISHED" });
      expect(res.status).toBe(200);
      expect(prisma.notification.createMany).toHaveBeenCalled();
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "notice.published" }),
        }),
      );
    });

    it("archives a published notice", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notice.findFirst.mockResolvedValue(
        noticeRow({ status: "PUBLISHED", publishedAt: new Date() }),
      );
      prisma.notice.update.mockResolvedValue(noticeRow({ status: "ARCHIVED" }));
      const res = await request(app)
        .patch(`/api/v1/notices/${NOTICE_ID}/status`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "ARCHIVED" });
      expect(res.status).toBe(200);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "notice.archived" }),
        }),
      );
    });

    it("rejects publishing an archived notice", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notice.findFirst.mockResolvedValue(noticeRow({ status: "ARCHIVED" }));
      const res = await request(app)
        .patch(`/api/v1/notices/${NOTICE_ID}/status`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "PUBLISHED" });
      expect(res.status).toBe(409);
    });
  });

  describe("DELETE /api/v1/notices/:noticeId", () => {
    it("deletes draft notices", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notice.findFirst.mockResolvedValue(noticeRow({ status: "DRAFT" }));
      const res = await request(app)
        .delete(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(200);
      expect(prisma.notice.delete).toHaveBeenCalled();
    });

    it("rejects deleting published notices", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notice.findFirst.mockResolvedValue(noticeRow({ status: "PUBLISHED" }));
      const res = await request(app)
        .delete(`/api/v1/notices/${NOTICE_ID}`)
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(409);
    });
  });

  describe("security", () => {
    it("returns 401 without auth", async () => {
      const res = await request(app).get("/api/v1/notices");
      expect(res.status).toBe(401);
    });

    it("rejects forged school JWT", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
      const res = await request(app)
        .get("/api/v1/notices")
        .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
      expect(res.status).toBe(401);
    });

    it("ignores client schoolId on list", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      await request(app)
        .get("/api/v1/notices")
        .query({ schoolId: SCHOOL_B })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(prisma.notice.findMany.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    });

    it("returns 404 for notice outside school", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notice.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .get(`/api/v1/notices/${NOTICE_2}`)
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(404);
    });
  });
});
