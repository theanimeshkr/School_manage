export type OtpStartResult = {
  providerRef?: string;
};

export interface OtpPort {
  start(mobileNumber: string, code: string): Promise<OtpStartResult>;
}

export class DevOtpAdapter implements OtpPort {
  async start(mobileNumber: string, code: string): Promise<OtpStartResult> {
    console.log(`[otp:dev] ${mobileNumber} → ${code}`);
    return {};
  }
}
