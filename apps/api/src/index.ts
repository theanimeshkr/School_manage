import { createApp } from "./app.js";
import { config } from "./config.js";
import { prisma } from "./db.js";

const app = createApp();

const server = app.listen(config.port, config.host, () => {
  console.log(`SchoolOS API listening on http://${config.host}:${config.port}`);
});

server.on("error", (error) => {
  console.error(error instanceof Error ? error.message : "Server failed to start");
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error(reason instanceof Error ? reason.message : "Unhandled rejection");
});

process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});
