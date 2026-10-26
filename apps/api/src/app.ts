import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { errorHandler } from "./http/error-handler.js";
import { academicRouter } from "./modules/academic/routes.js";
import { adminRouter } from "./modules/admin/routes.js";
import { attendanceRouter } from "./modules/attendance/routes.js";
import { enrollmentRouter } from "./modules/enrollment/routes.js";
import { examsRouter } from "./modules/exams/routes.js";
import { identityRouter } from "./modules/identity/routes.js";
import { leaveRouter } from "./modules/leave/routes.js";
import { noticesRouter } from "./modules/notices/routes.js";
import { brandingRouter } from "./modules/branding/routes.js";
import { notificationsRouter } from "./modules/notifications/routes.js";
import { opsRouter } from "./modules/ops/routes.js";
import { peopleRouter } from "./modules/people/routes.js";
import { staffingRouter } from "./modules/staffing/routes.js";
import { teacherRouter } from "./modules/teacher/routes.js";
import { timetableRouter } from "./modules/timetable/routes.js";

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "3mb" }));

  const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "schoolos-api" });
  });

  app.use("/api/v1/auth/otp", otpLimiter);
  app.use("/api/v1/auth", identityRouter);
  app.use("/api/v1", adminRouter);
  app.use("/api/v1", peopleRouter);
  app.use("/api/v1", teacherRouter);
  app.use("/api/v1", academicRouter);
  app.use("/api/v1", enrollmentRouter);
  app.use("/api/v1", staffingRouter);
  app.use("/api/v1", timetableRouter);
  app.use("/api/v1", attendanceRouter);
  app.use("/api/v1", leaveRouter);
  app.use("/api/v1", noticesRouter);
  app.use("/api/v1", brandingRouter);
  app.use("/api/v1", notificationsRouter);
  app.use("/api/v1", examsRouter);
  app.use("/api/v1", opsRouter);

  app.use(errorHandler);
  return app;
}
