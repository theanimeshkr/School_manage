import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), findMany: vi.fn() },
  notification: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    createMany: vi.fn(),
  },
  auditLog: { create: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const OTHER = "33333333-3333-4333-8333-333333333334";
const MID = "44444444-4444-4444-8444-444444444444";
const N1 = "aaaa1111-1111-4111-8111-111111111111";
const N2 = "aaaa2222-2222-4222-8222-222222222222";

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

function notifRow(overrides: Record<string, unknown> = {}) {
  return {
    id: N1,
    schoolId: SCHOOL_A,
    userId: USER,
    type: "NOTICE",
    title: "Holiday notice",
    body: "School closed on Friday.",
    data: { noticeId: "bbbb1111-1111-4111-8111-111111111111" },
    readAt: null,
    createdAt: new Date("2026-09-10T12:00:00.000Z"),
    ...overrides,
  };
}

describe("notifications inbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.notification.findMany.mockResolvedValue([notifRow()]);
    prisma.notification.findFirst.mockResolvedValue(notifRow());
    prisma.notification.count.mockResolvedValue(2);
    prisma.notification.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      notifRow({ ...data, readAt: data.readAt ?? new Date("2026-09-10T13:00:00.000Z") }),
    );
    prisma.notification.updateMany.mockResolvedValue({ count: 2 });
  });

  describe("GET /api/v1/notifications", () => {
    it.each(["ADMIN", "TEACHER", "STUDENT"] as const)(
      "lets %s list only their own school-scoped notifications",
      async (role) => {
        prisma.schoolMembership.findUnique.mockResolvedValue(membership(role));
        const res = await request(app)
          .get("/api/v1/notifications")
          .set("Authorization", `Bearer ${token(role)}`);
        expect(res.status).toBe(200);
        expect(prisma.notification.findMany.mock.calls[0][0].where).toMatchObject({
          userId: USER,
          schoolId: SCHOOL_A,
        });
        expect(res.body.notifications[0]).toMatchObject({
          id: N1,
          type: "NOTICE",
          title: "Holiday notice",
          read: false,
          readAt: null,
        });
        expect(prisma.notification.findMany.mock.calls[0][0].orderBy).toEqual([
          { createdAt: "desc" },
          { id: "desc" },
        ]);
      },
    );

    it("paginates with cursor and take", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      prisma.notification.findMany.mockResolvedValue([
        notifRow({ id: N1 }),
        notifRow({ id: N2, createdAt: new Date("2026-09-09T12:00:00.000Z") }),
      ]);
      const res = await request(app)
        .get("/api/v1/notifications")
        .query({ take: 1 })
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(res.body.notifications).toHaveLength(1);
      expect(res.body.nextCursor).toBe(N1);
    });

    it("returns an empty inbox", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.notification.findMany.mockResolvedValue([]);
      const res = await request(app)
        .get("/api/v1/notifications")
        .set("Authorization", `Bearer ${token("TEACHER")}`);
      expect(res.status).toBe(200);
      expect(res.body.notifications).toEqual([]);
      expect(res.body.nextCursor).toBeNull();
    });

    it("ignores client userId and schoolId", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      await request(app)
        .get("/api/v1/notifications")
        .query({ userId: OTHER, schoolId: SCHOOL_B })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(prisma.notification.findMany.mock.calls[0][0].where).toMatchObject({
        userId: USER,
        schoolId: SCHOOL_A,
      });
    });
  });

  describe("GET /api/v1/notifications/unread-count", () => {
    it("returns unread count for the authenticated user", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .get("/api/v1/notifications/unread-count")
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(res.body.count).toBe(2);
      expect(prisma.notification.count.mock.calls[0][0].where).toMatchObject({
        userId: USER,
        schoolId: SCHOOL_A,
        readAt: null,
      });
    });
  });

  describe("POST /api/v1/notifications/:notificationId/read", () => {
    it("marks own unread notification as read", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .post(`/api/v1/notifications/${N1}/read`)
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(res.body.notification.read).toBe(true);
      expect(prisma.notification.update).toHaveBeenCalled();
    });

    it("is idempotent when already read", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      prisma.notification.findFirst.mockResolvedValue(
        notifRow({ readAt: new Date("2026-09-10T12:30:00.000Z") }),
      );
      const res = await request(app)
        .post(`/api/v1/notifications/${N1}/read`)
        .set("Authorization", `Bearer ${token("TEACHER")}`);
      expect(res.status).toBe(200);
      expect(res.body.notification.read).toBe(true);
      expect(prisma.notification.update).not.toHaveBeenCalled();
    });

    it("rejects marking another user's notification", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT", SCHOOL_A, OTHER));
      prisma.notification.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .post(`/api/v1/notifications/${N1}/read`)
        .set("Authorization", `Bearer ${token("STUDENT", SCHOOL_A, OTHER)}`);
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/v1/notifications/read-all", () => {
    it("marks only authenticated user's unread notifications", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .post("/api/v1/notifications/read-all")
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(200);
      expect(res.body.updated).toBe(2);
      expect(prisma.notification.updateMany.mock.calls[0][0].where).toMatchObject({
        userId: USER,
        schoolId: SCHOOL_A,
        readAt: null,
      });
    });
  });

  describe("GET /api/v1/notifications/:notificationId", () => {
    it("returns own notification details", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .get(`/api/v1/notifications/${N1}`)
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(res.body.notification.id).toBe(N1);
    });

    it("hides another user's notification", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT", SCHOOL_A, OTHER));
      prisma.notification.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .get(`/api/v1/notifications/${N1}`)
        .set("Authorization", `Bearer ${token("STUDENT", SCHOOL_A, OTHER)}`);
      expect(res.status).toBe(404);
    });
  });

  describe("security", () => {
    it("returns 401 without auth", async () => {
      const res = await request(app).get("/api/v1/notifications");
      expect(res.status).toBe(401);
    });

    it("rejects forged school JWT", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
      const res = await request(app)
        .get("/api/v1/notifications")
        .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
      expect(res.status).toBe(401);
    });

    it("cannot access cross-school notification", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.notification.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .get(`/api/v1/notifications/${N2}`)
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(404);
    });
  });
});
