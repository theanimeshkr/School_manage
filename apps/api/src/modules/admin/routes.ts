import { Router } from "express";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import { getAdminDashboard } from "./dashboard.service.js";

export const adminRouter = Router();
adminRouter.use(requireAuth);

adminRouter.get(
  "/admin/dashboard",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const dashboard = await getAdminDashboard(getAuth(req).schoolId);
    res.json({ dashboard });
  }),
);
