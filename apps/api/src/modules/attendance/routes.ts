import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as attendance from "./service.js";

const dailyStatus = z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]);

export const attendanceRouter = Router();
attendanceRouter.use(requireAuth);

attendanceRouter.get(
  "/attendance/classes",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const query = z.object({ academicYearId: z.string().uuid().optional() }).parse(req.query);
    res.json(
      await attendance.listAttendanceClasses(
        { schoolId: auth.schoolId, actorUserId: auth.userId, role: auth.role },
        query.academicYearId,
      ),
    );
  }),
);

attendanceRouter.get(
  "/attendance/sheet",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const query = z
      .object({
        academicYearId: z.string().uuid(),
        classId: z.string().uuid(),
        sectionId: z.string().uuid(),
        date: z.string(),
      })
      .parse(req.query);
    const sheet = await attendance.getAttendanceSheet({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      role: auth.role,
      ...query,
    });
    res.json({ sheet });
  }),
);

attendanceRouter.put(
  "/attendance/sheet",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        classId: z.string().uuid(),
        sectionId: z.string().uuid(),
        date: z.string(),
        reason: z.string().max(200).optional(),
        records: z.array(
          z.object({
            studentId: z.string().uuid(),
            status: dailyStatus,
          }),
        ),
      })
      .parse(req.body);
    const sheet = await attendance.saveAttendanceSheet({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      role: auth.role,
      academicYearId: body.academicYearId,
      classId: body.classId,
      sectionId: body.sectionId,
      date: body.date,
      records: body.records,
      reason: body.reason,
    });
    res.json({ sheet });
  }),
);

attendanceRouter.get(
  "/attendance/register",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const q = z
      .object({
        sectionId: z.string().uuid(),
        academicYearId: z.string().uuid(),
        onDate: z.string(),
      })
      .parse(req.query);
    const sheet = await attendance.registerForSection(
      { schoolId: auth.schoolId, actorUserId: auth.userId, role: auth.role },
      q.sectionId,
      q.academicYearId,
      q.onDate,
    );
    res.json({ sheet });
  }),
);

attendanceRouter.post(
  "/attendance/mark",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        sectionId: z.string().uuid(),
        onDate: z.string(),
        reason: z.string().max(200).optional(),
        entries: z.array(
          z.object({
            enrollmentId: z.string().uuid(),
            status: dailyStatus,
          }),
        ),
      })
      .parse(req.body);
    const sheet = await attendance.markDaily({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      role: auth.role,
      academicYearId: body.academicYearId,
      sectionId: body.sectionId,
      onDate: body.onDate,
      entries: body.entries,
      reason: body.reason,
    });
    res.json({ sheet });
  }),
);

attendanceRouter.get(
  "/attendance/me",
  requireRole("STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    res.json(await attendance.myAttendance(auth.schoolId, auth.userId));
  }),
);
