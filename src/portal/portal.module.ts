import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommonModule } from '../common/common.module';
import { Payment } from '../database/entities/finance.entities';
import { Enrollment, Student } from '../database/entities/people.entities';
import { PortalResetToken } from '../database/entities/portal.entities';
import { Lesson } from '../database/entities/scheduling.entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { PortalAuthGuard } from './portal-auth.guard';
import { PortalAuthService } from './portal-auth.service';
import { PortalController } from './portal.controller';
import { PortalRepository } from './portal.repository';
import { PortalService } from './portal.service';

@Module({
  imports: [
    CommonModule,
    NotificationsModule,
    TypeOrmModule.forFeature([Student, Enrollment, Lesson, Payment, PortalResetToken]),
  ],
  controllers: [PortalController],
  providers: [PortalRepository, PortalAuthService, PortalService, PortalAuthGuard],
})
export class PortalModule {}
