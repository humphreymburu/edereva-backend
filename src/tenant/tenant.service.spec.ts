import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  Branch,
  Organization,
  OrganizationBranding,
  OrganizationSettings,
  StaffUser,
  Subscription,
  SubscriptionPlan,
} from '../database/entities/identity.entities';
import { Course } from '../database/entities/catalog.entities';
import { MpesaProviderConfig } from '../database/entities/finance.entities';
import { Instructor, Vehicle } from '../database/entities/people.entities';
import { StaffRole, StaffStatus, SubscriptionStatus } from '../database/enums';
import { verifyPassword } from '../portal/password.util';
import { TenantService } from './tenant.service';
import type { OnboardTenantDto } from './tenant.controller';

/**
 * Unit coverage for the tenant onboarding + setup-readiness service.
 *
 * These map directly to the "Backend tests" section of
 * docs/driving-school-onboarding-tasks.md:
 *   - onboarding stays atomic when a record fails to save
 *   - duplicate subdomain handling
 *   - owner email/phone normalization and tenant-scoped identity
 *   - setup readiness for empty / partial / ready tenants
 *   - publishing toggles are explicit owner actions
 *
 * The service talks to TypeORM through a DataSource. Rather than stand up a
 * database, we drive it through an in-memory DataSource/EntityManager harness
 * so the tests stay fast, deterministic, and focused on business rules. Every
 * write during onboarding is recorded together with whether it ran inside the
 * transaction boundary, which is what lets us assert atomicity honestly at the
 * unit level (a real DB would roll those writes back together).
 */

type SavedRecord = {
  entity: string;
  data: any;
  insideTransaction: boolean;
};

function entityName(target: any): string {
  return typeof target === 'function' ? target.name : String(target);
}

/**
 * Builds a fake EntityManager + DataSource. `readiness` seeds the counts/rows
 * that setupReadiness() reads; `failOnSave` injects a write failure for one
 * entity so we can exercise the atomic-rollback path.
 */
function createDataSource(options: {
  existingBranding?: any;
  existingStarterPlan?: any;
  failOnSave?: string;
  readiness?: {
    branches?: Array<Partial<Branch>>;
    courseCount?: number;
    instructorCount?: number;
    vehicleCount?: number;
    mpesaConfig?: Partial<MpesaProviderConfig>;
  };
} = {}) {
  const {
    existingBranding = null,
    existingStarterPlan = { id: 'plan-starter', code: 'starter', name: 'Starter' },
    failOnSave,
    readiness = {},
  } = options;

  const saved: SavedRecord[] = [];
  let insideTransaction = false;
  let idSeq = 0;

  function nextId(entity: string) {
    idSeq += 1;
    return `${entity.toLowerCase()}-${idSeq}`;
  }

  function recordSave(target: any, record: any) {
    const name = entityName(target);
    if (failOnSave && name === failOnSave) {
      throw new Error(`Simulated persistence failure saving ${name}`);
    }
    if (!record.id) record.id = nextId(name);
    saved.push({ entity: name, data: record, insideTransaction });
    return record;
  }

  const branches = (readiness.branches ?? []).map((b) => ({ isActive: true, ...b }));

  const manager = {
    create(target: any, data: any) {
      // Mirror TypeORM: create() returns a detached instance carrying the data.
      return { __entity: entityName(target), ...data };
    },
    save(target: any, maybeData?: any) {
      // Supports save(entity) and save(Entity, data) signatures.
      if (maybeData === undefined) {
        return Promise.resolve(recordSave(target.__entity ?? target.constructor?.name ?? 'Entity', target));
      }
      return Promise.resolve(recordSave(target, maybeData));
    },
    getRepository(target: any) {
      const name = entityName(target);
      if (name === 'MpesaProviderConfig') {
        return {
          findOne: jest.fn(async () => readiness.mpesaConfig ?? null),
          create: (data: any) => ({ __entity: name, ...data }),
          save: async (data: any) => recordSave(name, data),
        };
      }
      if (name === 'SubscriptionPlan') {
        return {
          findOne: jest.fn(async () => existingStarterPlan),
          create: (data: any) => ({ __entity: 'SubscriptionPlan', ...data }),
          save: async (data: any) => recordSave('SubscriptionPlan', data),
        };
      }
      return {
        findOne: jest.fn(async () => null),
        create: (data: any) => ({ __entity: name, ...data }),
        save: async (data: any) => recordSave(name, data),
      };
    },
    async count(target: any) {
      const name = entityName(target);
      if (name === 'Branch') return branches.length;
      if (name === 'Course') return readiness.courseCount ?? 0;
      if (name === 'Instructor') return readiness.instructorCount ?? 0;
      if (name === 'Vehicle') return readiness.vehicleCount ?? 0;
      return 0;
    },
    async find(target: any) {
      if (entityName(target) === 'Branch') return branches;
      return [];
    },
  };

  const dataSource = {
    manager,
    getRepository(target: any) {
      if (entityName(target) === 'OrganizationBranding') {
        return { findOne: jest.fn(async () => existingBranding) };
      }
      return { findOne: jest.fn(async () => null) };
    },
    async transaction(cb: (em: typeof manager) => Promise<any>) {
      insideTransaction = true;
      try {
        return await cb(manager);
      } finally {
        insideTransaction = false;
      }
    },
  };

  return {
    dataSource,
    saved,
    savedFor: (entity: string) => saved.filter((s) => s.entity === entity),
  };
}

