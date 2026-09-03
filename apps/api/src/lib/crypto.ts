import { createHash, randomBytes, randomInt } from "node:crypto";
import { config } from "../config.js";

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hashOtp(code: string, challengeId: string): string {
  return createHash("sha256")
    .update(`${code}:${challengeId}:${config.otpPepper}`)
    .digest("hex");
}

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export function generateFamilyId(): string {
  return randomBytes(16).toString("hex");
}
