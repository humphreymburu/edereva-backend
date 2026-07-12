import { TenantActionStatus } from '../database/enums';

export class ActionTransitionError extends Error {
  constructor(
    public readonly fromStatus: TenantActionStatus,
    public readonly toStatus: TenantActionStatus,
  ) {
    super(`Invalid transition: ${fromStatus} -> ${toStatus}`);
    this.name = 'ACTION_TRANSITION_INVALID';
  }
}

const TRANSITIONS: Record<TenantActionStatus, TenantActionStatus[]> = {
  [TenantActionStatus.OPEN]: [
    TenantActionStatus.ACKNOWLEDGED,
    TenantActionStatus.IN_PROGRESS,
    TenantActionStatus.SNOOZED,
    TenantActionStatus.ESCALATED,
    TenantActionStatus.RESOLVED,
    TenantActionStatus.CANCELLED,
  ],
  [TenantActionStatus.ACKNOWLEDGED]: [
    TenantActionStatus.IN_PROGRESS,
    TenantActionStatus.SNOOZED,
    TenantActionStatus.ESCALATED,
    TenantActionStatus.RESOLVED,
    TenantActionStatus.CANCELLED,
  ],
  [TenantActionStatus.IN_PROGRESS]: [
    TenantActionStatus.ACKNOWLEDGED,
    TenantActionStatus.SNOOZED,
    TenantActionStatus.ESCALATED,
    TenantActionStatus.RESOLVED,
    TenantActionStatus.CANCELLED,
  ],
  [TenantActionStatus.SNOOZED]: [
    TenantActionStatus.OPEN,
    TenantActionStatus.ACKNOWLEDGED,
    TenantActionStatus.ESCALATED,
    TenantActionStatus.RESOLVED,
    TenantActionStatus.CANCELLED,
  ],
  [TenantActionStatus.ESCALATED]: [
    TenantActionStatus.ACKNOWLEDGED,
    TenantActionStatus.IN_PROGRESS,
    TenantActionStatus.SNOOZED,
    TenantActionStatus.RESOLVED,
    TenantActionStatus.CANCELLED,
  ],
  [TenantActionStatus.RESOLVED]: [
    TenantActionStatus.OPEN,
  ],
  [TenantActionStatus.CANCELLED]: [
    TenantActionStatus.OPEN,
  ],
};

export function validateTransition(
  from: TenantActionStatus,
  to: TenantActionStatus,
): void {
  if (from === to) return;
  const allowed = TRANSITIONS[from];
  if (!allowed || !allowed.includes(to)) {
    throw new ActionTransitionError(from, to);
  }
}

export function isSensitiveTransition(to: TenantActionStatus, hadAssignee: boolean): boolean {
  if (to === TenantActionStatus.SNOOZED) return true;
  if (to === TenantActionStatus.ESCALATED) return true;
  if (to === TenantActionStatus.CANCELLED) return true;
  if (to === TenantActionStatus.RESOLVED) return true;
  if (to === TenantActionStatus.OPEN && hadAssignee) return true;
  return false;
}
