import {
  OrganizationOnboardingStatus,
  OrganizationStatus,
  SubscriptionStatus,
  TenantActionSeverity,
  VehicleStatus,
} from '../database/enums';
import { TenantActionRulesService } from './tenant-action-rules.service';

describe('TenantActionRulesService rule evaluation', () => {
  const service = new TenantActionRulesService({} as any, {} as any, {} as any);

  function snapshot(overrides: Record<string, unknown> = {}) {
    return {
      organization: {
        id: 'org-1', name: 'Safeway', status: OrganizationStatus.ACTIVE,
        onboardingStatus: OrganizationOnboardingStatus.READY,
        createdAt: new Date(Date.now() - 10 * 24 * 60 * 60_000),
      },
      subscription: {
        status: SubscriptionStatus.ACTIVE, accessRestricted: false,
        trialEndsAt: null, createdAt: new Date(),
      },
      branding: { publicApplyEnabled: false, publicProfileEnabled: true },
      settings: { allowOnlineBooking: true },
      ownerCount: 1, branchCount: 1, courseCount: 1, instructorCount: 1, vehicleCount: 1,
      ...overrides,
    } as any;
  }

  it('returns seven healthy MVP rules for a configured active tenant', () => {
    const rules = (service as any).evaluateRules(snapshot());
    expect(rules).toHaveLength(7);
    expect(rules.every((rule: any) => rule.detected === false)).toBe(true);
  });

  it('detects all required failure conditions with deterministic keys', () => {
    const rules = (service as any).evaluateRules(snapshot({
      organization: {
        id: 'org-1', name: 'Safeway', status: OrganizationStatus.SUSPENDED,
        onboardingStatus: OrganizationOnboardingStatus.STARTED,
        createdAt: new Date(Date.now() - 10 * 24 * 60 * 60_000),
      },
      subscription: {
        status: SubscriptionStatus.PAST_DUE, accessRestricted: true,
        trialEndsAt: null, createdAt: new Date(),
      },
      branding: { publicApplyEnabled: true, publicProfileEnabled: false },
      ownerCount: 0, branchCount: 0, courseCount: 0, instructorCount: 0, vehicleCount: 0,
    }));

    const detected = rules.filter((rule: any) => rule.detected);
    expect(detected.map((rule: any) => rule.deduplicationKey)).toEqual(expect.arrayContaining([
      'subscription:org-1:past_due',
      'tenant:org-1:access_restricted',
      'tenant:org-1:suspended',
      'tenant:org-1:onboarding_stalled',
      'tenant:org-1:missing_active_owner',
      'tenant:org-1:public_apply_unavailable',
    ]));
    expect(detected.find((rule: any) => rule.deduplicationKey === 'tenant:org-1:suspended').severity)
      .toBe(TenantActionSeverity.CRITICAL);
  });

  it('detects an expiring trial and raises severity inside three days', () => {
    const rules = (service as any).evaluateRules(snapshot({
      subscription: {
        status: SubscriptionStatus.TRIALING, accessRestricted: false,
        trialEndsAt: new Date(Date.now() + 2 * 24 * 60 * 60_000), createdAt: new Date(),
      },
    }));
    const trial = rules.find((rule: any) => rule.deduplicationKey === 'subscription:org-1:trial_expiring');
    expect(trial.detected).toBe(true);
    expect(trial.severity).toBe(TenantActionSeverity.HIGH);
  });
});