function createConfig(overrides: Record<string, string> = {}) {
  return {
    get: (key: string, def?: string) => (key in overrides ? overrides[key] : def),
  };
}

const baseOnboardDto: OnboardTenantDto = {
  school_name: 'Safeway Driving School',
  owner_name: 'Test Owner',
  owner_email: 'Owner@Safeway.CO.KE',
  owner_phone: '254711111111',
  password: 'password123',
  subdomain: 'safeway',
} as OnboardTenantDto;

function buildService(dataSourceHarness: ReturnType<typeof createDataSource>, config = createConfig()) {
  return new TenantService(
    { requireOrgId: () => 'org-1' } as any,
    { findTenantProfile: jest.fn() } as any,
    { resolveFromSlug: jest.fn(), resolveRequired: jest.fn() } as any,
    { findActiveBranches: jest.fn(), findActiveCourses: jest.fn() } as any,
    config as any,
    dataSourceHarness.dataSource as any,
  );
}

describe('TenantService.onboard', () => {
  it('normalizes owner email and phone and stores a hashed password', async () => {
    const harness = createDataSource();
    const service = buildService(harness);

    const result = await service.onboard({ ...baseOnboardDto });

    expect(result.owner_email).toBe('owner@safeway.co.ke');

    const [ownerSave] = harness.savedFor('StaffUser');
    expect(ownerSave.data.email).toBe('owner@safeway.co.ke');
    expect(ownerSave.data.phone).toBe('+254711111111');
    expect(ownerSave.data.role).toBe(StaffRole.OWNER);
    expect(ownerSave.data.status).toBe(StaffStatus.ACTIVE);

    // Password is never persisted or returned in plaintext.
    expect(ownerSave.data.passwordHash).not.toContain('password123');
    expect(verifyPassword('password123', ownerSave.data.passwordHash)).toBe(true);
    expect(JSON.stringify(result)).not.toContain('password123');
  });

  it('preserves a phone number already in +E.164 form', async () => {
    const harness = createDataSource();
    const service = buildService(harness);

    await service.onboard({ ...baseOnboardDto, owner_phone: '+254711111111' });

    const [ownerSave] = harness.savedFor('StaffUser');
    expect(ownerSave.data.phone).toBe('+254711111111');
  });

  it('creates a new tenant unpublished by default with a Starter trial', async () => {
    const harness = createDataSource();
    const service = buildService(harness);

    await service.onboard({ ...baseOnboardDto });

    const [branding] = harness.savedFor('OrganizationBranding');
    expect(branding.data.publicProfileEnabled).toBe(false);
    expect(branding.data.publicApplyEnabled).toBe(false);
    expect(branding.data.subdomain).toBe('safeway');

    const [subscription] = harness.savedFor('Subscription');
    expect(subscription.data.status).toBe(SubscriptionStatus.TRIALING);
    expect(subscription.data.accessRestricted).toBe(false);
  });

  it('defaults the first branch to "Main Branch" when none is provided', async () => {
    const harness = createDataSource();
    const service = buildService(harness);

    await service.onboard({ ...baseOnboardDto });

    const [branch] = harness.savedFor('Branch');
    expect(branch.data.name).toBe('Main Branch');
    expect(branch.data.isActive).toBe(true);
  });

  it('creates the Starter plan when the platform has none yet', async () => {
    const harness = createDataSource({ existingStarterPlan: null });
    const service = buildService(harness);

    await service.onboard({ ...baseOnboardDto });

    expect(harness.savedFor('SubscriptionPlan')).toHaveLength(1);
  });

  it('builds tenant-scoped and platform-fallback URLs from configuration', async () => {
    const harness = createDataSource();
    const service = buildService(
      harness,
      createConfig({
        TENANT_DOMAIN_SUFFIX: 'drivva.co.ke',
        FRONTEND_PUBLIC_URL: 'https://drivva.co.ke',
      }),
    );

    const result = await service.onboard({ ...baseOnboardDto });

    expect(result.apply_url).toBe('https://safeway.drivva.co.ke/apply');
    expect(result.public_url).toBe('https://safeway.drivva.co.ke');
    expect(result.fallback_apply_url).toBe('https://drivva.co.ke/s/safeway/apply');
    expect(result.login_path).toBe('/admin/login');
  });

  describe('subdomain validation', () => {
    it('derives the slug from the school name when no subdomain is given', async () => {
      const harness = createDataSource();
      const service = buildService(harness);

      const result = await service.onboard({ ...baseOnboardDto, subdomain: undefined });

      expect(result.subdomain).toBe('safeway-driving-school');
    });

    it('rejects reserved subdomains', async () => {
      const harness = createDataSource();
      const service = buildService(harness);

      await expect(
        service.onboard({ ...baseOnboardDto, subdomain: 'admin' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(harness.saved).toHaveLength(0);
    });

    it('rejects subdomains that are too short to be valid', async () => {
      const harness = createDataSource();
      const service = buildService(harness);

      await expect(
        service.onboard({ ...baseOnboardDto, subdomain: 'ab' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(harness.saved).toHaveLength(0);
    });

    it('rejects a subdomain already taken by another tenant', async () => {
      const harness = createDataSource({ existingBranding: { subdomain: 'safeway' } });
      const service = buildService(harness);

      await expect(
        service.onboard({ ...baseOnboardDto }),
      ).rejects.toBeInstanceOf(ConflictException);
      // Duplicate check happens before any write — nothing is persisted.
      expect(harness.saved).toHaveLength(0);
    });
  });

  describe('atomicity', () => {
    it('surfaces the failure and performs every write inside the transaction', async () => {
      // Owner is the last record written; failing it exercises a mid-onboard error.
      const harness = createDataSource({ failOnSave: 'StaffUser' });
      const service = buildService(harness);

      await expect(service.onboard({ ...baseOnboardDto })).rejects.toThrow(
        /Simulated persistence failure/,
      );

      // Every record that did get written went through the transactional manager,
      // so a real database rolls them back together — no half-created tenant.
      expect(harness.saved.length).toBeGreaterThan(0);
      expect(harness.saved.every((record) => record.insideTransaction)).toBe(true);
    });
  });
});

describe('TenantService.setupReadiness', () => {
  function profileFor(overrides: any = {}) {
    return {
      organization: { id: 'org-1', name: 'Safeway Driving School', primaryPhone: '+254711111111', email: null },
      settings: { paymentRules: null },
      branding: {},
      subscription: null,
      ...overrides,
    };
  }

  function buildReadinessService(profile: any, readiness: any) {
    const harness = createDataSource({ readiness });
    const organizations = { findTenantProfile: jest.fn(async () => profile) };
    const service = new TenantService(
      { requireOrgId: () => 'org-1' } as any,
      organizations as any,
      {} as any,
      {} as any,
      createConfig() as any,
      harness.dataSource as any,
    );
    return service;
  }

  it('reports a brand-new tenant as not publishable and points to the next step', async () => {
    const service = buildReadinessService(profileFor(), {
      branches: [{ county: null }], // branch exists but has no county yet
      courseCount: 0,
      instructorCount: 0,
      vehicleCount: 0,
    });

    const readiness = await service.setupReadiness();

    expect(readiness.profile_complete).toBe(true);
    expect(readiness.branch_complete).toBe(false);
    expect(readiness.catalogue_complete).toBe(false);
    expect(readiness.public_page_ready).toBe(false);
    expect(readiness.incomplete_reason).toBe('Add a branch with a county');
  });

  it('marks a partially configured tenant publishable but flags missing staff/fleet/payments', async () => {
    const service = buildReadinessService(profileFor(), {
      branches: [{ county: 'Nairobi' }],
      courseCount: 2,
      instructorCount: 0,
      vehicleCount: 0,
    });

    const readiness = await service.setupReadiness();

    expect(readiness.branch_complete).toBe(true);
    expect(readiness.catalogue_complete).toBe(true);
    expect(readiness.public_page_ready).toBe(true);
    expect(readiness.staff_complete).toBe(false);
    expect(readiness.fleet_complete).toBe(false);
    expect(readiness.payments_complete).toBe(false);
    expect(readiness.incomplete_reason).toBe('Add at least one instructor');
  });

  it('reports a fully configured tenant as ready with no outstanding reason', async () => {
    const service = buildReadinessService(
      profileFor(),
      {
        branches: [{ county: 'Nairobi' }],
        courseCount: 3,
        instructorCount: 2,
        vehicleCount: 4,
        mpesaConfig: { environment: 'sandbox-stub', isActive: true },
      },
    );

    const readiness = await service.setupReadiness();

    expect(readiness).toMatchObject({
      profile_complete: true,
      branch_complete: true,
      catalogue_complete: true,
      staff_complete: true,
      fleet_complete: true,
      payments_complete: true,
      public_page_ready: true,
      incomplete_reason: null,
    });
  });

  it('throws when no tenant profile exists', async () => {
    const service = buildReadinessService(null, {});
    await expect(service.setupReadiness()).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('TenantService.updatePublishing', () => {
  function buildPublishingService(profile: any, readiness: any = {}) {
    const harness = createDataSource({ readiness });
    const organizations = { findTenantProfile: jest.fn(async () => profile) };
    const service = new TenantService(
      { requireOrgId: () => 'org-1' } as any,
      organizations as any,
      {} as any,
      {} as any,
      createConfig() as any,
      harness.dataSource as any,
    );
    return { service, harness, profile };
  }

  it('applies explicit publish toggles and persists the branding record', async () => {
    const branding = { publicProfileEnabled: false, publicApplyEnabled: false };
    const profile = {
      organization: { id: 'org-1', name: 'Safeway', primaryPhone: '+254711111111' },
      settings: null,
      branding,
      subscription: null,
    };
    const { service } = buildPublishingService(profile, {
      branches: [{ county: 'Nairobi' }],
      courseCount: 1,
    });

    const result = await service.updatePublishing({
      public_profile_enabled: true,
      public_apply_enabled: true,
    });

    expect(branding.publicProfileEnabled).toBe(true);
    expect(branding.publicApplyEnabled).toBe(true);
    expect(result.branding?.public_profile_enabled).toBe(true);
    expect(result.branding?.public_apply_enabled).toBe(true);
  });

  it('leaves an unspecified flag untouched', async () => {
    const branding = { publicProfileEnabled: true, publicApplyEnabled: false };
    const profile = {
      organization: { id: 'org-1', name: 'Safeway', primaryPhone: '+254711111111' },
      settings: null,
      branding,
      subscription: null,
    };
    const { service } = buildPublishingService(profile, {
      branches: [{ county: 'Nairobi' }],
      courseCount: 1,
    });

    await service.updatePublishing({ public_apply_enabled: true });

    expect(branding.publicApplyEnabled).toBe(true);
    expect(branding.publicProfileEnabled).toBe(true);
  });

  it('throws when the tenant has no branding record', async () => {
    const profile = {
      organization: { id: 'org-1', name: 'Safeway' },
      settings: null,
      branding: null,
      subscription: null,
    };
    const { service } = buildPublishingService(profile);

    await expect(
      service.updatePublishing({ public_apply_enabled: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects enabling applications until the minimum setup is ready', async () => {
    const branding = { publicProfileEnabled: false, publicApplyEnabled: false };
    const profile = {
      organization: { id: 'org-1', name: 'Safeway', primaryPhone: '+254711111111' },
      settings: null,
      branding,
      subscription: null,
    };
    const { service } = buildPublishingService(profile, {
      branches: [{ county: null }],
      courseCount: 0,
    });

    await expect(
      service.updatePublishing({ public_apply_enabled: true }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(branding.publicApplyEnabled).toBe(false);
  });

  it('allows disabling applications even when setup is incomplete', async () => {
    const branding = { publicProfileEnabled: true, publicApplyEnabled: true };
    const profile = {
      organization: { id: 'org-1', name: 'Safeway', primaryPhone: '+254711111111' },
      settings: null,
      branding,
      subscription: null,
    };
    const { service } = buildPublishingService(profile);

    await service.updatePublishing({ public_apply_enabled: false });

    expect(branding.publicApplyEnabled).toBe(false);
  });

  it('allows enabling profile preview before setup is ready (only applications are gated)', async () => {
    const branding = { publicProfileEnabled: false, publicApplyEnabled: false };
    const profile = {
      organization: { id: 'org-1', name: 'Safeway' },
      settings: null,
      branding,
      subscription: null,
    };
    // No readiness seeded: an incomplete tenant may still preview its profile.
    const { service } = buildPublishingService(profile);

    await service.updatePublishing({ public_profile_enabled: true });

    expect(branding.publicProfileEnabled).toBe(true);
    expect(branding.publicApplyEnabled).toBe(false);
  });

  it('rejects enabling applications while the public profile is unpublished', async () => {
    const branding = { publicProfileEnabled: false, publicApplyEnabled: false };
    const profile = {
      organization: { id: 'org-1', name: 'Safeway', primaryPhone: '+254711111111' },
      settings: null,
      branding,
      subscription: null,
    };
    const { service } = buildPublishingService(profile, {
      branches: [{ county: 'Nairobi' }],
      courseCount: 1,
    });

    await expect(
      service.updatePublishing({ public_apply_enabled: true }),
    ).rejects.toThrow('Publish the school profile before enabling applications');
  });
});

describe('TenantService.publicAvailabilityBySlug', () => {
  it('returns disabled availability without exposing an unpublished profile', async () => {
    const harness = createDataSource();
    const organizations = {
      findTenantProfile: jest.fn(async () => ({
        organization: { name: 'Safeway' },
        settings: { allowOnlineBooking: true },
        branding: {
          subdomain: 'safeway',
          publicProfileEnabled: false,
          publicApplyEnabled: false,
        },
      })),
    };
    const service = new TenantService(
      {} as any,
      organizations as any,
      { resolveRequired: jest.fn(async () => ({ organizationId: 'org-1' })) } as any,
      {} as any,
      createConfig() as any,
      harness.dataSource as any,
    );

    await expect(service.publicAvailabilityBySlug('safeway')).resolves.toEqual({
      name: 'Safeway',
      slug: 'safeway',
      public_profile_enabled: false,
      public_apply_enabled: false,
    });
  });
});
