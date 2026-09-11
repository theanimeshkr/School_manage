export type NoticeStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type NoticeAudienceTarget = "ALL" | "STUDENT" | "TEACHER";

export type NoticeItem = {
  id: string;
  title: string;
  body: string;
  status: NoticeStatus;
  audience: NoticeAudienceTarget;
  audiences: Array<{
    id: string;
    role: "STUDENT" | "TEACHER" | "ADMIN" | null;
    classId: string | null;
    sectionId: string | null;
  }>;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
