import { Injectable, Logger } from '@nestjs/common';

// Outbound email seam (R44–R49). Swapping in a real SMTP/API transport
// replaces this gateway only — template building and status bookkeeping stay
// in NotificationsService.

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  // Template identifier for auditability (e.g. 'new_application').
  template: string;
}

export interface MailerGateway {
  send(message: OutboundEmail): Promise<void>;
}

export const MAILER_GATEWAY = Symbol('MAILER_GATEWAY');

// Dev transport: records the send without a network call. Recipient is
// masked — applicant PII stays out of logs (project invariant).
@Injectable()
export class LoggingMailerGateway implements MailerGateway {
  private readonly logger = new Logger('Mailer');

  async send(message: OutboundEmail): Promise<void> {
    this.logger.log(`email template=${message.template} to=${maskEmail(message.to)}`);
  }
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}
