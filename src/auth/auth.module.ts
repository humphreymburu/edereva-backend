import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommonModule } from '../common/common.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  Organization,
  OrganizationBranding,
  StaffPasswordResetToken,
  StaffRefreshToken,
  StaffTokenRevocation,
  StaffUser,
} from '../database/entities/identity.entities';
import { AuthResolver } from './auth.resolver';
import { AuthService } from './auth.service';
import { RolesGuard } from './guards/roles.guard';
import { StaffAuthGuard } from './guards/staff-auth.guard';

@Module({
  imports: [ConfigModule, CommonModule, NotificationsModule, TypeOrmModule.forFeature([StaffUser, StaffPasswordResetToken, StaffTokenRevocation, StaffRefreshToken, Organization, OrganizationBranding])],
  providers: [AuthService, AuthResolver, StaffAuthGuard, RolesGuard],
  exports: [AuthService, StaffAuthGuard, RolesGuard],
})
export class AuthModule {}
