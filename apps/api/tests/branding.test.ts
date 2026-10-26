import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const storage = vi.hoisted(() => ({
  name: "local",
  put: vi.fn(),
  read: vi.fn(),
  delete: vi.fn(),
}));

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  school: { findUniqueOrThrow: vi.fn(), update: vi.fn(), count: vi.fn() },
  fileObject: { create: vi.fn(), delete: vi.fn(), count: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));
vi.mock("../src/integrations/storage/port.js", () => ({
  createStoragePort: () => storage,
}));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const FILE_A = "55555555-5555-5555-5555-555555555555";
const TINY_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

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

describe("institution branding", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    storage.put.mockResolvedValue({ externalId: `${SCHOOL_A}/file.png`, provider: "LOCAL" });
    storage.read.mockResolvedValue(Buffer.from(TINY_PNG, "base64"));
    storage.delete.mockResolvedValue(undefined);
    prisma.fileObject.delete.mockResolvedValue({});
    prisma.school.count.mockResolvedValue(0);
    prisma.fileObject.count.mockResolvedValue(0);
  });

  it("requires authentication", async () => {
    const res = await request(app).get("/api/v1/schools/current/branding");
    expect(res.status).toBe(401);
  });

  it("returns no image for a school that has not configured one", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    prisma.school.findUniqueOrThrow.mockResolvedValue({
      id: SCHOOL_A,
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      backgroundFile: null,
    });
    const res = await request(app)
      .get("/api/v1/schools/current/branding")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(200);
    expect(res.body.branding.configured).toBe(false);
    expect(prisma.school.findUniqueOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SCHOOL_A } }),
    );
  });

  it("does not let a teacher or student upload or remove a background", async () => {
    for (const role of ["TEACHER", "STUDENT"] as const) {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership(role));
      const put = await request(app)
        .put("/api/v1/schools/current/branding")
        .set("Authorization", `Bearer ${token(role)}`)
        .send({ mime: "image/png", dataBase64: TINY_PNG });
      const del = await request(app)
        .delete("/api/v1/schools/current/branding")
        .set("Authorization", `Bearer ${token(role)}`);
      expect(put.status).toBe(403);
      expect(del.status).toBe(403);
    }
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("rejects a non-image payload", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .put("/api/v1/schools/current/branding")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mime: "image/png", dataBase64: Buffer.from("not-an-image").toString("base64") });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_image");
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("stores an image for the authenticated school and ignores a client school id", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    prisma.school.findUniqueOrThrow.mockResolvedValue({
      id: SCHOOL_A,
      updatedAt: new Date(),
      backgroundFile: null,
    });
    prisma.fileObject.create.mockResolvedValue({ id: FILE_A });
    prisma.school.update.mockResolvedValue({});
    const res = await request(app)
      .put("/api/v1/schools/current/branding")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_A)}`)
      .send({ mime: "image/png", dataBase64: TINY_PNG, schoolId: SCHOOL_B });
    expect(res.status).toBe(200);
    expect(storage.put).toHaveBeenCalledWith(expect.objectContaining({ schoolId: SCHOOL_A }));
    expect(prisma.fileObject.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ schoolId: SCHOOL_A, uploadedBy: USER, mime: "image/png" }),
      }),
    );
    expect(prisma.school.update).toHaveBeenCalledWith({
      where: { id: SCHOOL_A },
      data: { backgroundFileId: FILE_A },
    });
  });

  it("deletes the previous file when it is no longer referenced", async () => {
    const previous = {
      id: "66666666-6666-6666-6666-666666666666",
      schoolId: SCHOOL_A,
      externalId: `${SCHOOL_A}/old.png`,
    };
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.school.findUniqueOrThrow
      .mockResolvedValueOnce({ id: SCHOOL_A, updatedAt: new Date(), backgroundFile: previous })
      .mockResolvedValueOnce({
        id: SCHOOL_A,
        updatedAt: new Date(),
        backgroundFile: { id: FILE_A, schoolId: SCHOOL_A, mime: "image/png" },
      });
    prisma.fileObject.create.mockResolvedValue({ id: FILE_A });
    prisma.school.update.mockResolvedValue({});
    prisma.school.count.mockResolvedValue(0);
    prisma.fileObject.count.mockResolvedValue(0);
    const res = await request(app)
      .put("/api/v1/schools/current/branding")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mime: "image/png", dataBase64: TINY_PNG });
    expect(res.status).toBe(200);
    expect(storage.delete).toHaveBeenCalledWith(previous.externalId);
    expect(prisma.fileObject.delete).toHaveBeenCalledWith({ where: { id: previous.id } });
  });

  it("keeps a storage object that another file row still references", async () => {
    const previous = {
      id: "66666666-6666-6666-6666-666666666666",
      schoolId: SCHOOL_A,
      externalId: "shared/key.png",
    };
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.school.findUniqueOrThrow
      .mockResolvedValueOnce({
        id: SCHOOL_A,
        updatedAt: new Date(),
        backgroundFile: previous,
      })
      .mockResolvedValueOnce({
        id: SCHOOL_A,
        updatedAt: new Date(),
        backgroundFile: null,
      });
    prisma.school.update.mockResolvedValue({});
    prisma.school.count.mockResolvedValue(0);
    prisma.fileObject.count.mockResolvedValue(1);
    const res = await request(app)
      .delete("/api/v1/schools/current/branding")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.branding.configured).toBe(false);
    expect(prisma.fileObject.delete).toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it("serves the image only for the caller's school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER", SCHOOL_A));
    prisma.school.findUniqueOrThrow.mockResolvedValue({
      id: SCHOOL_A,
      updatedAt: new Date(),
      backgroundFile: {
        id: FILE_A,
        schoolId: SCHOOL_A,
        mime: "image/png",
        externalId: `${SCHOOL_A}/file.png`,
      },
    });
    const res = await request(app)
      .get("/api/v1/schools/current/branding/image")
      .set("Authorization", `Bearer ${token("TEACHER", SCHOOL_A)}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/image\/png/);
    expect(storage.read).toHaveBeenCalledWith(`${SCHOOL_A}/file.png`);
  });

  it("does not serve another school's file when the membership school differs", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_B));
    prisma.school.findUniqueOrThrow.mockResolvedValue({
      id: SCHOOL_B,
      updatedAt: new Date(),
      backgroundFile: null,
    });
    const res = await request(app)
      .get("/api/v1/schools/current/branding/image")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(404);
    expect(storage.read).not.toHaveBeenCalled();
  });
});
