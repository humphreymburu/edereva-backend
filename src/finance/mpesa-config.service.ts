import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrgContextService } from '../common/org-context.service';
import { MpesaProviderConfig } from '../database/entities/finance.entities';
import { decryptCredential, encryptCredential } from './payment-credentials.util';

@Injectable()
export class MpesaConfigService {
  constructor(
    @InjectRepository(MpesaProviderConfig) private readonly repo: Repository<MpesaProviderConfig>,
    private readonly orgContext: OrgContextService,
    private readonly config: ConfigService,
  ) {}

  async view() {
    const row = await this.repo.findOne({ where: { organizationId: this.orgContext.requireOrgId() } });
    return this.shape(row);
  }

  async update(input: any) {
    const organizationId = this.orgContext.requireOrgId();
    if (!['sandbox-stub', 'sandbox', 'production'].includes(input.environment)) {
      throw new BadRequestException('Unsupported M-Pesa environment');
    }
    let row = await this.repo.findOne({ where: { organizationId } });
    row ??= this.repo.create({ organizationId });
    row.environment = input.environment;
    row.shortcode = input.shortcode?.trim() || null;
    row.callbackUrl = input.callback_url?.trim() || null;
    row.isActive = input.is_active;
    const secret = this.encryptionKey();
    if (input.consumer_key) row.consumerKeyEncrypted = encryptCredential(input.consumer_key, secret);
    if (input.consumer_secret) row.consumerSecretEncrypted = encryptCredential(input.consumer_secret, secret);
    if (input.passkey) row.passkeyEncrypted = encryptCredential(input.passkey, secret);
    if (input.environment !== 'sandbox-stub' && row.isActive && !this.isComplete(row)) {
      throw new BadRequestException('Shortcode, callback URL, consumer key, consumer secret, and passkey are required');
    }
    return this.shape(await this.repo.save(row));
  }

  async credentials(organizationId: string) {
    const row = await this.repo.findOne({ where: { organizationId } });
    if (!row) throw new NotFoundException('M-Pesa configuration not found');
    if (!row.isActive) throw new BadRequestException('M-Pesa configuration is inactive');
    if (row.environment === 'sandbox-stub') return { environment: row.environment } as any;
    if (!this.isComplete(row)) throw new BadRequestException('M-Pesa configuration is incomplete');
    const secret = this.encryptionKey();
    return {
      environment: row.environment,
      shortcode: row.shortcode!,
      callbackUrl: row.callbackUrl!,
      consumerKey: decryptCredential(row.consumerKeyEncrypted!, secret),
      consumerSecret: decryptCredential(row.consumerSecretEncrypted!, secret),
      passkey: decryptCredential(row.passkeyEncrypted!, secret),
    };
  }

  private encryptionKey() {
    return this.config.get<string>('PAYMENT_CREDENTIALS_ENCRYPTION_KEY', '');
  }

  private isComplete(row: MpesaProviderConfig) {
    return Boolean(row.shortcode && row.callbackUrl && row.consumerKeyEncrypted && row.consumerSecretEncrypted && row.passkeyEncrypted);
  }

  private shape(row: MpesaProviderConfig | null) {
    return {
      environment: row?.environment ?? 'sandbox-stub',
      shortcode: row?.shortcode ?? null,
      callback_url: row?.callbackUrl ?? null,
      is_active: row?.isActive ?? false,
      credentials_configured: row ? this.isComplete(row) : false,
      consumer_key_masked: row?.consumerKeyEncrypted ? '••••••••' : null,
      consumer_secret_masked: row?.consumerSecretEncrypted ? '••••••••' : null,
      passkey_masked: row?.passkeyEncrypted ? '••••••••' : null,
    };
  }
}
