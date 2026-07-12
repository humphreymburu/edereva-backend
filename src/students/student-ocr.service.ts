import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class StudentOcrService {
  constructor(private readonly config: ConfigService) {}

  async extract(input: { image_base64: string; mime_type: string }) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(input.mime_type)) {
      throw new BadRequestException('ID image must be JPEG, PNG, or WebP');
    }
    const url = this.config.get<string>('OCR_GATEWAY_URL');
    const apiKey = this.config.get<string>('OCR_GATEWAY_API_KEY');
    if (!url || !apiKey) throw new ServiceUnavailableException('ID OCR provider is not configured');
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body = await response.json().catch(() => ({})) as any;
    if (!response.ok) throw new ServiceUnavailableException(body.message || `ID OCR failed (${response.status})`);
    return {
      full_name: body.full_name ?? null,
      national_id: body.national_id ?? null,
      kra_pin: body.kra_pin ?? null,
    };
  }
}
