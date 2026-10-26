import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth, requireRole } from "../../auth/middleware.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as branding from "./service.js";

export const brandingRouter = Router();
brandingRouter.use(requireAuth);

brandingRouter.get(
  "/schools/current/branding",
  asyncHandler(async (req, res) => {
    res.json({ branding: await branding.getBranding(getAuth(req).schoolId) });
  }),
);

brandingRouter.get(
  "/schools/current/branding/image",
  asyncHandler(async (req, res) => {
    const image = await branding.readBrandingImage(getAuth(req).schoolId);
    res.setHeader("Content-Type", image.mime);
    res.setHeader("Cache-Control", "private, max-age=60");
    res.send(image.bytes);
  }),
);

brandingRouter.put(
  "/schools/current/branding",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z
      .object({
        mime: z.string().max(40),
        dataBase64: z.string().min(16).max(2_100_000),
      })
      .parse(req.body);
    const result = await branding.setBranding(auth.schoolId, auth.userId, body);
    res.json({ branding: result });
  }),
);

brandingRouter.delete(
  "/schools/current/branding",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    res.json({ branding: await branding.clearBranding(getAuth(req).schoolId) });
  }),
);
