import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as leave from "./service.js";

export const leaveRouter = Router();
leaveRouter.use(requireAuth);

leaveRouter.post(
  "/leave-requests",
  requireRole("STUDENT", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        startDate: z.string(),
        endDate: z.string(),
        reason: z.string().min(2).max(1000),
      })
      .parse(req.body);
    const created = await leave.createLeaveRequest(
      { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
      body,
    );
    res.status(201).json({ leave: created });
  }),
);

leaveRouter.get(
  "/leave-requests",
  requireRole("ADMIN", "TEACHER", "STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const query = z
      .object({
        status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED", "ALL"]).optional(),
        requesterType: z.enum(["STUDENT", "TEACHER"]).optional(),
        cursor: z.string().uuid().optional(),
        take: z.coerce.number().int().min(1).max(50).optional(),
      })
      .parse(req.query);
    res.json(
      await leave.listLeaveRequests(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        {
          status: query.status,
          requesterType: auth.role === "ADMIN" ? query.requesterType : undefined,
          cursor: query.cursor,
          take: query.take,
        },
      ),
    );
  }),
);

leaveRouter.get(
  "/leave-requests/:leaveId",
  requireRole("ADMIN", "TEACHER", "STUDENT"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const leaveId = z.string().uuid().parse(req.params.leaveId);
    res.json({
      leave: await leave.getLeaveRequest(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        leaveId,
      ),
    });
  }),
);

leaveRouter.post(
  "/leave-requests/:leaveId/decide",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const leaveId = z.string().uuid().parse(req.params.leaveId);
    const body = z
      .object({
        status: z.enum(["APPROVED", "REJECTED"]),
        note: z.string().max(500).optional(),
      })
      .parse(req.body);
    res.json({
      leave: await leave.decideLeaveRequest(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        leaveId,
        body,
      ),
    });
  }),
);

leaveRouter.post(
  "/leave-requests/:leaveId/cancel",
  requireRole("STUDENT", "TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const leaveId = z.string().uuid().parse(req.params.leaveId);
    res.json({
      leave: await leave.cancelLeaveRequest(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        leaveId,
      ),
    });
  }),
);
