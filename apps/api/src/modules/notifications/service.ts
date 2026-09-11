import type { Prisma, Role } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";

type AuthActor = {
  schoolId: string;
  userId: string;
  role: Role;
};

export type NotificationListItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: unknown;
  read: boolean;
  readAt: string | null;
  createdAt: string;
};

function mapNotification(row: {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Prisma.JsonValue | null;
  readAt: Date | null;
  createdAt: Date;
}): NotificationListItem {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    data: row.data ?? null,
    read: row.readAt != null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function ownWhere(actor: AuthActor): Prisma.NotificationWhereInput {
  return { userId: actor.userId, schoolId: actor.schoolId };
}

export async function listNotifications(
  actor: AuthActor,
  query: { cursor?: string; take?: number; unreadOnly?: boolean } = {},
) {
  const take = Math.min(Math.max(query.take ?? 30, 1), 50);
  const where: Prisma.NotificationWhereInput = {
    ...ownWhere(actor),
    ...(query.unreadOnly ? { readAt: null } : {}),
  };

  const rows = await prisma.notification.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    notifications: page.map(mapNotification),
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

export async function getUnreadCount(actor: AuthActor) {
  const count = await prisma.notification.count({
    where: { ...ownWhere(actor), readAt: null },
  });
  return { count };
}

export async function getNotification(actor: AuthActor, notificationId: string) {
  const row = await prisma.notification.findFirst({
    where: { id: notificationId, ...ownWhere(actor) },
  });
  if (!row) {
    throw new AppError(404, "Not found", "not_found");
  }
  return mapNotification(row);
}

export async function markNotificationRead(actor: AuthActor, notificationId: string) {
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, ...ownWhere(actor) },
  });
  if (!existing) {
    throw new AppError(404, "Not found", "not_found");
  }
  if (existing.readAt) {
    return mapNotification(existing);
  }
  const updated = await prisma.notification.update({
    where: { id: existing.id },
    data: { readAt: new Date() },
  });
  return mapNotification(updated);
}

export async function markAllNotificationsRead(actor: AuthActor) {
  const result = await prisma.notification.updateMany({
    where: { ...ownWhere(actor), readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: result.count };
}
