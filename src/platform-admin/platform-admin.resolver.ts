import { UseGuards } from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { PlatformAdminService } from './platform-admin.service';
import { PlatformAuthGuard } from './platform-auth.guard';
import { PlatformRolesGuard } from './platform-roles.guard';
import { PlatformRoles } from './platform-roles.decorator';
import { PlatformPublic } from './platform-public.decorator';
import { CurrentPlatformUser } from './platform-current-user.decorator';
import { PlatformUser } from '../database/entities/platform.entities';
import { PlatformRole } from '../database/enums';
import {
  PlatformAuthPayloadType,
  PlatformAuthMessageType,
  PlatformUserType,
  TenantListResultType,
  TenantDetailType,
  TenantRowType,
  TenantSubscriptionSummaryType,
  TenantHealthCheckType,
  PlatformAuditLogResultType,
  PlatformPlanType,
  PlatformUsageRecordType,
  PlatformOverviewStatsType,
  PlatformUserListItemType,
} from './platform.types';
import {
  PlatformLoginInput,
  PlatformTenantFilterInput,
  PlatformAuditLogFilterInput,
  PlatformActionWithReasonInput,
  PlatformChangePlanInput,
  CreatePlanInput,
  UpdatePlanInput,
  CreatePlatformUserInput,
  PlatformRefreshInput,
  PlatformLogoutInput,
} from './platform.inputs';

function toPlatformUserType(user: PlatformUser): PlatformUserType {
  return {
    id: user.id,
    full_name: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    last_login_at: user.lastLoginAt,
    created_at: user.createdAt,
  };
}

function toTenantRow(org: any): TenantRowType {
  return {
    id: org.id,
    name: org.name,
    legal_name: org.legalName ?? null,
    kra_pin: org.kraPin ?? null,
    primary_phone: org.primaryPhone ?? null,
    email: org.email ?? null,
    country: org.country,
    status: org.status,
    onboarding_status: org.onboardingStatus,
    suspended_at: org.suspendedAt ?? null,
    subdomain: null,
    custom_domain: null,
    public_profile_enabled: false,
    public_apply_enabled: false,
    subscription: null,
    owner: null,
    created_at: org.createdAt,
  };
}

function toSubSummary(sub: any): TenantSubscriptionSummaryType {
  return {
    id: sub.id,
    status: sub.status,
    trial_ends_at: sub.trialEndsAt ?? null,
    access_restricted: sub.accessRestricted,
    plan_code: sub.plan?.code ?? null,
    plan_name: sub.plan?.name ?? null,
    current_period_start: sub.currentPeriodStart ?? null,
    current_period_end: sub.currentPeriodEnd ?? null,
    restriction_reason: sub.restrictionReason ?? null,
    restricted_at: sub.restrictedAt ?? null,
  };
}

@Resolver()
@UseGuards(PlatformAuthGuard, PlatformRolesGuard)
export class PlatformAdminResolver {
  constructor(private readonly platform: PlatformAdminService) {}

  // --- Auth ---

  @PlatformPublic()
  @Mutation(() => PlatformAuthPayloadType)
  async platformLogin(@Args('input') input: PlatformLoginInput) {
    const result = await this.platform.login(input.email, input.password);
    return {
      access_token: result.access_token,
      token_type: result.token_type,
      expires_in: result.expires_in,
      refresh_token: result.refresh_token,
      user: toPlatformUserType(result.user),
    };
  }

  @Query(() => PlatformUserType)
  platformMe(@CurrentPlatformUser() user: PlatformUser) {
    return toPlatformUserType(user);
  }

  @Mutation(() => PlatformAuthMessageType)
  platformLogout(
    @Args('input', { nullable: true }) input: PlatformLogoutInput,
    @Context() context: any,
  ) {
    const header: string | undefined = context?.req?.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    this.platform.revokeTokenFromHeader(token);
    if (input?.refreshToken) this.platform.revokeRefreshToken(input.refreshToken);
    return { success: true, message: 'Logged out' };
  }

  @PlatformPublic()
  @Mutation(() => PlatformAuthPayloadType)
  async platformRefresh(@Args('input') input: PlatformRefreshInput) {
    const result = await this.platform.refresh(input.refreshToken);
    return {
      access_token: result.access_token,
      token_type: result.token_type,
      expires_in: result.expires_in,
      refresh_token: result.refresh_token,
      user: toPlatformUserType(result.user),
    };
  }

  // --- Tenant directory ---

  @Query(() => TenantListResultType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING, PlatformRole.PLATFORM_READONLY)
  async platformTenants(@Args('filter', { nullable: true }) filter: PlatformTenantFilterInput) {
    return this.platform.listTenants({
      status: filter?.status,
      onboardingStatus: filter?.onboarding_status,
      subscriptionStatus: filter?.subscription_status,
      accessRestricted: filter?.access_restricted,
      search: filter?.search,
      plan: filter?.plan,
      page: filter?.page ?? 1,
      pageSize: filter?.page_size ?? 25,
    });
  }

  // --- Tenant detail ---

