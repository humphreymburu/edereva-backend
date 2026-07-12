import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrganizationStatus } from '../database/enums';
import { TenantAccessPolicyService } from './tenant-access-policy.service';

describe('TenantAccessPolicyService', () => {
  const organizations = { findTenantProfile: jest.fn() };
  let service: TenantAccessPolicyService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TenantAccessPolicyService(organizations as any);
  });

  it('allows an active unrestricted tenant', async () => {
    organizations.findTenantProfile.mockResolvedValue({
      organization: { status: OrganizationStatus.ACTIVE },
      subscription: { accessRestricted: false },
    });

    await expect(service.assertAvailable('org-1')).resolves.toBeUndefined();
  });

  it('denies a suspended tenant with a stable code', async () => {
    organizations.findTenantProfile.mockResolvedValue({
      organization: { status: OrganizationStatus.SUSPENDED },
      subscription: { accessRestricted: false },
    });

    await expect(service.assertAvailable('org-1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'TENANT_SUSPENDED' }),
    });
  });

  it('denies a restricted tenant with a stable code', async () => {
    organizations.findTenantProfile.mockResolvedValue({
      organization: { status: OrganizationStatus.ACTIVE },
      subscription: { accessRestricted: true },
    });

    await expect(service.assertAvailable('org-1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'TENANT_ACCESS_RESTRICTED' }),
    });
  });

  it('does not expose a missing organization', async () => {
    organizations.findTenantProfile.mockResolvedValue(null);
    await expect(service.assertAvailable('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('filters unavailable organizations from portal discovery', async () => {
    organizations.findTenantProfile.mockImplementation(async (id: string) => ({
      organization: { status: id === 'suspended' ? OrganizationStatus.SUSPENDED : OrganizationStatus.ACTIVE },
      subscription: { accessRestricted: id === 'restricted' },
    }));

    await expect(
      service.filterAvailableOrganizationIds(['active', 'suspended', 'restricted']),
    ).resolves.toEqual(['active']);
  });
});
