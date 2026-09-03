import type { Role } from "@prisma/client";
import { prisma } from "../../db.js";

export async function writeAudit(
  input: {
    schoolId?: string | null;
    actorUserId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
    ip?: string | null;
  },
  db: Pick<typeof prisma, "auditLog"> = prisma,
) {
  await db.auditLog.create({
    data: {
      schoolId: input.schoolId ?? undefined,
      actorUserId: input.actorUserId ?? undefined,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? undefined,
      metadata: input.metadata as object | undefined,
      ip: input.ip ?? undefined,
    },
  });
}

export function canMarkSection(role: Role): boolean {
  return role === "TEACHER" || role === "ADMIN";
}
