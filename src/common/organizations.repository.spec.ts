import { CustomDomainStatus } from '../database/enums';
import { OrganizationsRepository } from './organizations.repository';

describe('OrganizationsRepository', () => {
  it('only resolves verified custom domains', async () => {
    const brandingRepo = {
      findOne: jest.fn(async () => null),
    };
    const repo = new OrganizationsRepository(
      {} as any,
      {} as any,
      brandingRepo as any,
      {} as any,
    );

    await repo.findBrandingByCustomDomain('apply.school.co.ke');

    expect(brandingRepo.findOne).toHaveBeenCalledWith({
      where: {
        customDomain: 'apply.school.co.ke',
        customDomainStatus: CustomDomainStatus.VERIFIED,
      },
    });
  });
});
