import "dotenv/config";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

export const config = {
  /** Bind address for local/LAN access. Default 0.0.0.0 so phones on Wi‑Fi can reach the API. */
  host: process.env.HOST ?? "0.0.0.0",
  port: Number(process.env.PORT ?? 4000),
  jwtAccessSecret: required("JWT_ACCESS_SECRET"),
  jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? "15m",
  refreshTtlDays: Number(process.env.REFRESH_TTL_DAYS ?? 30),
  otpPepper: required("OTP_PEPPER"),
  otpTtlSeconds: Number(process.env.OTP_TTL_SECONDS ?? 300),
  otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS ?? 5),
  otpResendCooldownSeconds: Number(process.env.OTP_RESEND_COOLDOWN_SECONDS ?? 45),
  otpDevEcho: process.env.OTP_DEV_ECHO === "true",
  smsProvider: process.env.SMS_PROVIDER ?? "dev",
  schoolTimezone: process.env.SCHOOL_TIMEZONE ?? "Asia/Kolkata",
};
