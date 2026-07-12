import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const SMS_GATEWAY = Symbol('SMS_GATEWAY');

export interface SmsGateway {
  send(input: { to: string; message: string }): Promise<{ reference: string }>;
}

@Injectable()
export class HttpSmsGateway implements SmsGateway {
  constructor(private readonly config: ConfigService) {}

  async send(input: { to: string; message: string }) {
    const url = this.config.get<string>('SMS_GATEWAY_URL');
    const apiKey = this.config.get<string>('SMS_GATEWAY_API_KEY');
    if (!url || !apiKey) throw new ServiceUnavailableException('SMS gateway is not configured');
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body = await response.json().catch(() => ({})) as any;
    if (!response.ok) throw new ServiceUnavailableException(body.message || `SMS provider failed (${response.status})`);
    return { reference: String(body.id || body.reference || body.message_id || '') };
  }
}
