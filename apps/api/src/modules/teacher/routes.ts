import { Router } from "express";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import { getTeacherDashboard } from "./dashboard.service.js";

export const teacherRouter = Router();
teacherRouter.use(requireAuth);

teacherRouter.get(
  "/teacher/dashboard",
  requireRole("TEACHER"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const dashboard = await getTeacherDashboard(auth.schoolId, auth.userId);
    res.json({ dashboard });
  }),
);
