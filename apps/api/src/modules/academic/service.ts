import { AcademicYearStatus, Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { isoDateOnly, parseCalendarDate } from "../../lib/dates.js";
import { writeAudit } from "../audit/service.js";

const YEAR_NAME_MAX = 40;

function mapYear(row: {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  status: AcademicYearStatus;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    startDate: isoDateOnly(row.startDate),
    endDate: isoDateOnly(row.endDate),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function parseYearName(value: string) {
  const name = value.trim();
  if (name.length < 2 || name.length > YEAR_NAME_MAX) {
    throw new AppError(400, "Enter a valid academic year name", "validation_error");
  }
  return name;
}

function parseYearDates(startDate: string, endDate: string) {
  const start = parseCalendarDate(startDate, "Invalid start date");
  const end = parseCalendarDate(endDate, "Invalid end date");
  if (end.getTime() <= start.getTime()) {
    throw new AppError(400, "End date must be after start date", "validation_error");
  }
  return { start, end };
}

async function assertNoOverlap(
  schoolId: string,
  start: Date,
  end: Date,
  excludeId?: string,
) {
  const overlap = await prisma.academicYear.findFirst({
    where: {
      schoolId,
      startDate: { lte: end },
      endDate: { gte: start },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (overlap) {
    throw new AppError(
      409,
      "This academic year overlaps another year for this school",
      "conflict",
    );
  }
}

export async function listYears(
  schoolId: string,
  query: { status?: "PLANNING" | "ACTIVE" | "CLOSED" | "ALL" } = {},
) {
  const statusFilter = query.status && query.status !== "ALL" ? query.status : undefined;

  const rows = await prisma.academicYear.findMany({
    where: {
      schoolId,
      ...(statusFilter ? { status: statusFilter } : {}),
    },
    orderBy: { startDate: "desc" },
    select: {
      id: true,
      name: true,
      startDate: true,
      endDate: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return rows.map(mapYear);
}

export async function getYear(schoolId: string, academicYearId: string) {
  const row = await prisma.academicYear.findFirst({
    where: { id: academicYearId, schoolId },
    select: {
      id: true,
      name: true,
      startDate: true,
      endDate: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!row) {
    throw new AppError(404, "Academic year not found", "not_found");
  }
  return mapYear(row);
}

export async function createYear(
  schoolId: string,
  actorUserId: string,
  input: { name: string; startDate: string; endDate: string },
) {
  const name = parseYearName(input.name);
  const { start, end } = parseYearDates(input.startDate, input.endDate);
  await assertNoOverlap(schoolId, start, end);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.academicYear.create({
        data: {
          schoolId,
          name,
          startDate: start,
          endDate: end,
          status: "PLANNING",
        },
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "academic_year.created",
          entityType: "AcademicYear",
          entityId: row.id,
          metadata: { name: row.name, startDate: isoDateOnly(start), endDate: isoDateOnly(end) },
        },
        tx,
      );
      return row;
    });
    return mapYear(created);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "An academic year with this name already exists", "conflict");
    }
    throw e;
  }
}

export async function updateYear(
  schoolId: string,
  actorUserId: string,
  academicYearId: string,
  input: { name?: string; startDate?: string; endDate?: string },
) {
  const existing = await prisma.academicYear.findFirst({
    where: { id: academicYearId, schoolId },
  });
  if (!existing) {
    throw new AppError(404, "Academic year not found", "not_found");
  }
  if (existing.status === "CLOSED") {
    throw new AppError(400, "A closed academic year cannot be edited", "invalid_academic_year");
  }

  const data: { name?: string; startDate?: Date; endDate?: Date } = {};
  const changed: string[] = [];

  if (input.name !== undefined) {
    const name = parseYearName(input.name);
    if (name !== existing.name) {
      data.name = name;
      changed.push("name");
    }
  }

  const wantsDateChange = input.startDate !== undefined || input.endDate !== undefined;
  if (wantsDateChange) {
    if (existing.status === "ACTIVE") {
      throw new AppError(
        400,
        "Dates for an active academic year cannot be changed",
        "invalid_academic_year",
      );
    }
    const start = input.startDate
      ? parseCalendarDate(input.startDate, "Invalid start date")
      : existing.startDate;
    const end = input.endDate
      ? parseCalendarDate(input.endDate, "Invalid end date")
      : existing.endDate;
    if (end.getTime() <= start.getTime()) {
      throw new AppError(400, "End date must be after start date", "validation_error");
    }
    if (isoDateOnly(start) !== isoDateOnly(existing.startDate)) {
      data.startDate = start;
      changed.push("startDate");
    }
    if (isoDateOnly(end) !== isoDateOnly(existing.endDate)) {
      data.endDate = end;
      changed.push("endDate");
    }
    if (data.startDate || data.endDate) {
      await assertNoOverlap(
        schoolId,
        data.startDate ?? existing.startDate,
        data.endDate ?? existing.endDate,
        existing.id,
      );
    }
  }

  if (changed.length === 0) {
    return mapYear(existing);
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.academicYear.update({
        where: { id: existing.id },
        data,
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "academic_year.update",
          entityType: "AcademicYear",
          entityId: row.id,
          metadata: { fields: changed },
        },
        tx,
      );
      return row;
    });
    return mapYear(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "An academic year with this name already exists", "conflict");
    }
    throw e;
  }
}

const ALLOWED_TRANSITIONS: Record<AcademicYearStatus, AcademicYearStatus[]> = {
  PLANNING: ["ACTIVE"],
  ACTIVE: ["CLOSED"],
  CLOSED: [],
};

export async function setYearStatus(
  schoolId: string,
  actorUserId: string,
  academicYearId: string,
  status: "ACTIVE" | "CLOSED",
) {
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM "School" WHERE id = ${schoolId}::uuid FOR UPDATE`);

    const existing = await tx.academicYear.findFirst({
      where: { id: academicYearId, schoolId },
    });
    if (!existing) {
      throw new AppError(404, "Academic year not found", "not_found");
    }
    if (existing.status === status) {
      return existing;
    }
    if (!ALLOWED_TRANSITIONS[existing.status].includes(status)) {
      throw new AppError(400, "This status change is not allowed", "invalid_transition");
    }

    if (status === "ACTIVE") {
      const otherActive = await tx.academicYear.findFirst({
        where: { schoolId, status: "ACTIVE", id: { not: existing.id } },
        select: { id: true },
      });
      if (otherActive) {
        throw new AppError(
          409,
          "This school already has an active academic year",
          "conflict",
        );
      }
    }

    const row = await tx.academicYear.update({
      where: { id: existing.id },
      data: { status },
    });

    await writeAudit(
      {
        schoolId,
        actorUserId,
        action: status === "ACTIVE" ? "academic_year.activated" : "academic_year.closed",
        entityType: "AcademicYear",
        entityId: row.id,
        metadata: { from: existing.status, to: status, name: row.name },
      },
      tx,
    );
    return row;
  });

  return mapYear(updated);
}

export async function listClasses(
  schoolId: string,
  query: { status?: "ACTIVE" | "INACTIVE" | "ALL" } = {},
) {
  const classStatus = query.status && query.status !== "ALL" ? query.status : undefined;
  const includeInactive = query.status === "ALL";

  const rows = await prisma.class.findMany({
    where: {
      schoolId,
      ...(includeInactive ? {} : { status: classStatus ?? "ACTIVE" }),
    },
    select: {
      id: true,
      name: true,
      status: true,
      sections: {
        ...(includeInactive ? {} : { where: { status: "ACTIVE" as const } }),
        orderBy: { name: "asc" as const },
        select: { id: true, name: true, status: true },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return rows.map(mapClass);
}

function mapClass(row: {
  id: string;
  name: string;
  status: string;
  sections: Array<{ id: string; name: string; status: string }>;
}) {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    sectionCount: row.sections.length,
    sections: row.sections.map((section) => ({
      id: section.id,
      name: section.name,
      status: section.status,
    })),
  };
}

function parseCatalogName(value: string, label: string) {
  const name = value.trim();
  if (name.length < 1 || name.length > 40) {
    throw new AppError(400, `Enter a valid ${label} name`, "validation_error");
  }
  return name;
}

export async function getClass(schoolId: string, classId: string) {
  const row = await prisma.class.findFirst({
    where: { id: classId, schoolId },
    select: {
      id: true,
      name: true,
      status: true,
      sections: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, status: true },
      },
    },
  });
  if (!row) {
    throw new AppError(404, "Class not found", "not_found");
  }
  return mapClass(row);
}

export async function createClass(
  schoolId: string,
  actorUserId: string,
  input: { name: string; sortOrder?: number },
) {
  const name = parseCatalogName(input.name, "class");
  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.class.create({
        data: {
          schoolId,
          name,
          sortOrder: input.sortOrder ?? 0,
          status: "ACTIVE",
        },
        select: { id: true, name: true, status: true },
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "class.create",
          entityType: "Class",
          entityId: row.id,
          metadata: { name: row.name },
        },
        tx,
      );
      return row;
    });
    return mapClass({ ...created, sections: [] });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A class with this name already exists", "conflict");
    }
    throw e;
  }
}

export async function updateClass(
  schoolId: string,
  actorUserId: string,
  classId: string,
  input: { name?: string },
) {
  const existing = await prisma.class.findFirst({
    where: { id: classId, schoolId },
    select: {
      id: true,
      name: true,
      status: true,
      sections: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, status: true },
      },
    },
  });
  if (!existing) {
    throw new AppError(404, "Class not found", "not_found");
  }

  if (input.name === undefined) {
    return mapClass(existing);
  }
  const name = parseCatalogName(input.name, "class");
  if (name === existing.name) {
    return mapClass(existing);
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.class.update({
        where: { id: existing.id },
        data: { name },
        select: {
          id: true,
          name: true,
          status: true,
          sections: {
            orderBy: { name: "asc" },
            select: { id: true, name: true, status: true },
          },
        },
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "class.update",
          entityType: "Class",
          entityId: row.id,
          metadata: { fields: ["name"] },
        },
        tx,
      );
      return row;
    });
    return mapClass(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A class with this name already exists", "conflict");
    }
    throw e;
  }
}

export async function setClassStatus(
  schoolId: string,
  actorUserId: string,
  classId: string,
  status: "ACTIVE" | "INACTIVE",
) {
  const existing = await prisma.class.findFirst({
    where: { id: classId, schoolId },
    select: { id: true, name: true, status: true },
  });
  if (!existing) {
    throw new AppError(404, "Class not found", "not_found");
  }
  if (existing.status === status) {
    return getClass(schoolId, classId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.class.update({
      where: { id: existing.id },
      data: { status },
    });
    await writeAudit(
      {
        schoolId,
        actorUserId,
        action: status === "ACTIVE" ? "class.activated" : "class.deactivated",
        entityType: "Class",
        entityId: existing.id,
        metadata: { name: existing.name, from: existing.status, to: status },
      },
      tx,
    );
  });

  return getClass(schoolId, classId);
}

function mapSection(row: { id: string; name: string; status: string; classId: string }) {
  return {
    id: row.id,
    classId: row.classId,
    name: row.name,
    status: row.status,
  };
}

export async function listSections(schoolId: string, classId: string) {
  const klass = await prisma.class.findFirst({
    where: { id: classId, schoolId },
    select: { id: true },
  });
  if (!klass) {
    throw new AppError(404, "Class not found", "not_found");
  }
  const rows = await prisma.section.findMany({
    where: { classId: klass.id, schoolId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, status: true, classId: true },
  });
  return rows.map(mapSection);
}

export async function getSection(schoolId: string, sectionId: string) {
  const row = await prisma.section.findFirst({
    where: { id: sectionId, schoolId },
    select: {
      id: true,
      name: true,
      status: true,
      classId: true,
      class: { select: { name: true, status: true } },
    },
  });
  if (!row) {
    throw new AppError(404, "Section not found", "not_found");
  }
  return {
    ...mapSection(row),
    className: row.class.name,
    classStatus: row.class.status,
  };
}

export async function createSection(
  schoolId: string,
  actorUserId: string,
  classId: string,
  input: { name: string },
) {
  const klass = await prisma.class.findFirst({
    where: { id: classId, schoolId },
  });
  if (!klass) {
    throw new AppError(404, "Class not found", "not_found");
  }
  if (klass.status !== "ACTIVE") {
    throw new AppError(400, "This class is not active", "invalid_class");
  }

  const name = parseCatalogName(input.name, "section");
  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.section.create({
        data: {
          schoolId,
          classId: klass.id,
          name,
          status: "ACTIVE",
        },
        select: { id: true, name: true, status: true, classId: true },
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "section.create",
          entityType: "Section",
          entityId: row.id,
          metadata: { name: row.name, classId: klass.id },
        },
        tx,
      );
      return row;
    });
    return mapSection(created);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A section with this name already exists in this class", "conflict");
    }
    throw e;
  }
}

export async function updateSection(
  schoolId: string,
  actorUserId: string,
  sectionId: string,
  input: { name?: string },
) {
  const existing = await prisma.section.findFirst({
    where: { id: sectionId, schoolId },
    select: {
      id: true,
      name: true,
      status: true,
      classId: true,
      class: { select: { name: true, status: true } },
    },
  });
  if (!existing) {
    throw new AppError(404, "Section not found", "not_found");
  }
  if (input.name === undefined) {
    return {
      ...mapSection(existing),
      className: existing.class.name,
      classStatus: existing.class.status,
    };
  }
  const name = parseCatalogName(input.name, "section");
  if (name === existing.name) {
    return {
      ...mapSection(existing),
      className: existing.class.name,
      classStatus: existing.class.status,
    };
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.section.update({
        where: { id: existing.id },
        data: { name },
        select: {
          id: true,
          name: true,
          status: true,
          classId: true,
          class: { select: { name: true, status: true } },
        },
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "section.update",
          entityType: "Section",
          entityId: row.id,
          metadata: { fields: ["name"] },
        },
        tx,
      );
      return row;
    });
    return {
      ...mapSection(updated),
      className: updated.class.name,
      classStatus: updated.class.status,
    };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A section with this name already exists in this class", "conflict");
    }
    throw e;
  }
}

export async function setSectionStatus(
  schoolId: string,
  actorUserId: string,
  sectionId: string,
  status: "ACTIVE" | "INACTIVE",
) {
  const existing = await prisma.section.findFirst({
    where: { id: sectionId, schoolId },
    select: { id: true, name: true, status: true },
  });
  if (!existing) {
    throw new AppError(404, "Section not found", "not_found");
  }
  if (existing.status === status) {
    return getSection(schoolId, sectionId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.section.update({
      where: { id: existing.id },
      data: { status },
    });
    await writeAudit(
      {
        schoolId,
        actorUserId,
        action: status === "ACTIVE" ? "section.activated" : "section.deactivated",
        entityType: "Section",
        entityId: existing.id,
        metadata: { name: existing.name, from: existing.status, to: status },
      },
      tx,
    );
  });

  return getSection(schoolId, sectionId);
}

export async function listSubjects(
  schoolId: string,
  query: { q?: string; status?: "ACTIVE" | "INACTIVE" | "ALL" } = {},
) {
  const statusFilter = query.status && query.status !== "ALL" ? query.status : undefined;
  const includeInactive = query.status === "ALL";
  const q = query.q?.trim();

  const rows = await prisma.subject.findMany({
    where: {
      schoolId,
      ...(includeInactive ? {} : { status: statusFilter ?? "ACTIVE" }),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      code: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return rows.map(mapSubject);
}

function mapSubject(row: {
  id: string;
  name: string;
  code: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function parseSubjectName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) {
    throw new AppError(400, "Enter a valid subject name", "validation_error");
  }
  return name;
}

function parseSubjectCode(value: string) {
  const code = value.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(code)) {
    throw new AppError(400, "Enter a valid subject code", "validation_error");
  }
  return code;
}

export async function getSubject(schoolId: string, subjectId: string) {
  const row = await prisma.subject.findFirst({
    where: { id: subjectId, schoolId },
    select: {
      id: true,
      name: true,
      code: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!row) {
    throw new AppError(404, "Subject not found", "not_found");
  }
  return mapSubject(row);
}

export async function createSubject(
  schoolId: string,
  actorUserId: string,
  input: { name: string; code: string },
) {
  const name = parseSubjectName(input.name);
  const code = parseSubjectCode(input.code);
  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.subject.create({
        data: { schoolId, name, code, status: "ACTIVE" },
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "subject.created",
          entityType: "Subject",
          entityId: row.id,
          metadata: { name: row.name, code: row.code },
        },
        tx,
      );
      return row;
    });
    return mapSubject(created);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A subject with this code already exists", "conflict");
    }
    throw e;
  }
}

export async function updateSubject(
  schoolId: string,
  actorUserId: string,
  subjectId: string,
  input: { name?: string; code?: string },
) {
  const existing = await prisma.subject.findFirst({
    where: { id: subjectId, schoolId },
  });
  if (!existing) {
    throw new AppError(404, "Subject not found", "not_found");
  }

  const data: { name?: string; code?: string } = {};
  const changed: string[] = [];
  if (input.name !== undefined) {
    const name = parseSubjectName(input.name);
    if (name !== existing.name) {
      data.name = name;
      changed.push("name");
    }
  }
  if (input.code !== undefined) {
    const code = parseSubjectCode(input.code);
    if (code !== existing.code) {
      data.code = code;
      changed.push("code");
    }
  }

  if (changed.length === 0) {
    return mapSubject(existing);
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.subject.update({
        where: { id: existing.id },
        data,
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "subject.updated",
          entityType: "Subject",
          entityId: row.id,
          metadata: { fields: changed },
        },
        tx,
      );
      return row;
    });
    return mapSubject(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A subject with this code already exists", "conflict");
    }
    throw e;
  }
}

export async function setSubjectStatus(
  schoolId: string,
  actorUserId: string,
  subjectId: string,
  status: "ACTIVE" | "INACTIVE",
) {
  const existing = await prisma.subject.findFirst({
    where: { id: subjectId, schoolId },
    select: {
      id: true,
      name: true,
      code: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!existing) {
    throw new AppError(404, "Subject not found", "not_found");
  }
  if (existing.status === status) {
    return mapSubject(existing);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.subject.update({
      where: { id: existing.id },
      data: { status },
    });
    await writeAudit(
      {
        schoolId,
        actorUserId,
        action: status === "ACTIVE" ? "subject.activated" : "subject.deactivated",
        entityType: "Subject",
        entityId: row.id,
        metadata: { name: existing.name, code: existing.code, from: existing.status, to: status },
      },
      tx,
    );
    return row;
  });

  return mapSubject(updated);
}

export async function getSchool(schoolId: string) {
  return prisma.school.findUniqueOrThrow({ where: { id: schoolId } });
}

export async function updateSchool(
  schoolId: string,
  data: { name?: string; timezone?: string },
) {
  return prisma.school.update({ where: { id: schoolId }, data });
}