  @Query(() => TenantDetailType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING, PlatformRole.PLATFORM_READONLY)
  async platformTenant(@Args('organizationId') organizationId: string) {
    const { org, sub, owner } = await this.platform.getTenant(organizationId);
    const branding = (org as any).branding ?? null;
    const row: TenantRowType = {
      id: org.id,
      name: org.name,
      legal_name: org.legalName ?? null,
      kra_pin: org.kraPin ?? null,
      primary_phone: org.primaryPhone ?? null,
      email: org.email ?? null,
      country: org.country,
      status: org.status,
      onboarding_status: org.onboardingStatus,
      suspended_at: org.suspendedAt ?? null,
      subdomain: branding?.subdomain ?? null,
      custom_domain: branding?.customDomain ?? null,
      public_profile_enabled: branding?.publicProfileEnabled ?? false,
      public_apply_enabled: branding?.publicApplyEnabled ?? false,
      subscription: sub ? toSubSummary(sub) : null,
      owner: owner ? { id: owner.id, full_name: owner.fullName, email: owner.email, phone: owner.phone } : null,
      created_at: org.createdAt,
    };
    return { organization: row, subscription: sub ? toSubSummary(sub) : null, owner: owner ? { id: owner.id, full_name: owner.fullName, email: owner.email, phone: owner.phone } : null };
  }

