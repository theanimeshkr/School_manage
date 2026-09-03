import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import { prisma } from "../db.js";
import { AppError } from "../http/errors.js";
import { verifyAccessToken } from "./tokens.js";

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new AppError(401, "Unauthorized", "unauthorized");
    }
    const claims = verifyAccessToken(header.slice(7));
    const membership = await prisma.schoolMembership.findUnique({
      where: { id: claims.mid },
      include: { user: true },
    });
    if (
      !membership ||
      membership.userId !== claims.sub ||
      membership.schoolId !== claims.sid ||
      membership.status !== "ACTIVE" ||
      membership.user.status !== "ACTIVE"
    ) {
      throw new AppError(401, "Unauthorized", "unauthorized");
    }
    req.auth = {
      userId: membership.userId,
      schoolId: membership.schoolId,
      membershipId: membership.id,
      role: membership.role,
      userStatus: membership.user.status,
      membershipStatus: membership.status,
    };
    next();
  } catch (e) {
    next(e instanceof AppError ? e : new AppError(401, "Unauthorized", "unauthorized"));
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      next(new AppError(403, "Forbidden", "forbidden"));
      return;
    }
    next();
  };
}
