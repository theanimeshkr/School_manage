import { config } from "../../config.js";
import { DevOtpAdapter, type OtpPort } from "./port.js";

export function createOtpPort(): OtpPort {
  if (config.smsProvider === "dev") return new DevOtpAdapter();
  return new DevOtpAdapter();
}
