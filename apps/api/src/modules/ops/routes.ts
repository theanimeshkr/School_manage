import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";

export const opsRouter = Router();
opsRouter.use(requireAuth);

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
      data: {
        schoolId: auth.schoolId,
        ...body,
        dueAt: body.dueAt ? new Date(body.dueAt) : undefined,
      },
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
