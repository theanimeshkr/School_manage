import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { getAuth } from "../../auth/context.js";
import { isClassTeacher } from "../../auth/staffing.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { AppError } from "../../http/errors.js";
import { asyncHandler } from "../../http/error-handler.js";
import { writeAudit } from "../audit/service.js";

export const opsRouter = Router();
opsRouter.use(requireAuth);

opsRouter.post(
  "/leave-requests",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        startDate: z.string(),
        endDate: z.string(),
        reason: z.string().min(2),
        enrollmentId: z.string().uuid().optional(),
      })
      .parse(req.body);
    const requesterType = auth.role === "STUDENT" ? "STUDENT" : "TEACHER";
    let enrollmentId = body.enrollmentId;
    if (auth.role === "STUDENT") {
      const student = await prisma.student.findFirst({
        where: { userId: auth.userId, schoolId: auth.schoolId },
      });
      const enr = await prisma.enrollment.findFirst({
        where: { studentId: student?.id, status: "ACTIVE" },
      });
      enrollmentId = enr?.id;
    }
    const leave = await prisma.leaveRequest.create({
      data: {
        schoolId: auth.schoolId,
        requesterType,
        requesterUserId: auth.userId,
        enrollmentId,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        reason: body.reason,
      },
    });
    res.status(201).json({ leave });
  }),
);

opsRouter.get(
  "/leave-requests",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    if (auth.role === "STUDENT" || (auth.role === "TEACHER" && req.query.mine === "true")) {
      res.json({
        leaves: await prisma.leaveRequest.findMany({
          where: { schoolId: auth.schoolId, requesterUserId: auth.userId },
          orderBy: { createdAt: "desc" },
        }),
      });
      return;
    }
    res.json({
      leaves: await prisma.leaveRequest.findMany({
        where: { schoolId: auth.schoolId, status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    });
  }),
);

opsRouter.post(
  "/leave-requests/:id/decide",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        status: z.enum(["APPROVED", "REJECTED"]),
        note: z.string().optional(),
      })
      .parse(req.body);
    const leave = await prisma.leaveRequest.findFirst({
      where: { id: req.params.id as string, schoolId: auth.schoolId },
      include: { enrollment: true },
    });
    if (!leave) throw new AppError(404, "Not found", "not_found");
    if (auth.role === "TEACHER") {
      if (leave.requesterType !== "STUDENT" || !leave.enrollment) {
        throw new AppError(403, "Forbidden", "forbidden");
      }
      const ok = await isClassTeacher(
        auth.schoolId,
        auth.userId,
        leave.enrollment.sectionId,
        leave.enrollment.academicYearId,
      );
      if (!ok) throw new AppError(403, "Forbidden", "forbidden");
    }
    const updated = await prisma.leaveRequest.update({
      where: { id: leave.id },
      data: {
        status: body.status,
        decidedByUserId: auth.userId,
        decisionNote: body.note,
      },
    });
    await writeAudit({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      action: "leave.decide",
      entityType: "LeaveRequest",
      entityId: leave.id,
      metadata: { status: body.status },
    });
    res.json({ leave: updated });
  }),
);

opsRouter.post(
  "/notices",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        title: z.string(),
        body: z.string(),
        publish: z.boolean().optional(),
        role: z.enum(["STUDENT", "TEACHER", "ADMIN"]).optional(),
      })
      .parse(req.body);
    const notice = await prisma.notice.create({
      data: {
        schoolId: auth.schoolId,
        title: body.title,
        body: body.body,
        status: body.publish ? "PUBLISHED" : "DRAFT",
        publishedAt: body.publish ? new Date() : undefined,
        audiences: body.role ? { create: { role: body.role } } : undefined,
      },
    });
    if (body.publish) {
      const users = await prisma.schoolMembership.findMany({
        where: {
          schoolId: auth.schoolId,
          status: "ACTIVE",
          ...(body.role ? { role: body.role } : {}),
        },
      });
      if (users.length) {
        await prisma.notification.createMany({
          data: users.map((u) => ({
            schoolId: auth.schoolId,
            userId: u.userId,
            type: "NOTICE",
            title: body.title,
            body: body.body,
          })),
        });
      }
    }
    res.status(201).json({ notice });
  }),
);

opsRouter.get(
  "/notices",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    res.json({
      notices: await prisma.notice.findMany({
        where: {
          schoolId: auth.schoolId,
          ...(auth.role === "ADMIN" ? {} : { status: "PUBLISHED" }),
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    });
  }),
);

opsRouter.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    res.json({
      notifications: await prisma.notification.findMany({
        where: { userId: auth.userId, schoolId: auth.schoolId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    });
  }),
);

opsRouter.post(
  "/notifications/:id/read",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    await prisma.notification.updateMany({
      where: { id: req.params.id as string, userId: auth.userId },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  }),
);

opsRouter.post(
  "/assignments",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        sectionId: z.string().uuid(),
        subjectId: z.string().uuid(),
        title: z.string(),
        description: z.string().optional(),
        dueAt: z.string().optional(),
      })
      .parse(req.body);
    const row = await prisma.assignment.create({
      data: { schoolId: auth.schoolId, ...body, dueAt: body.dueAt ? new Date(body.dueAt) : undefined },
    });
    res.status(201).json({ assignment: row });
  }),
);

opsRouter.get(
  "/assignments",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    res.json({
      assignments: await prisma.assignment.findMany({
        where: { schoolId: auth.schoolId },
        include: { subject: true, section: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    });
  }),
);

opsRouter.post(
  "/materials",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        subjectId: z.string().uuid(),
        title: z.string(),
        fileObjectId: z.string().uuid().optional(),
      })
      .parse(req.body);
    const row = await prisma.studyMaterial.create({
      data: { schoolId: auth.schoolId, ...body },
    });
    res.status(201).json({ material: row });
  }),
);

opsRouter.get(
  "/materials",
  asyncHandler(async (req, res) => {
    res.json({
      materials: await prisma.studyMaterial.findMany({
        where: { schoolId: getAuth(req).schoolId },
        include: { subject: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    });
  }),
);

opsRouter.get(
  "/audit-logs",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    res.json({
      logs: await prisma.auditLog.findMany({
        where: { schoolId: getAuth(req).schoolId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    });
  }),
);
