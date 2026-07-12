import { GraphQLError } from 'graphql';
import {
  PlatformRole,
  TenantActionCategory,
  TenantActionSourceType,
  TenantActionStatus,
} from '../database/enums';
import { TenantActionService } from './tenant-action.service';

describe('TenantActionService command safety', () => {
  const actor = { id: 'user-1', role: PlatformRole.PLATFORM_ADMIN } as any;

  function harness(item: any) {
    const qb = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn(async () => item),
    };
    const itemRepo = {
      createQueryBuilder: jest.fn(() => qb),
      save: jest.fn(async (value) => ({ ...value, version: value.version + 1 })),
    };
    const eventRepo = { create: jest.fn((value) => value), save: jest.fn(async (value) => value) };
    const auditRepo = { create: jest.fn((value) => value), save: jest.fn(async (value) => value) };
    const manager = {
      getRepository: jest.fn((entity: any) => {
        if (entity.name === 'TenantActionItem') return itemRepo;
        if (entity.name === 'TenantActionEvent') return eventRepo;
        return auditRepo;
      }),
    };
    const dataSource = { transaction: jest.fn(async (work) => work(manager)) };
    return { service: new TenantActionService(dataSource as any, {} as any), dataSource, itemRepo, eventRepo, auditRepo };
  }

  it('rejects stale versions before writing action, event, or audit', async () => {
    const h = harness({ id: 'action-1', organizationId: 'org-1', version: 3, status: TenantActionStatus.OPEN, category: TenantActionCategory.SUPPORT });
    await expect(h.service.acknowledge('action-1', actor, 2)).rejects.toMatchObject({
      extensions: expect.objectContaining({ code: 'ACTION_VERSION_CONFLICT' }),
    });
    expect(h.itemRepo.save).not.toHaveBeenCalled();
    expect(h.eventRepo.save).not.toHaveBeenCalled();
    expect(h.auditRepo.save).not.toHaveBeenCalled();
  });

  it('writes action, accurate event transition, and audit in one transaction', async () => {
    const h = harness({ id: 'action-1', organizationId: 'org-1', version: 1, status: TenantActionStatus.OPEN, category: TenantActionCategory.SUPPORT });
    await h.service.acknowledge('action-1', actor, 1);
    expect(h.dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(h.eventRepo.create).toHaveBeenCalledWith(expect.objectContaining({
      fromStatus: TenantActionStatus.OPEN,
      toStatus: TenantActionStatus.ACKNOWLEDGED,
    }));
    expect(h.auditRepo.save).toHaveBeenCalledTimes(1);
  });

  it('prevents support operators from changing billing actions', async () => {
    const h = harness({ id: 'action-1', organizationId: 'org-1', version: 1, status: TenantActionStatus.OPEN, category: TenantActionCategory.BILLING });
    await expect(h.service.acknowledge('action-1', { id: 'support-1', role: PlatformRole.PLATFORM_SUPPORT } as any, 1))
      .rejects.toMatchObject({ extensions: expect.objectContaining({ code: 'ACTION_PERMISSION_DENIED' }) });
    expect(h.itemRepo.save).not.toHaveBeenCalled();
  });
});
