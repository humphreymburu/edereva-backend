import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Organization,
  OrganizationBranding,
  Subscription,
  SubscriptionPlan,
  SaasUsageRecord,
  StaffUser,
} from '../database/entities/identity.entities';
import {
  PlatformUser,
  PlatformAuditLog,
  PlatformPasswordResetToken,
  PlatformTokenRevocation,
  PlatformRefreshToken,
} from '../database/entities/platform.entities';
import { PlatformAdminService } from './platform-admin.service';
import { PlatformAdminResolver } from './platform-admin.resolver';
import { PlatformAuthGuard } from './platform-auth.guard';
import { PlatformRolesGuard } from './platform-roles.guard';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      PlatformUser,
      PlatformPasswordResetToken,
      PlatformTokenRevocation,
      PlatformRefreshToken,
      PlatformAuditLog,
      Organization,
      OrganizationBranding,
      Subscription,
      SubscriptionPlan,
      SaasUsageRecord,
      StaffUser,
    ]),
  ],
  providers: [PlatformAdminService, PlatformAdminResolver, PlatformAuthGuard, PlatformRolesGuard],
  exports: [PlatformAdminService, PlatformAuthGuard, PlatformRolesGuard],
})
export class PlatformAdminModule {}
