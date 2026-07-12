import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, MoreThan } from 'typeorm';
import { Course } from '../database/entities/catalog.entities';
import {
  Branch,
  Organization,
  OrganizationBranding,
  OrganizationSettings,
  StaffUser,
  Subscription,
} from '../database/entities/identity.entities';
import { Instructor, Vehicle } from '../database/entities/people.entities';
import {
  OrganizationOnboardingStatus,
  OrganizationStatus,
  StaffRole,
  StaffStatus,
  SubscriptionStatus,
  TenantActionCategory,
  TenantActionSeverity,
  TenantActionSourceType,
  VehicleStatus,
} from '../database/enums';
import { TenantActionRepository } from './tenant-action.repository';
import { CreateActionParams, TenantActionService } from './tenant-action.service';

type Rule = CreateActionParams & { detected: boolean };
export type ReconcileResult = { created: number; updated: number; resolved: number; unchanged: number; failed: number };
export type ReconcilePageResult = ReconcileResult & { processed: number; total: number; nextCursor: string | null };

@Injectable()
export class TenantActionRulesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly actionService: TenantActionService,
    private readonly actionRepository: TenantActionRepository,
  ) {}

  async reconcileAll(batchSize = 100, cursor?: string): Promise<ReconcilePageResult> {
    batchSize = Math.min(100, Math.max(1, batchSize));
    const orgRepo = this.dataSource.getRepository(Organization);
    const total = await orgRepo.count();
    const organizations = await orgRepo.find({
      where: cursor ? { id: MoreThan(cursor) } : {},
      order: { id: 'ASC' },
      take: batchSize,
    });
    const result: ReconcilePageResult = {
      created: 0, updated: 0, resolved: 0, unchanged: 0, failed: 0,
      processed: organizations.length, total, nextCursor: organizations.length === batchSize ? organizations.at(-1)!.id : null,
    };
    for (const organization of organizations) {
      try {
        const tenantResult = await this.reconcileForOrganization(organization.id);
        result.created += tenantResult.created;
        result.updated += tenantResult.updated;
        result.resolved += tenantResult.resolved;
        result.unchanged += tenantResult.unchanged;
        result.failed += tenantResult.failed;
      } catch {
        result.failed += 1;
      }
    }
    return result;
  }

  async reconcileForOrganization(organizationId: string): Promise<ReconcileResult> {
    const snapshot = await this.loadSnapshot(organizationId);
    if (!snapshot) return { created: 0, updated: 0, resolved: 0, unchanged: 0, failed: 1 };
    const rules = this.evaluateRules(snapshot);
    const result: ReconcileResult = { created: 0, updated: 0, resolved: 0, unchanged: 0, failed: 0 };

    for (const rule of rules) {
      try {
        const existing = await this.actionRepository.findByDeduplicationKey(rule.deduplicationKey!);
        if (rule.detected) {
          await this.actionService.createOrReconcileAction(rule);
          if (existing) result.updated += 1;
          else result.created += 1;
        } else if (existing) {
          if (await this.actionService.resolveRecovered(rule.deduplicationKey!)) result.resolved += 1;
          else result.unchanged += 1;
        } else {
          result.unchanged += 1;
        }
      } catch {
        result.failed += 1;
      }
    }
    return result;
  }

  private async loadSnapshot(organizationId: string) {
    const manager = this.dataSource.manager;
    const [organization, subscription, branding, settings, ownerCount, branchCount, courseCount, instructorCount, vehicleCount] = await Promise.all([
      manager.getRepository(Organization).findOneBy({ id: organizationId }),
      manager.getRepository(Subscription).findOne({ where: { organizationId }, order: { createdAt: 'DESC' } }),
      manager.getRepository(OrganizationBranding).findOneBy({ organizationId }),
      manager.getRepository(OrganizationSettings).findOneBy({ organizationId }),
      manager.getRepository(StaffUser).count({ where: { organizationId, role: StaffRole.OWNER, status: StaffStatus.ACTIVE } }),
      manager.getRepository(Branch).count({ where: { organizationId, isActive: true } }),
      manager.getRepository(Course).count({ where: { organizationId, isActive: true } }),
      manager.getRepository(Instructor).count({ where: { organizationId, isActive: true } }),
      manager.getRepository(Vehicle).count({ where: { organizationId, status: VehicleStatus.ACTIVE } }),
    ]);
    if (!organization) return null;
    return { organization, subscription, branding, settings, ownerCount, branchCount, courseCount, instructorCount, vehicleCount };
  }

  private evaluateRules(snapshot: NonNullable<Awaited<ReturnType<TenantActionRulesService['loadSnapshot']>>>): Rule[] {
    const { organization: org, subscription: sub, branding, settings } = snapshot;
    const now = new Date();
    const inMinutes = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    const onboardingStalled = org.onboardingStatus !== OrganizationOnboardingStatus.READY
      && org.createdAt.getTime() <= now.getTime() - 7 * 24 * 60 * 60_000;
    const trialDays = sub?.trialEndsAt ? (sub.trialEndsAt.getTime() - now.getTime()) / (24 * 60 * 60_000) : null;
    const trialExpiring = sub?.status === SubscriptionStatus.TRIALING && trialDays !== null && trialDays >= 0 && trialDays <= 14;
    const applyDeclaredEnabled = branding?.publicApplyEnabled === true;
    const funnelReady = branding?.publicProfileEnabled === true
      && settings?.allowOnlineBooking !== false
      && snapshot.branchCount > 0
      && snapshot.courseCount > 0
      && snapshot.instructorCount > 0
      && snapshot.vehicleCount > 0;

    return [
      this.rule(org.id, sub?.status === SubscriptionStatus.PAST_DUE, {
        category: TenantActionCategory.SUBSCRIPTION,
        severity: TenantActionSeverity.HIGH,
        sourceType: TenantActionSourceType.SUBSCRIPTION_STATE,
        sourceKey: `subscription:${org.id}:past_due`, deduplicationKey: `subscription:${org.id}:past_due`,
        title: 'Subscription is past due', description: `${org.name} has a past-due subscription requiring billing review.`,
        affectedCapabilities: ['billing_management'], dueAt: inMinutes(240), metadata: { subscription_status: sub?.status ?? null },
      }),
      this.rule(org.id, sub?.accessRestricted === true, {
        category: TenantActionCategory.TENANT_ACCESS,
        severity: TenantActionSeverity.CRITICAL,
        sourceType: TenantActionSourceType.SUBSCRIPTION_STATE,
        sourceKey: `tenant:${org.id}:access_restricted`, deduplicationKey: `tenant:${org.id}:access_restricted`,
        title: 'Tenant access is restricted', description: `${org.name} has platform access restrictions enabled.`,
        affectedCapabilities: ['all_tenant_access'], dueAt: inMinutes(15), metadata: { access_restricted: Boolean(sub?.accessRestricted) },
      }),
      this.rule(org.id, org.status === OrganizationStatus.SUSPENDED, {
        category: TenantActionCategory.TENANT_ACCESS,
        severity: TenantActionSeverity.CRITICAL,
        sourceType: TenantActionSourceType.TENANT_STATUS,
        sourceKey: `tenant:${org.id}:suspended`, deduplicationKey: `tenant:${org.id}:suspended`,
        title: 'Tenant is suspended', description: `${org.name} is suspended and all tenant surfaces are unavailable.`,
        affectedCapabilities: ['all_tenant_access'], dueAt: inMinutes(15), metadata: { organization_status: org.status },
      }),
      this.rule(org.id, onboardingStalled, {
        category: TenantActionCategory.ONBOARDING,
        severity: TenantActionSeverity.MEDIUM,
        sourceType: TenantActionSourceType.ONBOARDING,
        sourceKey: `tenant:${org.id}:onboarding_stalled`, deduplicationKey: `tenant:${org.id}:onboarding_stalled`,
        title: 'Tenant onboarding is stalled', description: `${org.name} has not completed onboarding within seven days.`,
        affectedCapabilities: ['tenant_admin'], dueAt: inMinutes(1440), metadata: { onboarding_status: org.onboardingStatus },
      }),
      this.rule(org.id, snapshot.ownerCount === 0, {
        category: TenantActionCategory.OWNER_ACCOUNT,
        severity: TenantActionSeverity.HIGH,
        sourceType: TenantActionSourceType.OWNER_ACCOUNT,
        sourceKey: `tenant:${org.id}:missing_active_owner`, deduplicationKey: `tenant:${org.id}:missing_active_owner`,
        title: 'No active tenant owner', description: `${org.name} has no active owner account.`,
        affectedCapabilities: ['tenant_admin'], dueAt: inMinutes(240), metadata: { active_owner_count: snapshot.ownerCount },
      }),
      this.rule(org.id, trialExpiring, {
        category: TenantActionCategory.SUBSCRIPTION,
        severity: trialDays !== null && trialDays <= 3 ? TenantActionSeverity.HIGH : TenantActionSeverity.MEDIUM,
        sourceType: TenantActionSourceType.SUBSCRIPTION_STATE,
        sourceKey: `subscription:${org.id}:trial_expiring`, deduplicationKey: `subscription:${org.id}:trial_expiring`,
        title: 'Tenant trial is expiring', description: `${org.name}'s trial is approaching its end date.`,
        affectedCapabilities: ['billing_management'], dueAt: sub?.trialEndsAt ?? null,
        metadata: { trial_ends_at: sub?.trialEndsAt?.toISOString() ?? null },
      }),
      this.rule(org.id, applyDeclaredEnabled && !funnelReady, {
        category: TenantActionCategory.PUBLIC_FUNNEL,
        severity: TenantActionSeverity.HIGH,
        sourceType: TenantActionSourceType.PUBLIC_FUNNEL,
        sourceKey: `tenant:${org.id}:public_apply_unavailable`, deduplicationKey: `tenant:${org.id}:public_apply_unavailable`,
        title: 'Public application funnel is inconsistent',
        description: `${org.name} has applications enabled but required publishing or operational setup is incomplete.`,
        affectedCapabilities: ['public_application', 'public_enquiry'], dueAt: inMinutes(240),
        metadata: {
          public_profile_enabled: Boolean(branding?.publicProfileEnabled),
          allow_online_booking: settings?.allowOnlineBooking !== false,
          active_branches: snapshot.branchCount,
          active_courses: snapshot.courseCount,
          active_instructors: snapshot.instructorCount,
          active_vehicles: snapshot.vehicleCount,
        },
      }),
    ];
  }

  private rule(organizationId: string, detected: boolean, params: Omit<CreateActionParams, 'organizationId'>): Rule {
    return { organizationId, detected, ...params };
  }
}
