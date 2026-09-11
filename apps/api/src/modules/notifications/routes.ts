import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as notifications from "./service.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
notificationsRouter.use(requireRole("ADMIN", "TEACHER", "STUDENT"));

notificationsRouter.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const query = z
      .object({
        cursor: z.string().uuid().optional(),
        take: z.coerce.number().int().min(1).max(50).optional(),
        unreadOnly: z
          .enum(["true", "false"])
          .optional()
          .transform((v) => (v === undefined ? undefined : v === "true")),
      })
      .parse(req.query);

    res.json(
      await notifications.listNotifications(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        {
          cursor: query.cursor,
          take: query.take,
          unreadOnly: query.unreadOnly,
        },
      ),
    );
  }),
);

notificationsRouter.get(
  "/notifications/unread-count",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    res.json(
      await notifications.getUnreadCount({
        schoolId: auth.schoolId,
        userId: auth.userId,
        role: auth.role,
      }),
    );
  }),
);

notificationsRouter.post(
  "/notifications/read-all",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    res.json(
      await notifications.markAllNotificationsRead({
        schoolId: auth.schoolId,
        userId: auth.userId,
        role: auth.role,
      }),
    );
  }),
);

notificationsRouter.get(
  "/notifications/:notificationId",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const notificationId = z.string().uuid().parse(req.params.notificationId);
    res.json({
      notification: await notifications.getNotification(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        notificationId,
      ),
    });
  }),
);

notificationsRouter.post(
  "/notifications/:notificationId/read",
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const notificationId = z.string().uuid().parse(req.params.notificationId);
    res.json({
      notification: await notifications.markNotificationRead(
        { schoolId: auth.schoolId, userId: auth.userId, role: auth.role },
        notificationId,
      ),
    });
  }),
);
