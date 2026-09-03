import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as people from "../people/service.js";

export const staffingRouter = Router();
staffingRouter.use(requireAuth);

staffingRouter.post(
  "/teacher-assignments",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        teacherId: z.string().uuid(),
        academicYearId: z.string().uuid(),
        classId: z.string().uuid(),
        sectionId: z.string().uuid(),
        subjectId: z.string().uuid(),
      })
      .parse(req.body);
    const teacher = await people.addTeacherAssignment(auth.schoolId, auth.userId, body.teacherId, {
      academicYearId: body.academicYearId,
      classId: body.classId,
      sectionId: body.sectionId,
      subjectId: body.subjectId,
    });
    const assignment = teacher.assignments.find(
      (row) =>
        row.academicYear.id === body.academicYearId &&
        row.class.id === body.classId &&
        row.section.id === body.sectionId &&
        row.subject.id === body.subjectId,
    );
    res.status(201).json({ assignment, teacher });
  }),
);

staffingRouter.get(
  "/teacher-assignments",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const query = z
      .object({
        academicYearId: z.string().uuid().optional(),
        sectionId: z.string().uuid().optional(),
      })
      .parse(req.query);
    const where =
      auth.role === "TEACHER"
        ? {
            schoolId: auth.schoolId,
            academicYearId: query.academicYearId,
            sectionId: query.sectionId,
            teacher: { userId: auth.userId },
          }
        : {
            schoolId: auth.schoolId,
            academicYearId: query.academicYearId,
            sectionId: query.sectionId,
          };
    res.json({
      assignments: await prisma.teacherAssignment.findMany({
        where,
        include: { teacher: true, section: { include: { class: true } }, subject: true },
      }),
    });
  }),
);

staffingRouter.post(
  "/class-teachers",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        teacherId: z.string().uuid(),
        academicYearId: z.string().uuid(),
        sectionId: z.string().uuid(),
      })
      .parse(req.body);
    const row = await prisma.sectionClassTeacher.create({
      data: { schoolId: auth.schoolId, ...body },
    });
    res.status(201).json({ classTeacher: row });
  }),
);
