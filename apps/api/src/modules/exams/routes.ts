import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { AppError } from "../../http/errors.js";
import { asyncHandler } from "../../http/error-handler.js";
import { teacherCanAccessSection } from "../../auth/staffing.js";

export const examsRouter = Router();
examsRouter.use(requireAuth);

examsRouter.post(
  "/grading-schemes",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        name: z.string(),
        academicYearId: z.string().uuid().optional(),
        bands: z.array(
          z.object({
            label: z.string(),
            minScore: z.number(),
            maxScore: z.number(),
            sortOrder: z.number().optional(),
            points: z.number().optional(),
          }),
        ),
      })
      .parse(req.body);
    const scheme = await prisma.gradingScheme.create({
      data: {
        schoolId: auth.schoolId,
        name: body.name,
        academicYearId: body.academicYearId,
        bands: { create: body.bands },
      },
      include: { bands: true },
    });
    res.status(201).json({ scheme });
  }),
);

examsRouter.get(
  "/grading-schemes",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    res.json({
      schemes: await prisma.gradingScheme.findMany({
        where: { schoolId: getAuth(req).schoolId },
        include: { bands: { orderBy: { sortOrder: "asc" } } },
      }),
    });
  }),
);

examsRouter.post(
  "/exams",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        academicYearId: z.string().uuid(),
        name: z.string().trim().min(1).max(120),
        startsOn: z.string().optional(),
        endsOn: z.string().optional(),
      })
      .parse(req.body);
    const year = await prisma.academicYear.findFirst({
      where: { id: body.academicYearId, schoolId: auth.schoolId },
    });
    if (!year) throw new AppError(404, "Academic year not found", "not_found");
    const exam = await prisma.exam.create({
      data: {
        schoolId: auth.schoolId,
        academicYearId: body.academicYearId,
        name: body.name,
        startsOn: body.startsOn ? new Date(body.startsOn) : undefined,
        endsOn: body.endsOn ? new Date(body.endsOn) : undefined,
      },
    });
    res.status(201).json({ exam });
  }),
);

examsRouter.get(
  "/exams",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const exams = await prisma.exam.findMany({
      where: {
        schoolId: auth.schoolId,
        ...(auth.role === "STUDENT" ? { status: { in: ["PUBLISHED", "LOCKED"] } } : {}),
      },
      include: { papers: { include: { subject: true, class: true, section: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ exams });
  }),
);

examsRouter.post(
  "/exams/:examId/papers",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const examId = z.string().uuid().parse(req.params.examId);
    const body = z
      .object({
        subjectId: z.string().uuid(),
        classId: z.string().uuid(),
        sectionId: z.string().uuid().optional(),
        gradingSchemeId: z.string().uuid().optional(),
        maxMarks: z.number().positive(),
        passingMarks: z.number().nonnegative().optional(),
      })
      .parse(req.body);
    const exam = await prisma.exam.findFirst({ where: { id: examId, schoolId: auth.schoolId } });
    if (!exam) throw new AppError(404, "Exam not found", "not_found");
    const [subject, schoolClass, section, scheme] = await Promise.all([
      prisma.subject.findFirst({ where: { id: body.subjectId, schoolId: auth.schoolId } }),
      prisma.class.findFirst({ where: { id: body.classId, schoolId: auth.schoolId } }),
      body.sectionId
        ? prisma.section.findFirst({
            where: { id: body.sectionId, schoolId: auth.schoolId, classId: body.classId },
          })
        : Promise.resolve(null),
      body.gradingSchemeId
        ? prisma.gradingScheme.findFirst({
            where: { id: body.gradingSchemeId, schoolId: auth.schoolId },
          })
        : Promise.resolve(null),
    ]);
    if (!subject || !schoolClass) throw new AppError(404, "Subject or class not found", "not_found");
    if (body.sectionId && !section) throw new AppError(404, "Section not found", "not_found");
    if (body.gradingSchemeId && !scheme) throw new AppError(404, "Grading scheme not found", "not_found");
    const paper = await prisma.examPaper.create({
      data: { examId, ...body },
    });
    res.status(201).json({ paper });
  }),
);

examsRouter.post(
  "/exams/:examId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const examId = z.string().uuid().parse(req.params.examId);
    const body = z.object({ status: z.enum(["DRAFT", "OPEN", "PUBLISHED", "LOCKED"]) }).parse(req.body);
    const existing = await prisma.exam.findFirst({ where: { id: examId, schoolId: auth.schoolId } });
    if (!existing) throw new AppError(404, "Exam not found", "not_found");
    const exam = await prisma.exam.update({
      where: { id: existing.id },
      data: { status: body.status },
    });
    res.json({ exam });
  }),
);

function gradeFor(score: number, bands: Array<{ label: string; minScore: number; maxScore: number }>) {
  const band = bands.find((b) => score >= b.minScore && score <= b.maxScore);
  return band?.label ?? null;
}

examsRouter.put(
  "/papers/:paperId/marks",
  requireRole("ADMIN", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        entries: z.array(z.object({ enrollmentId: z.string().uuid(), score: z.number() })),
      })
      .parse(req.body);
    const paper = await prisma.examPaper.findFirst({
      where: { id: req.params.paperId as string, exam: { schoolId: auth.schoolId } },
      include: { gradingScheme: { include: { bands: true } }, exam: true },
    });
    if (!paper) throw new AppError(404, "Paper not found", "not_found");
    if (auth.role === "TEACHER" && paper.sectionId) {
      const ok = await teacherCanAccessSection(
        auth.schoolId,
        auth.userId,
        paper.sectionId,
        paper.exam.academicYearId,
      );
      if (!ok) throw new AppError(403, "Forbidden", "forbidden");
    }
    const bands = paper.gradingScheme?.bands ?? [];
    const saved = [];
    for (const entry of body.entries) {
      const mark = await prisma.mark.upsert({
        where: {
          examPaperId_enrollmentId: {
            examPaperId: paper.id,
            enrollmentId: entry.enrollmentId,
          },
        },
        create: {
          examPaperId: paper.id,
          enrollmentId: entry.enrollmentId,
          score: entry.score,
          gradeLabel: gradeFor(entry.score, bands),
          enteredByUserId: auth.userId,
        },
        update: {
          score: entry.score,
          gradeLabel: gradeFor(entry.score, bands),
          enteredByUserId: auth.userId,
        },
      });
      saved.push(mark);
    }
    res.json({ marks: saved });
  }),
);
