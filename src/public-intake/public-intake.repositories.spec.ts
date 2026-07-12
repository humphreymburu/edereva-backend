import { PublicApplicationsRepository, PublicEnquiriesRepository } from './public-intake.repositories';

describe('Public intake repositories tenant scoping', () => {
  it('scopes public application raw-id lookup by organization', async () => {
    const appRepo = {
      findOne: jest.fn(async () => null),
    };
    const repo = new PublicApplicationsRepository(appRepo as any, {} as any);

    await repo.findById('app-1', 'org-1');

    expect(appRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'app-1', organizationId: 'org-1' },
    });
  });

  it('scopes public application reference lookup by organization', async () => {
    const appRepo = {
      findOne: jest.fn(async () => null),
    };
    const repo = new PublicApplicationsRepository(appRepo as any, {} as any);

    await repo.findByReference('APP-2026-123456', 'org-1');

    expect(appRepo.findOne).toHaveBeenCalledWith({
      where: [
        { id: 'APP-2026-123456', organizationId: 'org-1' },
        { applicationNumber: 'APP-2026-123456', organizationId: 'org-1' },
      ],
    });
  });

  it('lists recent public applications only inside one organization', async () => {
    const appRepo = {
      find: jest.fn(async () => []),
    };
    const repo = new PublicApplicationsRepository(appRepo as any, {} as any);

    await repo.findRecent('org-1');

    expect(appRepo.find).toHaveBeenCalledWith({
      where: { organizationId: 'org-1' },
      order: { submittedAt: 'DESC', createdAt: 'DESC' },
      take: 100,
    });
  });

  it('scopes public enquiry raw-id lookup by organization', async () => {
    const enquiryRepo = {
      findOne: jest.fn(async () => null),
    };
    const repo = new PublicEnquiriesRepository(enquiryRepo as any);

    await repo.findById('enq-1', 'org-1');

    expect(enquiryRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'enq-1', organizationId: 'org-1' },
    });
  });

  it('scopes public enquiry reference lookup by organization', async () => {
    const enquiryRepo = {
      findOne: jest.fn(async () => null),
    };
    const repo = new PublicEnquiriesRepository(enquiryRepo as any);

    await repo.findByReference('ENQ-2026-123456', 'org-1');

    expect(enquiryRepo.findOne).toHaveBeenCalledWith({
      where: [
        { id: 'ENQ-2026-123456', organizationId: 'org-1' },
        { enquiryNumber: 'ENQ-2026-123456', organizationId: 'org-1' },
      ],
    });
  });
});
