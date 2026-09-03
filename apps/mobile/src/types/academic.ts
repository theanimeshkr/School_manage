export type AcademicYearStatus = "PLANNING" | "ACTIVE" | "CLOSED";

export type AcademicYear = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: AcademicYearStatus;
  createdAt?: string;
  updatedAt?: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatAcademicDate(iso: string) {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  const day = match[3];
  const month = MONTHS[Number(match[2]) - 1] ?? match[2];
  return `${day} ${month} ${match[1]}`;
}

export function academicYearStatusLabel(status: string) {
  if (status === "PLANNING") return "Upcoming";
  if (status === "ACTIVE") return "Active";
  if (status === "CLOSED") return "Closed";
  return status;
}
