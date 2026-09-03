import { MembershipStatus, Prisma, Role, UserStatus } from "@prisma/client";
import { config } from "../../config.js";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { createOtpPort } from "../../integrations/otp/index.js";
import {
  generateFamilyId,
  generateOtpCode,
  generateRefreshToken,
  hashOtp,
  hashSecret,
} from "../../lib/crypto.js";
import { last4, normalizeMobile } from "../../lib/mobile.js";
import { signAccessToken, signPickToken } from "../../auth/tokens.js";
import { writeAudit } from "../audit/service.js";

const otp = createOtpPort();
const GENERIC_OTP_MESSAGE = "If this number is registered, an OTP has been sent.";

function addSeconds(date: Date, seconds: number) {
  return new Date(date.getTime() + seconds * 1000);
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export async function requestLoginOtp(rawMobile: string, ip?: string) {
  const mobileNumber = normalizeMobile(rawMobile);
  const now = new Date();

  const recent = await prisma.otpChallenge.findFirst({
    where: {
      mobileNumber,
      purpose: "LOGIN",
      createdAt: { gt: addSeconds(now, -config.otpResendCooldownSeconds) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent && !recent.consumedAt) {
    throw new AppError(429, "Please wait before requesting another OTP", "otp_cooldown");
  }

  const user = await prisma.user.findUnique({ where: { mobileNumber } });
  const shouldSend = Boolean(user && user.status === UserStatus.ACTIVE);

  if (shouldSend && user) {
    const code = generateOtpCode();
    const challenge = await prisma.otpChallenge.create({
      data: {
        userId: user.id,
        mobileNumber,
        purpose: "LOGIN",
        expiresAt: addSeconds(now, config.otpTtlSeconds),
        maxAttempts: config.otpMaxAttempts,
      },
    });
    const codeHash = hashOtp(code, challenge.id);
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { codeHash },
    });
    await otp.start(mobileNumber, code);
    await writeAudit({
      actorUserId: user.id,
      action: "otp.request",
      entityType: "User",
      entityId: user.id,
      ip,
    });
    return {
      message: GENERIC_OTP_MESSAGE,
      devOtp: config.otpDevEcho ? code : undefined,
    };
  }

  await writeAudit({
    action: "otp.request",
    entityType: "User",
    entityId: null,
    metadata: { result: "no_send" },
    ip,
  });
  return { message: GENERIC_OTP_MESSAGE, devOtp: undefined };
}

export async function verifyLoginOtp(rawMobile: string, code: string, ip?: string) {
  const mobileNumber = normalizeMobile(rawMobile);
  const challenge = await prisma.otpChallenge.findFirst({
    where: { mobileNumber, purpose: "LOGIN", consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  const fail = () => {
    throw new AppError(401, "Invalid or expired OTP", "invalid_or_expired");
  };

  if (!challenge || !challenge.codeHash) fail();
  if (challenge!.expiresAt < new Date()) fail();
  if (challenge!.attemptCount >= challenge!.maxAttempts) {
    throw new AppError(429, "Too many attempts", "otp_locked");
  }

  const incoming = hashOtp(code, challenge!.id);
  if (incoming !== challenge!.codeHash) {
    await prisma.otpChallenge.update({
      where: { id: challenge!.id },
      data: { attemptCount: { increment: 1 } },
    });
    fail();
  }

  const user = await prisma.user.findUnique({
    where: { mobileNumber },
    include: {
      memberships: {
        where: { status: MembershipStatus.ACTIVE },
        include: { school: true },
      },
    },
  });
  if (!user || user.status !== UserStatus.ACTIVE) fail();

  await prisma.otpChallenge.update({
    where: { id: challenge!.id },
    data: { consumedAt: new Date() },
  });
  await prisma.user.update({
    where: { id: user!.id },
    data: { mobileVerified: true },
  });
  await writeAudit({
    actorUserId: user!.id,
    action: "otp.verify",
    entityType: "User",
    entityId: user!.id,
    ip,
  });

  const memberships = user!.memberships.map((m) => ({
    membershipId: m.id,
    schoolId: m.schoolId,
    schoolName: m.school.name,
    schoolCode: m.school.code,
    role: m.role,
  }));

  if (memberships.length === 1) {
    const session = await issueSession(user!.id, memberships[0]!.membershipId, ip);
    return { memberships, session, pickToken: null };
  }

  return { memberships, session: null, pickToken: signPickToken(user!.id) };
}

export async function issueSession(userId: string, membershipId: string, ip?: string) {
  const membership = await prisma.schoolMembership.findFirst({
    where: {
      id: membershipId,
      userId,
      status: MembershipStatus.ACTIVE,
      user: { status: UserStatus.ACTIVE },
    },
    include: { school: true, user: true },
  });
  if (!membership) throw new AppError(403, "Forbidden", "forbidden");

  const refresh = generateRefreshToken();
  const familyId = generateFamilyId();
  await prisma.refreshSession.create({
    data: {
      userId,
      membershipId,
      tokenHash: hashSecret(refresh),
      familyId,
      expiresAt: addDays(new Date(), config.refreshTtlDays),
    },
  });

  const accessToken = signAccessToken({
    sub: userId,
    sid: membership.schoolId,
    mid: membership.id,
    role: membership.role,
  });

  await writeAudit({
    schoolId: membership.schoolId,
    actorUserId: userId,
    action: "session.issue",
    entityType: "SchoolMembership",
    entityId: membership.id,
    ip,
  });

  return {
    accessToken,
    refreshToken: refresh,
    membership: {
      membershipId: membership.id,
      schoolId: membership.schoolId,
      schoolName: membership.school.name,
      schoolCode: membership.school.code,
      timezone: membership.school.timezone,
      role: membership.role,
    },
  };
}

export async function refreshSession(refreshToken: string) {
  const tokenHash = hashSecret(refreshToken);
  const existing = await prisma.refreshSession.findUnique({
    where: { tokenHash },
  });
  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    throw new AppError(401, "Unauthorized", "unauthorized");
  }

  const next = generateRefreshToken();
  await prisma.$transaction([
    prisma.refreshSession.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    }),
    prisma.refreshSession.create({
      data: {
        userId: existing.userId,
        membershipId: existing.membershipId,
        tokenHash: hashSecret(next),
        familyId: existing.familyId,
        expiresAt: addDays(new Date(), config.refreshTtlDays),
      },
    }),
  ]);

  return issueAccessOnly(existing.userId, existing.membershipId, next);
}

async function issueAccessOnly(userId: string, membershipId: string, refreshToken: string) {
  const membership = await prisma.schoolMembership.findFirstOrThrow({
    where: { id: membershipId, userId },
    include: { school: true, user: true },
  });
  if (
    membership.status !== MembershipStatus.ACTIVE ||
    membership.user.status !== UserStatus.ACTIVE
  ) {
    throw new AppError(401, "Unauthorized", "unauthorized");
  }
  const accessToken = signAccessToken({
    sub: userId,
    sid: membership.schoolId,
    mid: membership.id,
    role: membership.role,
  });
  return {
    accessToken,
    refreshToken,
    membership: {
      membershipId: membership.id,
      schoolId: membership.schoolId,
      schoolName: membership.school.name,
      schoolCode: membership.school.code,
      timezone: membership.school.timezone,
      role: membership.role,
    },
  };
}

export async function logout(refreshToken: string, userId: string) {
  const tokenHash = hashSecret(refreshToken);
  const session = await prisma.refreshSession.findUnique({ where: { tokenHash } });
  if (!session || session.userId !== userId) return;
  await prisma.refreshSession.updateMany({
    where: { familyId: session.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllSessions(userId: string) {
  await prisma.refreshSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getMe(userId: string, schoolId: string, role: Role) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      mobileNumber: true,
      mobileVerified: true,
      status: true,
    },
  });
  const student =
    role === "STUDENT"
      ? await prisma.student.findFirst({
          where: { userId, schoolId, status: "ACTIVE" },
        })
      : null;
  const teacher =
    role === "TEACHER" || role === "ADMIN"
      ? await prisma.teacher.findFirst({
          where: { userId, schoolId },
        })
      : null;
  const school = await prisma.school.findUniqueOrThrow({ where: { id: schoolId } });
  return { user, school, student, teacher, role };
}

export async function changeMobileNumber(input: {
  schoolId: string;
  actorUserId: string;
  targetUserId: string;
  newMobile: string;
  reason?: string;
  audit?: {
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
  };
}) {
  const newNumber = normalizeMobile(input.newMobile);
  const target = await prisma.user.findUnique({ where: { id: input.targetUserId } });
  if (!target) throw new AppError(404, "User not found", "not_found");
  if (target.mobileNumber === newNumber) {
    throw new AppError(400, "Mobile number is unchanged", "unchanged");
  }
  const taken = await prisma.user.findUnique({ where: { mobileNumber: newNumber } });
  if (taken && taken.id !== target.id) {
    throw new AppError(409, "This mobile number is already assigned", "conflict");
  }

  const previous = target.mobileNumber;
  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: target.id },
        data: { mobileNumber: newNumber, mobileVerified: false },
      }),
      prisma.mobileNumberChange.create({
        data: {
          schoolId: input.schoolId,
          actorUserId: input.actorUserId,
          targetUserId: target.id,
          previousLast4: last4(previous),
          newLast4: last4(newNumber),
          previousNumber: previous,
          newNumber,
          reason: input.reason,
        },
      }),
      prisma.refreshSession.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "This mobile number is already assigned", "conflict");
    }
    throw e;
  }

  const audit = input.audit ?? {
    action: "user.mobile_change",
    entityType: "User",
    entityId: target.id,
    metadata: { previousLast4: last4(previous), newLast4: last4(newNumber) },
  };

  await writeAudit({
    schoolId: input.schoolId,
    actorUserId: input.actorUserId,
    action: audit.action,
    entityType: audit.entityType,
    entityId: audit.entityId,
    metadata: audit.metadata,
  });

  return { userId: target.id, mobileLast4: last4(newNumber) };
}

export async function setUserStatus(
  schoolId: string,
  actorUserId: string,
  targetUserId: string,
  status: UserStatus,
) {
  const membership = await prisma.schoolMembership.findFirst({
    where: { schoolId, userId: targetUserId },
  });
  if (!membership) throw new AppError(404, "User not found", "not_found");
  await prisma.user.update({ where: { id: targetUserId }, data: { status } });
  if (status === UserStatus.INACTIVE) {
    await revokeAllSessions(targetUserId);
  }
  await writeAudit({
    schoolId,
    actorUserId,
    action: "user.status",
    entityType: "User",
    entityId: targetUserId,
    metadata: { status },
  });
}