  @Query(() => [TenantHealthCheckType])
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING, PlatformRole.PLATFORM_READONLY)
  async platformTenantHealth(@Args('organizationId') organizationId: string) {
    return this.platform.getTenantHealth(organizationId);
  }

  // --- Tenant lifecycle ---

  @Mutation(() => TenantRowType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async suspendTenant(
    @Args('input') input: PlatformActionWithReasonInput,
    @CurrentPlatformUser() user: PlatformUser,
  ) {
    const reason = this.platform.requireReason('suspend_tenant', input.reason);
    const org = await this.platform.suspendTenant(input.organization_id, reason, user);
    return toTenantRow(org);
  }

  @Mutation(() => TenantRowType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async unsuspendTenant(
    @Args('input') input: PlatformActionWithReasonInput,
    @CurrentPlatformUser() user: PlatformUser,
  ) {
    const reason = this.platform.requireReason('unsuspend_tenant', input.reason);
    const org = await this.platform.unsuspendTenant(input.organization_id, reason, user);
    return toTenantRow(org);
  }

  @Mutation(() => TenantSubscriptionSummaryType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_BILLING)
  async restrictTenantAccess(
    @Args('input') input: PlatformActionWithReasonInput,
    @CurrentPlatformUser() user: PlatformUser,
  ) {
    const reason = this.platform.requireReason('restrict_tenant_access', input.reason);
    const sub = await this.platform.restrictTenantAccess(input.organization_id, reason, user);
    return toSubSummary(sub);
  }

  @Mutation(() => TenantSubscriptionSummaryType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_BILLING)
  async unrestrictTenantAccess(
    @Args('input') input: PlatformActionWithReasonInput,
    @CurrentPlatformUser() user: PlatformUser,
  ) {
    const reason = this.platform.requireReason('unrestrict_tenant_access', input.reason);
    const sub = await this.platform.unrestrictTenantAccess(input.organization_id, reason, user);
    return toSubSummary(sub);
  }

  // --- Plans ---

  @Query(() => [PlatformPlanType])
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_BILLING, PlatformRole.PLATFORM_READONLY)
  async platformPlans() {
    const plans = await this.platform.listPlans();
    return plans.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      price_kes_monthly: p.priceKesMonthly,
      included_sms: p.includedSms,
      max_branches: p.maxBranches,
      max_instructors: p.maxInstructors,
      max_students: p.maxStudents,
      max_vehicles: p.maxVehicles,
      max_users: p.maxUsers,
      max_storage_mb: p.maxStorageMb,
      is_active: p.isActive,
    }));
  }

  // --- Plan CRUD ---

  @Mutation(() => PlatformPlanType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async createPlan(@Args('input') input: CreatePlanInput) {
    const plan = await this.platform.createPlan({
      code: input.code,
      name: input.name,
      priceKesMonthly: input.price_kes_monthly,
      includedSms: input.included_sms,
      maxBranches: input.max_branches,
      maxInstructors: input.max_instructors,
      maxStudents: input.max_students,
      maxVehicles: input.max_vehicles,
      maxUsers: input.max_users,
      maxStorageMb: input.max_storage_mb,
      features: input.features,
    });
    return {
      id: plan.id, code: plan.code, name: plan.name,
      price_kes_monthly: plan.priceKesMonthly, included_sms: plan.includedSms,
      max_branches: plan.maxBranches, max_instructors: plan.maxInstructors,
      max_students: plan.maxStudents, max_vehicles: plan.maxVehicles,
      max_users: plan.maxUsers, max_storage_mb: plan.maxStorageMb,
      is_active: plan.isActive,
    };
  }

  @Mutation(() => PlatformPlanType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async updatePlan(@Args('input') input: UpdatePlanInput) {
    const plan = await this.platform.updatePlan(input.id, {
      code: input.code,
      name: input.name,
      priceKesMonthly: input.price_kes_monthly,
      includedSms: input.included_sms,
      maxBranches: input.max_branches,
      maxInstructors: input.max_instructors,
      maxStudents: input.max_students,
      maxVehicles: input.max_vehicles,
      maxUsers: input.max_users,
      maxStorageMb: input.max_storage_mb,
      features: input.features,
      isActive: input.is_active,
    });
    return {
      id: plan.id, code: plan.code, name: plan.name,
      price_kes_monthly: plan.priceKesMonthly, included_sms: plan.includedSms,
      max_branches: plan.maxBranches, max_instructors: plan.maxInstructors,
      max_students: plan.maxStudents, max_vehicles: plan.maxVehicles,
      max_users: plan.maxUsers, max_storage_mb: plan.maxStorageMb,
      is_active: plan.isActive,
    };
  }

  @Mutation(() => PlatformPlanType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async archivePlan(@Args('id') id: string) {
    const plan = await this.platform.archivePlan(id);
    return {
      id: plan.id, code: plan.code, name: plan.name,
      price_kes_monthly: plan.priceKesMonthly, included_sms: plan.includedSms,
      max_branches: plan.maxBranches, max_instructors: plan.maxInstructors,
      max_students: plan.maxStudents, max_vehicles: plan.maxVehicles,
      max_users: plan.maxUsers, max_storage_mb: plan.maxStorageMb,
      is_active: plan.isActive,
    };
  }

  // --- Overview stats ---

  @Query(() => PlatformOverviewStatsType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING, PlatformRole.PLATFORM_READONLY)
  async platformOverview() {
    const stats = await this.platform.getOverviewStats();
    return {
      total_tenants: stats.totalTenants,
      active_tenants: stats.activeTenants,
      suspended_tenants: stats.suspendedTenants,
      cancelled_tenants: stats.cancelledTenants,
      trialing_tenants: stats.trialingTenants,
      restricted_tenants: stats.restrictedTenants,
      onboarding_incomplete: stats.onboardingIncomplete,
      tenants_without_owner: stats.tenantsWithoutOwner,
      tenants_this_week: stats.tenantsThisWeek,
      past_due_tenants: stats.pastDueTenants,
    };
  }

  // --- Platform users ---

  @Query(() => [PlatformUserListItemType])
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async platformUsers() {
    const users = await this.platform.listPlatformUsers();
    return users.map((u) => ({
      id: u.id,
      full_name: u.fullName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      status: u.status,
      last_login_at: u.lastLoginAt,
      created_at: u.createdAt,
    }));
  }

  @Mutation(() => PlatformUserListItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER)
  async createPlatformUser(@Args('input') input: CreatePlatformUserInput) {
    const user = await this.platform.createPlatformUser({
      fullName: input.full_name,
      email: input.email,
      phone: input.phone,
      password: input.password,
      role: input.role,
    });
    return {
      id: user.id,
      full_name: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      last_login_at: user.lastLoginAt,
      created_at: user.createdAt,
    };
  }

  // --- Subscription ---

  @Mutation(() => TenantSubscriptionSummaryType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_BILLING)
  async changeTenantPlan(
    @Args('input') input: PlatformChangePlanInput,
    @CurrentPlatformUser() user: PlatformUser,
  ) {
    const reason = this.platform.requireReason('change_tenant_plan', input.reason);
    const sub = await this.platform.changeTenantPlan(input.organization_id, input.plan_id, reason, user);
    return toSubSummary(sub);
  }

  @Query(() => [PlatformUsageRecordType])
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_BILLING, PlatformRole.PLATFORM_READONLY)
  async platformTenantUsage(
    @Args('organizationId') organizationId: string,
    @Args('metric', { nullable: true }) metric?: string,
  ) {
    const records = await this.platform.getTenantUsage(organizationId, metric);
    return records.map((r) => ({
      id: r.id,
      organization_id: r.organizationId,
      metric: r.metric,
      quantity: r.quantity,
      unit_cost_kes: r.unitCostKes,
      billed: r.billed,
      occurred_at: r.occurredAt,
    }));
  }

  // --- Audit ---

  @Query(() => PlatformAuditLogResultType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_READONLY)
  async platformAuditLogs(@Args('filter', { nullable: true }) filter: PlatformAuditLogFilterInput) {
    return this.platform.listAuditLogs({
      actorId: filter?.actor_id,
      organizationId: filter?.organization_id,
      action: filter?.action,
      targetType: filter?.target_type,
      page: filter?.page ?? 1,
      pageSize: filter?.page_size ?? 25,
    });
  }

  // --- Subscription status mutations ---

  @Mutation(() => TenantSubscriptionSummaryType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_BILLING)
  async platformSetSubscriptionStatus(
    @Args('organizationId') organizationId: string,
    @Args('status') status: string,
    @Args('reason') reason: string,
    @CurrentPlatformUser() user: PlatformUser,
  ) {
    const normalizedReason = this.platform.requireReason('set_subscription_status', reason);
    const sub = await this.platform.setSubscriptionStatus(organizationId, status, normalizedReason, user);
    return toSubSummary(sub);
  }
}
