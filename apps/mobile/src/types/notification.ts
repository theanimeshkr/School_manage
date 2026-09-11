export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: unknown;
  read: boolean;
  readAt: string | null;
  createdAt: string;
};
