import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: {
      JWT_ACCESS_SECRET: "test-access-secret-min-32-chars!!",
      OTP_PEPPER: "test-otp-pepper",
      JWT_ACCESS_TTL: "15m",
    },
  },
});
