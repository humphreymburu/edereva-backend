import { PortalRepository } from './portal.repository';

describe('PortalRepository tenant scoping', () => {
  it('scopes student raw-id lookup by organization', async () => {
    const studentRepo = {
      findOne: jest.fn(async () => null),
    };
    const repo = new PortalRepository(
      studentRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await repo.findStudentById('student-1', 'org-1');

    expect(studentRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'student-1', organizationId: 'org-1' },
      relations: { primaryBranch: true },
    });
  });
});
