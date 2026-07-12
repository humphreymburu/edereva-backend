import { Module } from '@nestjs/common';
import { LoggingMailerGateway, MAILER_GATEWAY } from './mailer.gateway';
import { NotificationsService } from './notifications.service';
import { HttpSmsGateway, SMS_GATEWAY } from './sms.gateway';

@Module({
  providers: [
    NotificationsService,
    // Dev transport. A real SMTP/API gateway replaces this binding only.
    { provide: MAILER_GATEWAY, useClass: LoggingMailerGateway },
    HttpSmsGateway,
    { provide: SMS_GATEWAY, useExisting: HttpSmsGateway },
  ],
  exports: [NotificationsService, SMS_GATEWAY],
})
export class NotificationsModule {}
