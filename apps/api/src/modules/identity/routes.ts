import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../auth/context.js";
import { requireAuth } from "../../auth/middleware.js";
import { verifyPickToken } from "../../auth/tokens.js";
import { AppError } from "../../http/errors.js";
import { asyncHandler } from "../../http/error-handler.js";
import * as identity from "./service.js";

export const identityRouter = Router();

const mobileBody = z.object({
  mobileNumber: z.string().min(8).max(20),
});

identityRouter.post(
  "/otp/request",
  asyncHandler(async (req, res) => {
    const body = mobileBody.parse(req.body);
    const result = await identity.requestLoginOtp(body.mobileNumber, req.ip);
    res.json(result);
  }),
);

identityRouter.post(
  "/otp/verify",
  asyncHandler(async (req, res) => {
    const body = mobileBody.extend({ code: z.string().length(6) }).parse(req.body);
    const result = await identity.verifyLoginOtp(body.mobileNumber, body.code, req.ip);
    res.json(result);
  }),
);

identityRouter.post(
  "/session/select",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        pickToken: z.string().min(20),
        membershipId: z.string().uuid(),
      })
      .parse(req.body);
    let userId: string;
    try {
      userId = verifyPickToken(body.pickToken);
    } catch {
      throw new AppError(401, "Unauthorized", "unauthorized");
    }
    const session = await identity.issueSession(userId, body.membershipId, req.ip);
    res.json({ session });
  }),
);

identityRouter.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const body = z.object({ refreshToken: z.string().min(20) }).parse(req.body);
    const session = await identity.refreshSession(body.refreshToken);
    res.json({ session });
  }),
);

identityRouter.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z.object({ refreshToken: z.string() }).parse(req.body);
    await identity.logout(body.refreshToken, getAuth(req).userId);
    res.json({ ok: true });
  }),
);

identityRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const me = await identity.getMe(auth.userId, auth.schoolId, auth.role);
    res.json(me);
  }),
);

identityRouter.post(
  "/switch-membership",
  requireAuth,
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const body = z.object({ membershipId: z.string().uuid() }).parse(req.body);
    const session = await identity.issueSession(auth.userId, body.membershipId, req.ip);
    res.json({ session });
  }),
);
