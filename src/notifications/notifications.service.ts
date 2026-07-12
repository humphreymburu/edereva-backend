import { Inject, Injectable, Logger } from '@nestjs/common';
import { PublicProductType } from '../database/enums';
import {
  buildApplicationEmail,
  buildEnquiryEmail,
  buildPasswordResetEmail,
  EmailContent,
} from './email-templates';
import { MAILER_GATEWAY, MailerGateway } from './mailer.gateway';

// Sends the transactional emails from docs/Edereva2-requirements.md §3.6.
// Every method returns whether the send succeeded so callers can record
// email_status = sent | failed — a failed email never fails the request that
// triggered it.
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(@Inject(MAILER_GATEWAY) private readonly mailer: MailerGateway) {}

  private async deliver(to: string, content: EmailContent): Promise<boolean> {
    try {
      await this.mailer.send({ to, ...content });
      return true;
    } catch (err) {
      this.logger.error(`email template=${content.template} failed: ${(err as Error).message}`);
      return false;
    }
  }

  sendApplicationConfirmation(input: {
    to: string;
    productType: PublicProductType;
    fullName: string;
    applicationNumber: string;
    feeKes: string | null;
  }): Promise<boolean> {
    return this.deliver(input.to, buildApplicationEmail(input));
  }

  sendEnquiryConfirmation(input: {
    to: string;
    productType: PublicProductType;
    fullName: string;
    enquiryNumber: string;
  }): Promise<boolean> {
    return this.deliver(input.to, buildEnquiryEmail(input));
  }

  sendPasswordResetToken(input: {
    to: string;
    fullName: string;
    token: string;
  }): Promise<boolean> {
    return this.deliver(input.to, buildPasswordResetEmail(input));
  }
}
