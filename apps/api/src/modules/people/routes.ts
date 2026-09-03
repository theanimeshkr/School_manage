import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import { changeMobileNumber, setUserStatus } from "../identity/service.js";
import * as enrollment from "../enrollment/service.js";
import * as people from "./service.js";

export const peopleRouter = Router();
peopleRouter.use(requireAuth);

peopleRouter.get(
  "/students",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        q: z.string().optional(),
        classId: z.string().uuid().optional(),
        sectionId: z.string().uuid().optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
        cursor: z.string().uuid().optional(),
        take: z.coerce.number().int().min(1).max(50).optional(),
      })
      .parse(req.query);
    res.json(await people.listStudents(getAuth(req).schoolId, query));
  }),
);

peopleRouter.get(
  "/students/:studentId",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const studentId = z.string().uuid().parse(req.params.studentId);
    const student = await people.getStudent(getAuth(req).schoolId, studentId);
    res.json({ student });
  }),
);

peopleRouter.get(
  "/students/:studentId/enrollments",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const studentId = z.string().uuid().parse(req.params.studentId);
    res.json(await people.listStudentEnrollments(getAuth(req).schoolId, studentId));
  }),
);

peopleRouter.post(
  "/students/:studentId/transfer",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const studentId = z.string().uuid().parse(req.params.studentId);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        classId: z.string().uuid(),
        sectionId: z.string().uuid(),
        effectiveDate: z.string(),
      })
      .parse(req.body);
    await enrollment.transferStudent({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      studentId,
      academicYearId: body.academicYearId,
      classId: body.classId,
      sectionId: body.sectionId,
      effectiveDate: body.effectiveDate,
    });
    res.json({ student: await people.getStudent(auth.schoolId, studentId) });
  }),
);

peopleRouter.patch(
  "/students/:studentId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const studentId = z.string().uuid().parse(req.params.studentId);
    const body = z
      .object({
        fullName: z.string().optional(),
        dateOfBirth: z.union([z.string(), z.null()]).optional(),
        gender: z.union([z.string(), z.null()]).optional(),
      })
      .parse(req.body);
    const student = await people.updateStudent(auth.schoolId, auth.userId, studentId, body);
    res.json({ student });
  }),
);

peopleRouter.patch(
  "/students/:studentId/mobile",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const studentId = z.string().uuid().parse(req.params.studentId);
    const body = z.object({ mobileNumber: z.string().min(1) }).parse(req.body);
    const student = await people.changeStudentMobile(
      auth.schoolId,
      auth.userId,
      studentId,
      body.mobileNumber,
    );
    res.json({ student });
  }),
);

peopleRouter.patch(
  "/students/:studentId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const studentId = z.string().uuid().parse(req.params.studentId);
    const body = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);
    const student = await people.setStudentAccountStatus(
      auth.schoolId,
      auth.userId,
      studentId,
      body.status,
    );
    res.json({ student });
  }),
);

peopleRouter.post(
  "/students",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        fullName: z.string().min(2),
        admissionNumber: z.string().min(1),
        mobileNumber: z.string(),
        academicYearId: z.string().uuid(),
        classId: z.string().uuid(),
        sectionId: z.string().uuid(),
        startDate: z.string().optional(),
        dateOfBirth: z.string().optional(),
        gender: z.string().optional(),
      })
      .parse(req.body);
    const student = await people.createStudent({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      ...body,
    });
    res.status(201).json({ student });
  }),
);

peopleRouter.get(
  "/teachers",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        q: z.string().optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
        cursor: z.string().uuid().optional(),
        take: z.coerce.number().int().min(1).max(30).optional(),
      })
      .parse(req.query);
    res.json(await people.listTeachers(getAuth(req).schoolId, query));
  }),
);

peopleRouter.get(
  "/teachers/:teacherId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    const teacher = await people.getTeacher(getAuth(req).schoolId, teacherId);
    res.json({ teacher });
  }),
);

peopleRouter.post(
  "/teachers",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        fullName: z.string().min(2).max(120),
        mobileNumber: z.string().min(1),
        employeeNumber: z.string().optional(),
        dateOfBirth: z.string().optional(),
        gender: z.string().optional(),
      })
      .parse(req.body);
    const teacher = await people.createTeacher({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      fullName: body.fullName,
      mobileNumber: body.mobileNumber,
      employeeNumber: body.employeeNumber,
      dateOfBirth: body.dateOfBirth,
      gender: body.gender,
    });
    res.status(201).json({ teacher });
  }),
);

peopleRouter.patch(
  "/teachers/:teacherId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    const body = z
      .object({
        fullName: z.string().optional(),
        employeeNumber: z.union([z.string(), z.null()]).optional(),
        dateOfBirth: z.union([z.string(), z.null()]).optional(),
        gender: z.union([z.string(), z.null()]).optional(),
      })
      .parse(req.body);
    const teacher = await people.updateTeacher(auth.schoolId, auth.userId, teacherId, body);
    res.json({ teacher });
  }),
);

peopleRouter.patch(
  "/teachers/:teacherId/mobile",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    const body = z.object({ mobileNumber: z.string().min(1) }).parse(req.body);
    const teacher = await people.changeTeacherMobile(
      auth.schoolId,
      auth.userId,
      teacherId,
      body.mobileNumber,
    );
    res.json({ teacher });
  }),
);

peopleRouter.patch(
  "/teachers/:teacherId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    const body = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);
    const teacher = await people.setTeacherAccountStatus(
      auth.schoolId,
      auth.userId,
      teacherId,
      body.status,
    );
    res.json({ teacher });
  }),
);

peopleRouter.get(
  "/teachers/:teacherId/assignments",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    res.json(await people.listTeacherAssignments(getAuth(req).schoolId, teacherId));
  }),
);

peopleRouter.post(
  "/teachers/:teacherId/assignments",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        classId: z.string().uuid(),
        sectionId: z.string().uuid(),
        subjectId: z.string().uuid(),
      })
      .parse(req.body);
    const teacher = await people.addTeacherAssignment(auth.schoolId, auth.userId, teacherId, {
      academicYearId: body.academicYearId,
      classId: body.classId,
      sectionId: body.sectionId,
      subjectId: body.subjectId,
    });
    res.status(201).json({ teacher });
  }),
);

peopleRouter.delete(
  "/teachers/:teacherId/assignments/:assignmentId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const teacherId = z.string().uuid().parse(req.params.teacherId);
    const assignmentId = z.string().uuid().parse(req.params.assignmentId);
    const teacher = await people.removeTeacherAssignment(
      auth.schoolId,
      auth.userId,
      teacherId,
      assignmentId,
    );
    res.json({ teacher });
  }),
);

peopleRouter.patch(
  "/users/:userId/mobile",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({ mobileNumber: z.string(), reason: z.string().optional() })
      .parse(req.body);
    const result = await changeMobileNumber({
      schoolId: auth.schoolId,
      actorUserId: auth.userId,
      targetUserId: req.params.userId as string,
      newMobile: body.mobileNumber,
      reason: body.reason,
    });
    res.json(result);
  }),
);

peopleRouter.patch(
  "/users/:userId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);
    await setUserStatus(auth.schoolId, auth.userId, req.params.userId as string, body.status);
    res.json({ ok: true });
  }),
);
