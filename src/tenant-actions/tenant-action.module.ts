import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  TenantActionItem,
  TenantActionEvent,
} from '../database/entities/tenant-action.entities';
import { TenantActionsResolver } from './tenant-action.resolver';
import { TenantActionService } from './tenant-action.service';
import { TenantActionRepository } from './tenant-action.repository';
import { TenantActionRulesService } from './tenant-action-rules.service';
import { PlatformAdminModule } from '../platform-admin/platform-admin.module';

@Module({
  imports: [
    PlatformAdminModule,
    TypeOrmModule.forFeature([TenantActionItem, TenantActionEvent]),
  ],
  providers: [
    TenantActionsResolver,
    TenantActionService,
    TenantActionRepository,
    TenantActionRulesService,
  ],
  exports: [TenantActionService, TenantActionRepository],
})
export class TenantActionModule {}
