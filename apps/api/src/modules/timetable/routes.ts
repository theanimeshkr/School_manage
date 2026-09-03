import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as timetable from "./service.js";

export const timetableRouter = Router();
timetableRouter.use(requireAuth);

const weekday = z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT"]);

timetableRouter.get(
  "/periods",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const query = z.object({ status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).optional() }).parse(req.query);
    res.json({ periods: await timetable.listPeriods(getAuth(req).schoolId, query) });
  }),
);

timetableRouter.post(
  "/periods",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        name: z.string(),
        startTime: z.string(),
        endTime: z.string(),
        periodNumber: z.number().int().optional(),
      })
      .parse(req.body);
    const period = await timetable.createPeriod(auth.schoolId, auth.userId, body);
    res.status(201).json({ period });
  }),
);

timetableRouter.get(
  "/periods/:periodId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const periodId = z.string().uuid().parse(req.params.periodId);
    res.json({ period: await timetable.getPeriod(getAuth(req).schoolId, periodId) });
  }),
);

timetableRouter.patch(
  "/periods/:periodId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const periodId = z.string().uuid().parse(req.params.periodId);
    const body = z
      .object({
        name: z.string().optional(),
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        periodNumber: z.number().int().optional(),
      })
      .parse(req.body);
    res.json({ period: await timetable.updatePeriod(auth.schoolId, auth.userId, periodId, body) });
  }),
);

timetableRouter.patch(
  "/periods/:periodId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const periodId = z.string().uuid().parse(req.params.periodId);
    const body = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);
    res.json({
      period: await timetable.setPeriodStatus(auth.schoolId, auth.userId, periodId, body.status),
    });
  }),
);

timetableRouter.get(
  "/timetable/assignments",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        academicYearId: z.string().uuid(),
        sectionId: z.string().uuid(),
      })
      .parse(req.query);
    res.json({
      assignments: await timetable.listSectionAssignments(
        getAuth(req).schoolId,
        query.academicYearId,
        query.sectionId,
      ),
    });
  }),
);

timetableRouter.get(
  "/timetable/me",
  requireRole("TEACHER", "STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const query = z.object({ academicYearId: z.string().uuid().optional() }).parse(req.query);
    res.json({
      timetable: await timetable.getMyTimetable(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        query.academicYearId,
      ),
    });
  }),
);

timetableRouter.get(
  "/timetable/section/:sectionId",
  requireRole("ADMIN", "TEACHER", "STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const sectionId = z.string().uuid().parse(req.params.sectionId);
    const query = z.object({ academicYearId: z.string().uuid() }).parse(req.query);
    res.json({
      timetable: await timetable.getSectionTimetable(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        sectionId,
        query.academicYearId,
      ),
    });
  }),
);

timetableRouter.get(
  "/timetable/teacher/:teacherId",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    const query = z.object({ academicYearId: z.string().uuid() }).parse(req.query);
    res.json({
      timetable: await timetable.getTeacherTimetable(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        teacherId,
        query.academicYearId,
      ),
    });
  }),
);

timetableRouter.post(
  "/timetable",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        teacherAssignmentId: z.string().uuid(),
        periodId: z.string().uuid(),
        weekday: weekday,
      })
      .parse(req.body);
    const slot = await timetable.createTimetableSlot(
      { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
      body,
    );
    res.status(201).json({ slot });
  }),
);

timetableRouter.patch(
  "/timetable/:slotId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const slotId = z.string().uuid().parse(req.params.slotId);
    const body = z
      .object({
        teacherAssignmentId: z.string().uuid().optional(),
        periodId: z.string().uuid().optional(),
        weekday: weekday.optional(),
      })
      .parse(req.body);
    res.json({
      slot: await timetable.updateTimetableSlot(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        slotId,
        body,
      ),
    });
  }),
);

timetableRouter.delete(
  "/timetable/:slotId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const slotId = z.string().uuid().parse(req.params.slotId);
    await timetable.deleteTimetableSlot(
      { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
      slotId,
    );
    res.status(204).send();
  }),
);
