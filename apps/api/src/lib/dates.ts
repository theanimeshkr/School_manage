import { AppError } from "../http/errors.js";

/** Calendar date YYYY-MM-DD in a school IANA timezone. */
export function calendarDateInTimeZone(timeZone: string, at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

export function utcDateOnly(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

/** Serialize a DATE column as YYYY-MM-DD without local timezone shift. */
export function isoDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function parseCalendarDate(value: string, message = "Invalid date"): Date {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new AppError(400, message, "invalid_date");
  }
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const date = utcDateOnly(iso);
  if (Number.isNaN(date.getTime()) || isoDateOnly(date) !== iso) {
    throw new AppError(400, message, "invalid_date");
  }
  return date;
}

export function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

