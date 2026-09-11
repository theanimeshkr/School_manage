import type { NoticeStatus, Prisma, Role } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { writeAudit } from "../audit/service.js";

type AuthActor = {
  schoolId: string;
  userId: string;
  role: Role;
};

export type NoticeAudienceTarget = "ALL" | "STUDENT" | "TEACHER";

export type NoticeAudienceItem = {
  id: string;
  role: Role | null;
  classId: string | null;
  sectionId: string | null;
};

export type NoticeListItem = {
  id: string;
  title: string;
  body: string;
  status: NoticeStatus;
  audience: NoticeAudienceTarget;
  audiences: NoticeAudienceItem[];
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function deriveAudience(audiences: Array<{ role: Role | null; classId: string | null; sectionId: string | null }>): NoticeAudienceTarget {
  if (audiences.length === 0) return "ALL";
  const roles = new Set(audiences.map((a) => a.role).filter(Boolean) as Role[]);
  if (roles.size === 1 && roles.has("STUDENT") && audiences.every((a) => !a.classId && !a.sectionId)) {
    return "STUDENT";
  }
  if (roles.size === 1 && roles.has("TEACHER") && audiences.every((a) => !a.classId && !a.sectionId)) {
    return "TEACHER";
  }
  if (roles.has("STUDENT") && !roles.has("TEACHER") && !roles.has("ADMIN")) return "STUDENT";
  if (roles.has("TEACHER") && !roles.has("STUDENT") && !roles.has("ADMIN")) return "TEACHER";
  return "ALL";
}

function mapNotice(row: {
  id: string;
  title: string;
  body: string;
  status: NoticeStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  audiences: Array<{
    id: string;
    role: Role | null;
    classId: string | null;
    sectionId: string | null;
  }>;
}): NoticeListItem {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    status: row.status,
    audience: deriveAudience(row.audiences),
    audiences: row.audiences.map((a) => ({
      id: a.id,
      role: a.role,
      classId: a.classId,
      sectionId: a.sectionId,
    })),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const noticeInclude = {
  audiences: { select: { id: true, role: true, classId: true, sectionId: true } },
} as const;

function audienceCreateData(target: NoticeAudienceTarget) {
  if (target === "ALL") return undefined;
  return { create: [{ role: target }] };
}

function trimTitleBody(input: { title: string; body: string }) {
  const title = input.title.trim();
  const body = input.body.trim();
  if (title.length < 2 || title.length > 200) {
    throw new AppError(400, "Title must be between 2 and 200 characters", "invalid_title");
  }
  if (body.length < 2 || body.length > 10000) {
    throw new AppError(400, "Body must be between 2 and 10000 characters", "invalid_body");
  }
  return { title, body };
}

async function createPublishNotifications(
  schoolId: string,
  notice: { id: string; title: string; body: string },
  audience: NoticeAudienceTarget,
) {
  const users = await prisma.schoolMembership.findMany({
    where: {
      schoolId,
      status: "ACTIVE",
      ...(audience === "ALL" ? { role: { in: ["STUDENT", "TEACHER"] } } : { role: audience }),
    },
    select: { userId: true },
  });
  if (!users.length) return;
  await prisma.notification.createMany({
    data: users.map((u) => ({
      schoolId,
      userId: u.userId,
      type: "NOTICE",
      title: notice.title,
      body: notice.body,
      data: { noticeId: notice.id },
    })),
  });
}

async function consumerVisibilityWhere(actor: AuthActor): Promise<Prisma.NoticeWhereInput> {
  if (actor.role === "ADMIN") {
    return { schoolId: actor.schoolId };
  }

  const base: Prisma.NoticeWhereInput = {
    schoolId: actor.schoolId,
    status: "PUBLISHED",
  };

  if (actor.role === "TEACHER") {
    return {
      ...base,
      OR: [
        { audiences: { none: {} } },
        { audiences: { some: { role: "TEACHER" } } },
      ],
    };
  }

  // STUDENT: school-wide, role STUDENT, or class/section targeting matching active enrollment
  const student = await prisma.student.findFirst({
    where: { schoolId: actor.schoolId, userId: actor.userId, deletedAt: null },
    select: { id: true },
  });
  const enrollment = student
    ? await prisma.enrollment.findFirst({
        where: { schoolId: actor.schoolId, studentId: student.id, status: "ACTIVE" },
        select: { classId: true, sectionId: true },
      })
    : null;

  const audienceOr: Prisma.NoticeWhereInput[] = [
    { audiences: { none: {} } },
    {
      audiences: {
        some: {
          role: "STUDENT",
          classId: null,
          sectionId: null,
        },
      },
    },
  ];

  if (enrollment) {
    audienceOr.push({
      audiences: {
        some: {
          AND: [
            { OR: [{ role: null }, { role: "STUDENT" }] },
            {
              OR: [
                { classId: enrollment.classId, sectionId: null },
                { sectionId: enrollment.sectionId },
                { classId: enrollment.classId, sectionId: enrollment.sectionId },
              ],
            },
          ],
        },
      },
    });
  }

  return { ...base, OR: audienceOr };
}

function canConsumerView(
  actor: AuthActor,
  notice: {
    status: NoticeStatus;
    audiences: Array<{ role: Role | null; classId: string | null; sectionId: string | null }>;
  },
  enrollment: { classId: string; sectionId: string } | null,
): boolean {
  if (actor.role === "ADMIN") return true;
  if (notice.status !== "PUBLISHED") return false;

  if (notice.audiences.length === 0) {
    return actor.role === "STUDENT" || actor.role === "TEACHER";
  }

  return notice.audiences.some((a) => {
    const roleOk = a.role === null || a.role === actor.role;
    if (!roleOk) return false;
    if (!a.classId && !a.sectionId) return true;
    if (actor.role !== "STUDENT" || !enrollment) return false;
    if (a.sectionId && a.sectionId !== enrollment.sectionId) return false;
    if (a.classId && a.classId !== enrollment.classId) return false;
    return true;
  });
}

export async function createNotice(
  actor: AuthActor,
  input: {
    title: string;
    body: string;
    audience?: NoticeAudienceTarget;
    publish?: boolean;
  },
) {
  if (actor.role !== "ADMIN") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const { title, body } = trimTitleBody(input);
  const audience = input.audience ?? "ALL";
  const publish = Boolean(input.publish);

  const created = await prisma.notice.create({
    data: {
      schoolId: actor.schoolId,
      title,
      body,
      status: publish ? "PUBLISHED" : "DRAFT",
      publishedAt: publish ? new Date() : null,
      audiences: audienceCreateData(audience),
    },
    include: noticeInclude,
  });

  if (publish) {
    await createPublishNotifications(actor.schoolId, { id: created.id, title, body }, audience);
  }

  await writeAudit({
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    action: publish ? "notice.published" : "notice.created",
    entityType: "Notice",
    entityId: created.id,
    metadata: { audience, status: created.status },
  });

  // If published at create, also record created? Prefer one event: published covers create+publish.
  // For draft, notice.created. Good.

  return mapNotice(created);
}

export async function listNotices(
  actor: AuthActor,
  query: {
    status?: NoticeStatus | "ALL";
    cursor?: string;
    take?: number;
  } = {},
) {
  const take = Math.min(Math.max(query.take ?? 30, 1), 50);
  const visibility = await consumerVisibilityWhere(actor);

  const where: Prisma.NoticeWhereInput =
    actor.role === "ADMIN"
      ? {
          schoolId: actor.schoolId,
          ...(query.status && query.status !== "ALL" ? { status: query.status } : {}),
        }
      : visibility;

  const rows = await prisma.notice.findMany({
    where,
    include: noticeInclude,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    notices: page.map(mapNotice),
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

export async function getNotice(actor: AuthActor, noticeId: string) {
  const notice = await prisma.notice.findFirst({
    where: { id: noticeId, schoolId: actor.schoolId },
    include: noticeInclude,
  });
  if (!notice) {
    throw new AppError(404, "Not found", "not_found");
  }

  if (actor.role !== "ADMIN") {
    let enrollment: { classId: string; sectionId: string } | null = null;
    if (actor.role === "STUDENT") {
      const student = await prisma.student.findFirst({
        where: { schoolId: actor.schoolId, userId: actor.userId, deletedAt: null },
        select: { id: true },
      });
      if (student) {
        enrollment = await prisma.enrollment.findFirst({
          where: { schoolId: actor.schoolId, studentId: student.id, status: "ACTIVE" },
          select: { classId: true, sectionId: true },
        });
      }
    }
    if (!canConsumerView(actor, notice, enrollment)) {
      throw new AppError(404, "Not found", "not_found");
    }
  }

  return mapNotice(notice);
}

export async function updateNotice(
  actor: AuthActor,
  noticeId: string,
  input: {
    title?: string;
    body?: string;
    audience?: NoticeAudienceTarget;
  },
) {
  if (actor.role !== "ADMIN") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const existing = await prisma.notice.findFirst({
    where: { id: noticeId, schoolId: actor.schoolId },
    include: noticeInclude,
  });
  if (!existing) {
    throw new AppError(404, "Not found", "not_found");
  }
  if (existing.status === "ARCHIVED") {
    throw new AppError(409, "Archived notices cannot be edited", "invalid_status");
  }

  const title = input.title !== undefined ? trimTitleBody({ title: input.title, body: input.body ?? existing.body }).title : existing.title;
  const body = input.body !== undefined ? trimTitleBody({ title: input.title ?? existing.title, body: input.body }).body : existing.body;

  const updated = await prisma.$transaction(async (tx) => {
    if (input.audience) {
      await tx.noticeAudience.deleteMany({ where: { noticeId: existing.id } });
      if (input.audience !== "ALL") {
        await tx.noticeAudience.create({
          data: { noticeId: existing.id, role: input.audience },
        });
      }
    }
    return tx.notice.update({
      where: { id: existing.id },
      data: { title, body },
      include: noticeInclude,
    });
  });

  await writeAudit({
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    action: "notice.updated",
    entityType: "Notice",
    entityId: existing.id,
  });

  return mapNotice(updated);
}

export async function setNoticeStatus(
  actor: AuthActor,
  noticeId: string,
  status: "PUBLISHED" | "ARCHIVED",
) {
  if (actor.role !== "ADMIN") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const existing = await prisma.notice.findFirst({
    where: { id: noticeId, schoolId: actor.schoolId },
    include: noticeInclude,
  });
  if (!existing) {
    throw new AppError(404, "Not found", "not_found");
  }

  if (existing.status === status) {
    return mapNotice(existing);
  }

  if (status === "PUBLISHED") {
    if (existing.status !== "DRAFT") {
      throw new AppError(409, "Only draft notices can be published", "invalid_status");
    }
  } else if (status === "ARCHIVED") {
    if (existing.status !== "DRAFT" && existing.status !== "PUBLISHED") {
      throw new AppError(409, "Only draft or published notices can be archived", "invalid_status");
    }
  }

  const updated = await prisma.notice.update({
    where: { id: existing.id },
    data: {
      status,
      publishedAt:
        status === "PUBLISHED" ? existing.publishedAt ?? new Date() : existing.publishedAt,
    },
    include: noticeInclude,
  });

  if (status === "PUBLISHED") {
    await createPublishNotifications(
      actor.schoolId,
      { id: updated.id, title: updated.title, body: updated.body },
      deriveAudience(updated.audiences),
    );
  }

  await writeAudit({
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    action: status === "PUBLISHED" ? "notice.published" : "notice.archived",
    entityType: "Notice",
    entityId: existing.id,
    metadata: { status },
  });

  return mapNotice(updated);
}

export async function deleteNotice(actor: AuthActor, noticeId: string) {
  if (actor.role !== "ADMIN") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const existing = await prisma.notice.findFirst({
    where: { id: noticeId, schoolId: actor.schoolId },
    select: { id: true, status: true },
  });
  if (!existing) {
    throw new AppError(404, "Not found", "not_found");
  }
  if (existing.status !== "DRAFT") {
    throw new AppError(409, "Only draft notices can be deleted", "invalid_status");
  }

  await prisma.notice.delete({ where: { id: existing.id } });

  await writeAudit({
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    action: "notice.deleted",
    entityType: "Notice",
    entityId: existing.id,
  });

  return { ok: true as const };
}
