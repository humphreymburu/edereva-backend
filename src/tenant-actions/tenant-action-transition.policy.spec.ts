import { TenantActionStatus } from '../database/enums';
import { ActionTransitionError, validateTransition } from './tenant-action-transition.policy';

describe('tenant action transition policy', () => {
  const allowed: Array<[TenantActionStatus, TenantActionStatus]> = [
    [TenantActionStatus.OPEN, TenantActionStatus.ACKNOWLEDGED],
    [TenantActionStatus.OPEN, TenantActionStatus.IN_PROGRESS],
    [TenantActionStatus.ACKNOWLEDGED, TenantActionStatus.IN_PROGRESS],
    [TenantActionStatus.IN_PROGRESS, TenantActionStatus.SNOOZED],
    [TenantActionStatus.SNOOZED, TenantActionStatus.OPEN],
    [TenantActionStatus.ESCALATED, TenantActionStatus.RESOLVED],
    [TenantActionStatus.RESOLVED, TenantActionStatus.OPEN],
  ];

  it.each(allowed)('allows %s -> %s', (from, to) => {
    expect(() => validateTransition(from, to)).not.toThrow();
  });

  it.each([
    [TenantActionStatus.RESOLVED, TenantActionStatus.IN_PROGRESS],
    [TenantActionStatus.CANCELLED, TenantActionStatus.RESOLVED],
    [TenantActionStatus.ACKNOWLEDGED, TenantActionStatus.OPEN],
  ])('rejects %s -> %s', (from, to) => {
    expect(() => validateTransition(from, to)).toThrow(ActionTransitionError);
  });
});
