import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as enrollment from "./service.js";

export const enrollmentRouter = Router();
enrollmentRouter.use(requireAuth);

enrollmentRouter.get(
  "/enrollments",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const year =
      typeof req.query.academicYearId === "string" ? req.query.academicYearId : undefined;
    res.json({
      enrollments: await enrollment.listEnrollments(getAuth(req).schoolId, year),
    });
  }),
);

enrollmentRouter.get(
  "/enrollments/me",
  requireRole("STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    res.json({ enrollment: await enrollment.myEnrollment(auth.schoolId, auth.userId) });
  }),
);

enrollmentRouter.post(
  "/enrollments",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        studentId: z.string().uuid(),
        academicYearId: z.string().uuid(),
        sectionId: z.string().uuid(),
        startDate: z.string(),
      })
      .parse(req.body);
    res.status(201).json({
      enrollment: await enrollment.enroll({
        schoolId: auth.schoolId,
        actorUserId: auth.userId,
        ...body,
      }),
    });
  }),
);

enrollmentRouter.post(
  "/enrollments/:id/transfer",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({ newSectionId: z.string().uuid(), effectiveDate: z.string() })
      .parse(req.body);
    res.json(
      await enrollment.transfer({
        schoolId: auth.schoolId,
        actorUserId: auth.userId,
        enrollmentId: req.params.id as string,
        ...body,
      }),
    );
  }),
);
