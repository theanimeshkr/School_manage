import { AppError } from "../http/errors.js";

export function last4(mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  return digits.slice(-4);
}

export function normalizeMobile(input: string): string {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (trimmed.startsWith("+") && digits.length >= 11) return `+${digits}`;
  throw new AppError(400, "Invalid mobile number", "invalid_mobile");
}
