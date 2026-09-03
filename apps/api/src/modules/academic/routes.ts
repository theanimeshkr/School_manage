import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as academic from "./service.js";

export const academicRouter = Router();
academicRouter.use(requireAuth);

academicRouter.get(
  "/schools/current",
  asyncHandler(async (req, res) => {
    res.json({ school: await academic.getSchool(getAuth(req).schoolId) });
  }),
);

academicRouter.patch(
  "/schools/current",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const body = z.object({ name: z.string().optional(), timezone: z.string().optional() }).parse(req.body);
    res.json({ school: await academic.updateSchool(getAuth(req).schoolId, body) });
  }),
);

academicRouter.get(
  "/academic-years",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        status: z.enum(["PLANNING", "ACTIVE", "CLOSED", "ALL"]).optional(),
      })
      .parse(req.query);
    res.json({ academicYears: await academic.listYears(getAuth(req).schoolId, query) });
  }),
);

academicRouter.post(
  "/academic-years",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        name: z.string(),
        startDate: z.string(),
        endDate: z.string(),
      })
      .parse(req.body);
    const academicYear = await academic.createYear(auth.schoolId, auth.userId, {
      name: body.name,
      startDate: body.startDate,
      endDate: body.endDate,
    });
    res.status(201).json({ academicYear });
  }),
);

academicRouter.get(
  "/academic-years/:academicYearId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const academicYearId = z.string().uuid().parse(req.params.academicYearId);
    const academicYear = await academic.getYear(getAuth(req).schoolId, academicYearId);
    res.json({ academicYear });
  }),
);

academicRouter.patch(
  "/academic-years/:academicYearId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const academicYearId = z.string().uuid().parse(req.params.academicYearId);
    const body = z.object({ status: z.enum(["ACTIVE", "CLOSED"]) }).parse(req.body);
    const academicYear = await academic.setYearStatus(
      auth.schoolId,
      auth.userId,
      academicYearId,
      body.status,
    );
    res.json({ academicYear });
  }),
);

academicRouter.patch(
  "/academic-years/:academicYearId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const academicYearId = z.string().uuid().parse(req.params.academicYearId);
    const body = z
      .object({
        name: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      })
      .parse(req.body);
    const academicYear = await academic.updateYear(auth.schoolId, auth.userId, academicYearId, {
      name: body.name,
      startDate: body.startDate,
      endDate: body.endDate,
    });
    res.json({ academicYear });
  }),
);

academicRouter.get(
  "/classes",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const query = z
      .object({ status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).optional() })
      .parse(req.query);
    res.json({ classes: await academic.listClasses(getAuth(req).schoolId, query) });
  }),
);

academicRouter.post(
  "/classes",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z.object({ name: z.string(), sortOrder: z.number().optional() }).parse(req.body);
    const klass = await academic.createClass(auth.schoolId, auth.userId, {
      name: body.name,
      sortOrder: body.sortOrder,
    });
    res.status(201).json({ class: klass });
  }),
);

academicRouter.get(
  "/classes/:classId/sections",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const classId = z.string().uuid().parse(req.params.classId);
    res.json({ sections: await academic.listSections(getAuth(req).schoolId, classId) });
  }),
);

academicRouter.post(
  "/classes/:classId/sections",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const classId = z.string().uuid().parse(req.params.classId);
    const body = z.object({ name: z.string() }).parse(req.body);
    const section = await academic.createSection(auth.schoolId, auth.userId, classId, {
      name: body.name,
    });
    res.status(201).json({ section });
  }),
);

academicRouter.get(
  "/classes/:classId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const classId = z.string().uuid().parse(req.params.classId);
    res.json({ class: await academic.getClass(getAuth(req).schoolId, classId) });
  }),
);

academicRouter.patch(
  "/classes/:classId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const classId = z.string().uuid().parse(req.params.classId);
    const body = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);
    const klass = await academic.setClassStatus(auth.schoolId, auth.userId, classId, body.status);
    res.json({ class: klass });
  }),
);

academicRouter.patch(
  "/classes/:classId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const classId = z.string().uuid().parse(req.params.classId);
    const body = z.object({ name: z.string().optional() }).parse(req.body);
    const klass = await academic.updateClass(auth.schoolId, auth.userId, classId, {
      name: body.name,
    });
    res.json({ class: klass });
  }),
);

academicRouter.get(
  "/sections/:sectionId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const sectionId = z.string().uuid().parse(req.params.sectionId);
    res.json({ section: await academic.getSection(getAuth(req).schoolId, sectionId) });
  }),
);

academicRouter.patch(
  "/sections/:sectionId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const sectionId = z.string().uuid().parse(req.params.sectionId);
    const body = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);
    const section = await academic.setSectionStatus(
      auth.schoolId,
      auth.userId,
      sectionId,
      body.status,
    );
    res.json({ section });
  }),
);

academicRouter.patch(
  "/sections/:sectionId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const sectionId = z.string().uuid().parse(req.params.sectionId);
    const body = z.object({ name: z.string().optional() }).parse(req.body);
    const section = await academic.updateSection(auth.schoolId, auth.userId, sectionId, {
      name: body.name,
    });
    res.json({ section });
  }),
);

academicRouter.get(
  "/subjects",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        q: z.string().optional(),
        status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).optional(),
      })
      .parse(req.query);
    res.json({ subjects: await academic.listSubjects(getAuth(req).schoolId, query) });
  }),
);

academicRouter.post(
  "/subjects",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z.object({ name: z.string(), code: z.string() }).parse(req.body);
    const subject = await academic.createSubject(auth.schoolId, auth.userId, {
      name: body.name,
      code: body.code,
    });
    res.status(201).json({ subject });
  }),
);

academicRouter.get(
  "/subjects/:subjectId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const subjectId = z.string().uuid().parse(req.params.subjectId);
    res.json({ subject: await academic.getSubject(getAuth(req).schoolId, subjectId) });
  }),
);

academicRouter.patch(
  "/subjects/:subjectId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const subjectId = z.string().uuid().parse(req.params.subjectId);
    const body = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);
    const subject = await academic.setSubjectStatus(
      auth.schoolId,
      auth.userId,
      subjectId,
      body.status,
    );
    res.json({ subject });
  }),
);

academicRouter.patch(
  "/subjects/:subjectId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const subjectId = z.string().uuid().parse(req.params.subjectId);
    const body = z
      .object({
        name: z.string().optional(),
        code: z.string().optional(),
      })
      .parse(req.body);
    const subject = await academic.updateSubject(auth.schoolId, auth.userId, subjectId, {
      name: body.name,
      code: body.code,
    });
    res.json({ subject });
  }),
);
