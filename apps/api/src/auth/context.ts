import type { MembershipStatus, Role, UserStatus } from "@prisma/client";
import type { Request } from "express";

export type AuthContext = {
  userId: string;
  schoolId: string;
  membershipId: string;
  role: Role;
  userStatus: UserStatus;
  membershipStatus: MembershipStatus;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function getAuth(req: Request): AuthContext {
  if (!req.auth) {
    throw new Error("Unauthenticated");
  }
  return req.auth;
}
