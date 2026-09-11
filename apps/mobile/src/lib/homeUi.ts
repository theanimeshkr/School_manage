import type { Weekday } from "../types/timetable";

const WEEKDAY_FROM_SHORT: Record<string, Weekday> = {
  Mon: "MON",
  Tue: "TUE",
  Wed: "WED",
  Thu: "THU",
  Fri: "FRI",
  Sat: "SAT",
  Sun: "SUN",
};

export function greetingLabel(timeZone: string) {
  const hourRaw = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  const hour = Number(hourRaw);
  if (Number.isFinite(hour) && hour < 12) return "Good morning";
  if (Number.isFinite(hour) && hour < 17) return "Good afternoon";
  return "Good evening";
}

export function firstName(fullName: string) {
  const part = fullName.trim().split(/\s+/)[0];
  return part || fullName;
}

export function todayWeekday(timeZone: string): Weekday {
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(new Date());
  return WEEKDAY_FROM_SHORT[short] ?? "MON";
}

export function formatClockTime(value: string) {
  const match = value.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return value;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}
