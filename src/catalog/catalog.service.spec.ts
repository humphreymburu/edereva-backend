import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CatalogService } from './catalog.service';

describe('CatalogService tenant-scoped public lookups', () => {
  function createHarness(initialOrgId = 'org-safeway') {
    let organizationId = initialOrgId;
    const byOrg: Record<string, any> = {
      'org-safeway': {
        branches: [{ id: 'safe-branch', name: 'Ngara', code: 'NGR', town: 'Nairobi', organizationId: 'org-safeway', isActive: true }],
        courses: [{ id: 'safe-crs-1', name: 'Class B Full', requiredPracticalHours: 18, defaultFeeKes: '25000.00', organizationId: 'org-safeway', isActive: true }],
        instructors: [{ id: 'safe-ins-1', fullName: 'Peter Kamau', phone: '0712345678', organizationId: 'org-safeway', isActive: true, ntsaBadgeExpiry: '2026-12-31' }],
        vehicles: [{ id: 'safe-veh-1', registrationNumber: 'KDA 123A', make: 'Toyota', model: 'Vitz', organizationId: 'org-safeway', status: 'ACTIVE', inspectionExpiry: '2026-12-31', acquisitionCost: '500000.00', currentOdometerKm: '50000' }],
        categories: [{ id: 'safe-cat-b', code: 'B', name: 'Class B - Light Vehicle' }],
        stages: [
          {
            id: 'safe-stage-beg',
            drivingCategoryId: 'safe-cat-b',
            code: 'B-BEG',
            name: 'Beginner',
            defaultFeeKes: '25000.00',
            extraChargesKes: '650.00',
            ageLimitYears: 18,
            requiredExperienceYears: null,
            prerequisiteStageCode: null,
          },
        ],
      },
      'org-ngara': {
        branches: [{ id: 'ngara-branch', name: 'Ngara', code: 'NGR', town: 'Nairobi', organizationId: 'org-ngara', isActive: true }],
        courses: [{ id: 'ngara-crs-1', name: 'Class B Full', requiredPracticalHours: 18, defaultFeeKes: '27000.00', organizationId: 'org-ngara', isActive: true }],
        instructors: [{ id: 'ngara-ins-1', fullName: 'Jane Wanjiru', phone: '0723456789', organizationId: 'org-ngara', isActive: true, ntsaBadgeExpiry: '2026-12-31' }],
        vehicles: [{ id: 'ngara-veh-1', registrationNumber: 'KCB 456B', make: 'Nissan', model: 'Note', organizationId: 'org-ngara', status: 'ACTIVE', inspectionExpiry: '2026-12-31', acquisitionCost: '600000.00', currentOdometerKm: '30000' }],
        categories: [{ id: 'ngara-cat-b', code: 'B', name: 'Class B - Light Vehicle' }],
        stages: [
          {
            id: 'ngara-stage-beg',
            drivingCategoryId: 'ngara-cat-b',
            code: 'B-BEG',
            name: 'Beginner',
            defaultFeeKes: '27000.00',
            extraChargesKes: '650.00',
            ageLimitYears: 18,
            requiredExperienceYears: null,
            prerequisiteStageCode: null,
          },
        ],
      },
    };
    const repo = {
      findActiveBranches: jest.fn(async (orgId: string) => byOrg[orgId]?.branches ?? []),
      findBranchById: jest.fn(async (orgId: string, id: string) => {
        const branches = byOrg[orgId]?.branches ?? [];
        return branches.find((b: any) => b.id === id) ?? null;
      }),
      saveBranch: jest.fn(async (branch: any) => branch),
      findActiveCourses: jest.fn(async (orgId: string) => byOrg[orgId]?.courses ?? []),
      findInstructors: jest.fn(async (orgId: string) => byOrg[orgId]?.instructors ?? []),
      findVehicles: jest.fn(async (orgId: string) => byOrg[orgId]?.vehicles ?? []),
      findActiveProductCategories: jest.fn(async () => []),
      findActiveDrivingCategories: jest.fn(async (orgId: string) => byOrg[orgId]?.categories ?? []),
      findActiveStudyModes: jest.fn(async () => []),
      findActiveStages: jest.fn(async (orgId: string) => byOrg[orgId]?.stages ?? []),
      findActiveCompanies: jest.fn(async () => []),
    };
    const service = new CatalogService(
      {
        requireOrgId: () => organizationId,
        getCurrentOrgIdOrDevFallback: async () => organizationId,
      } as any,
      repo as any,
    );

    return {
      service,
      repo,
      setOrg: (next: string) => {
        organizationId = next;
      },
    };
  }

  it('keeps overlapping course and stage names isolated by organization', async () => {
    const harness = createHarness();

    const safeway = await harness.service.publicLookups();
    harness.setOrg('org-ngara');
    const ngara = await harness.service.publicLookups();

    expect(safeway.branches[0]).toMatchObject({ id: 'safe-branch', name: 'Ngara' });
    expect(ngara.branches[0]).toMatchObject({ id: 'ngara-branch', name: 'Ngara' });
    expect(safeway.driving_categories[0]).toMatchObject({
      id: 'safe-cat-b',
      name: 'Class B - Light Vehicle',
    });
    expect(ngara.driving_categories[0]).toMatchObject({
      id: 'ngara-cat-b',
      name: 'Class B - Light Vehicle',
    });
    expect(safeway.driving_categories[0].stages[0]).toMatchObject({
      id: 'safe-stage-beg',
      name: 'Beginner',
      default_fee_kes: '25000.00',
    });
    expect(ngara.driving_categories[0].stages[0]).toMatchObject({
      id: 'ngara-stage-beg',
      name: 'Beginner',
      default_fee_kes: '27000.00',
    });
    expect(harness.repo.findActiveStages).toHaveBeenCalledWith('org-safeway');
    expect(harness.repo.findActiveStages).toHaveBeenCalledWith('org-ngara');
  });

  it('returns only the current organization branches', async () => {
    const harness = createHarness('org-safeway');
    const safeway = await harness.service.branches();
    expect(safeway).toHaveLength(1);
    expect(safeway[0].id).toBe('safe-branch');

    harness.setOrg('org-ngara');
    const ngara = await harness.service.branches();
    expect(ngara).toHaveLength(1);
    expect(ngara[0].id).toBe('ngara-branch');
  });

  it('returns only the current organization courses', async () => {
    const harness = createHarness('org-safeway');
    const safeway = await harness.service.courses();
    expect(safeway).toHaveLength(1);
    expect(safeway[0].id).toBe('safe-crs-1');

    harness.setOrg('org-ngara');
    const ngara = await harness.service.courses();
    expect(ngara).toHaveLength(1);
    expect(ngara[0].id).toBe('ngara-crs-1');
  });

  it('returns only the current organization instructors', async () => {
    const harness = createHarness('org-safeway');
    const safeway = await harness.service.instructors();
    expect(safeway).toHaveLength(1);
    expect(safeway[0].id).toBe('safe-ins-1');

    harness.setOrg('org-ngara');
    const ngara = await harness.service.instructors();
    expect(ngara).toHaveLength(1);
    expect(ngara[0].id).toBe('ngara-ins-1');
  });

  it('returns only the current organization vehicles', async () => {
    const harness = createHarness('org-safeway');
    const safeway = await harness.service.vehicles();
    expect(safeway).toHaveLength(1);
    expect(safeway[0].id).toBe('safe-veh-1');

    harness.setOrg('org-ngara');
    const ngara = await harness.service.vehicles();
    expect(ngara).toHaveLength(1);
    expect(ngara[0].id).toBe('ngara-veh-1');
  });

  it('rejects updating a branch from another organization', async () => {
    const harness = createHarness('org-safeway');
    await expect(
      harness.service.updateBranch({ id: 'ngara-branch', name: 'Renamed' }),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('CatalogService.initializeStarterCatalogue', () => {
  it('creates the starter records once and reuses them on retry', async () => {
    const records = new Map<string, any>();
    let sequence = 0;
    const save = jest.fn(async (record: any) => {
      if (!record.id) record.id = `record-${++sequence}`;
      const key = `${record.__entity}:${record.organizationId}:${record.externalCode ?? record.code}`;
      records.set(key, record);
      return record;
    });
    const manager = {
      getRepository(target: any) {
        const entity = target.name;
        return {
          findOne: async ({ where }: any) => {
            const code = where.externalCode ?? where.code;
            if (entity === 'DrivingStage') {
              return Array.from(records.values()).find(
                (record: any) => record.__entity === entity &&
                  record.organizationId === where.organizationId &&
                  record.drivingCategoryId === where.drivingCategoryId &&
                  record.code === where.code,
              ) ?? null;
            }
            return records.get(`${entity}:${where.organizationId}:${code}`) ?? null;
          },
          create: (data: any) => ({ __entity: entity, ...data }),
          save,
        };
      },
    };
    const dataSource = { transaction: (callback: any) => callback(manager) };
    const repo = { findActiveCourses: jest.fn(async () => []) };
    const service = new CatalogService(
      { requireOrgId: () => 'org-1' } as any,
      repo as any,
      dataSource as any,
    );

    await service.initializeStarterCatalogue();
    const savesAfterFirstRun = save.mock.calls.length;
    await service.initializeStarterCatalogue();

    expect(savesAfterFirstRun).toBe(9);
    expect(save).toHaveBeenCalledTimes(savesAfterFirstRun);
  });
});
