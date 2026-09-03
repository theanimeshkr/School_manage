export interface PushPort {
  send(token: string, title: string, body: string, data?: Record<string, string>): Promise<void>;
}

export class NoopPushAdapter implements PushPort {
  async send(): Promise<void> {
    return;
  }
}

export function createPushPort(): PushPort {
  return new NoopPushAdapter();
}
