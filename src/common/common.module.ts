import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Organization,
  OrganizationBranding,
  OrganizationSettings,
  Subscription,
  SubscriptionPlan,
} from '../database/entities/identity.entities';
import { OrgContextService } from './org-context.service';
import { OrgContextInterceptor } from './org-context.interceptor';
import { OrganizationsRepository } from './organizations.repository';
import { TenantContextMiddleware } from './tenant-context.middleware';
import { TenantResolverService } from './tenant-resolver.service';
import { TenantAccessPolicyService } from './tenant-access-policy.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Organization,
      OrganizationSettings,
      OrganizationBranding,
      Subscription,
      SubscriptionPlan,
    ]),
  ],
  providers: [
    OrganizationsRepository,
    OrgContextService,
    TenantAccessPolicyService,
    TenantResolverService,
    TenantContextMiddleware,
    { provide: APP_INTERCEPTOR, useClass: OrgContextInterceptor },
  ],
  exports: [OrganizationsRepository, OrgContextService, TenantAccessPolicyService, TenantResolverService],
})
export class CommonModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantContextMiddleware).forRoutes('*');
  }
}
