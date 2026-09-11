import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as notices from "./service.js";

export const noticesRouter = Router();
noticesRouter.use(requireAuth);

const audienceSchema = z.enum(["ALL", "STUDENT", "TEACHER"]);

noticesRouter.post(
  "/notices",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        title: z.string(),
        body: z.string(),
        audience: audienceSchema.optional(),
        publish: z.boolean().optional(),
        // legacy thin-API field — map to audience when provided
        role: z.enum(["STUDENT", "TEACHER"]).optional(),
      })
      .parse(req.body);

    const audience = body.audience ?? (body.role ? body.role : "ALL");
    const created = await notices.createNotice(
      { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
      {
        title: body.title,
        body: body.body,
        audience,
        publish: body.publish,
      },
    );
    res.status(201).json({ notice: created });
  }),
);

noticesRouter.get(
  "/notices",
  requireRole("ADMIN", "TEACHER", "STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const query = z
      .object({
        status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED", "ALL"]).optional(),
        cursor: z.string().uuid().optional(),
        take: z.coerce.number().int().min(1).max(50).optional(),
      })
      .parse(req.query);

    res.json(
      await notices.listNotices(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        {
          status: auth.role === "ADMIN" ? query.status : undefined,
          cursor: query.cursor,
          take: query.take,
        },
      ),
    );
  }),
);

noticesRouter.get(
  "/notices/:noticeId",
  requireRole("ADMIN", "TEACHER", "STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const noticeId = z.string().uuid().parse(req.params.noticeId);
    res.json({
      notice: await notices.getNotice(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        noticeId,
      ),
    });
  }),
);

noticesRouter.patch(
  "/notices/:noticeId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const noticeId = z.string().uuid().parse(req.params.noticeId);
    const body = z
      .object({
        title: z.string().optional(),
        body: z.string().optional(),
        audience: audienceSchema.optional(),
      })
      .refine((v) => v.title !== undefined || v.body !== undefined || v.audience !== undefined, {
        message: "At least one field is required",
      })
      .parse(req.body);

    res.json({
      notice: await notices.updateNotice(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        noticeId,
        body,
      ),
    });
  }),
);

noticesRouter.patch(
  "/notices/:noticeId/status",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const noticeId = z.string().uuid().parse(req.params.noticeId);
    const body = z
      .object({
        status: z.enum(["PUBLISHED", "ARCHIVED"]),
      })
      .parse(req.body);

    res.json({
      notice: await notices.setNoticeStatus(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        noticeId,
        body.status,
      ),
    });
  }),
);

noticesRouter.delete(
  "/notices/:noticeId",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const noticeId = z.string().uuid().parse(req.params.noticeId);
    res.json(
      await notices.deleteNotice(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        noticeId,
      ),
    );
  }),
);
