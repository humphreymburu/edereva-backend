import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { GraphQLError } from 'graphql';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import { TenantActionEvent, TenantActionItem } from '../database/entities/tenant-action.entities';
import { PlatformAuditLog, PlatformUser } from '../database/entities/platform.entities';
import {
  PlatformRole,
  PlatformUserStatus,
  TenantActionActorType,
  TenantActionCategory,
  TenantActionEventType,
  TenantActionResolutionCode,
  TenantActionSeverity,
  TenantActionSourceType,
  TenantActionStatus,
} from '../database/enums';
import { PlatformActionFilterInput } from './tenant-action.inputs';
import { TenantActionRepository } from './tenant-action.repository';
import { ActionTransitionError, validateTransition } from './tenant-action-transition.policy';

export interface CreateActionParams {
  organizationId: string;
  category: TenantActionCategory;
  severity: TenantActionSeverity;
  sourceType: TenantActionSourceType;
  sourceKey?: string;
  sourceEntityType?: string;
  sourceEntityId?: string;
  title: string;
  description: string;
  affectedCapabilities?: string[];
  remediationType?: string;
  remediationUrl?: string;
  remediationInstructions?: string;
  dueAt?: Date | null;
  createdByPlatformUserId?: string;
  assignedPlatformUserId?: string;
  deduplicationKey?: string;
  metadata?: Record<string, unknown>;
}

type TransitionResult = { item: TenantActionItem; previousStatus: TenantActionStatus };

const CLOSED = [TenantActionStatus.RESOLVED, TenantActionStatus.CANCELLED];
const BILLING_CATEGORIES = [TenantActionCategory.BILLING, TenantActionCategory.SUBSCRIPTION];

function actionError(code: string, message: string, details?: Record<string, unknown>): never {
  throw new GraphQLError(message, { extensions: { code, ...details } });
}

function requireReason(reason: string | undefined, label: string): string {
  const value = reason?.trim() ?? '';
  if (value.length < 10 || value.length > 500) {
    actionError('ACTION_REASON_REQUIRED', `${label} must be between 10 and 500 characters`);
  }
  return value;
}

@Injectable()
export class TenantActionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly repository: TenantActionRepository,
  ) {}

  async findMany(filters: PlatformActionFilterInput | undefined, actor: PlatformUser) {
    const page = Math.max(1, filters?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters?.page_size ?? 25));
    const effective = this.applyReadScope(filters, actor);
    const qb = this.repository.buildFilterQuery(effective, actor.id);
    const total = await qb.getCount();

    const sortMap: Record<string, string> = {
      created_at: 'action.createdAt',
      updated_at: 'action.updatedAt',
      due_at: 'action.dueAt',
      severity: 'action.severity',
      title: 'action.title',
    };
    const sort = filters?.sort ?? 'priority';
    if (sort === 'priority') {
      qb.addSelect(
        `CASE action.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END`,
        'severity_rank',
      )
        .addSelect(`CASE WHEN action.dueAt IS NOT NULL AND action.dueAt < NOW() THEN 1 ELSE 0 END`, 'overdue_rank')
        .orderBy('severity_rank', 'DESC')
        .addOrderBy('overdue_rank', 'DESC')
        .addOrderBy('action.dueAt', 'ASC', 'NULLS LAST')
        .addOrderBy('action.updatedAt', 'DESC')
        .addOrderBy('action.id', 'ASC');
    } else {
      const match = /^(created_at|updated_at|due_at|severity|title)_(asc|desc)$/.exec(sort);
      const field = match?.[1] ?? 'created_at';
      const direction = (match?.[2] ?? 'desc').toUpperCase() as 'ASC' | 'DESC';
      qb.orderBy(sortMap[field], direction).addOrderBy('action.id', 'ASC');
    }

    qb.skip((page - 1) * pageSize).take(pageSize);
    const items = await qb.getMany();
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async findById(id: string, actor?: PlatformUser): Promise<TenantActionItem> {
    const item = await this.repository.repo.findOne({
      where: { id },
      relations: ['organization', 'assignedPlatformUser'],
    });
    if (!item) actionError('ACTION_NOT_FOUND', `Action item ${id} was not found`);
    if (actor) this.assertCanRead(actor, item);
    return item;
  }

  async listAssignableUsers(actor: PlatformUser) {
    if (actor.role === PlatformRole.PLATFORM_READONLY) actionError('ACTION_PERMISSION_DENIED', 'Read-only operators cannot assign actions');
    return this.dataSource.getRepository(PlatformUser).find({
      where: { status: PlatformUserStatus.ACTIVE },
      order: { fullName: 'ASC' },
    });
  }

  async createManualAction(params: CreateActionParams, actor: PlatformUser): Promise<TenantActionItem> {
    this.assertCanMutateCategory(actor, params.category, 'create');
    if (params.sourceType !== TenantActionSourceType.MANUAL) {
      actionError('ACTION_PERMISSION_DENIED', 'Manual creation must use source_type=manual');
    }
    const id = await this.createOrReconcileAction({ ...params, createdByPlatformUserId: actor.id });
    return this.findById(id, actor);
  }

  async createOrReconcileAction(params: CreateActionParams): Promise<string> {
    const deduplicationKey = params.deduplicationKey ?? this.buildDeduplicationKey(params);
    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(TenantActionItem);
        const existing = await repo.createQueryBuilder('action')
          .setLock('pessimistic_write')
          .where('action.deduplicationKey = :key', { key: deduplicationKey })
          .andWhere('action.status NOT IN (:...closed)', { closed: CLOSED })
          .getOne();

        if (existing) {
          existing.lastDetectedAt = new Date();
          existing.occurrenceCount += 1;
          existing.severity = this.escalateSeverity(existing.severity, params.severity);
          if (params.dueAt && (!existing.dueAt || params.dueAt < existing.dueAt)) existing.dueAt = params.dueAt;
          const saved = await repo.save(existing);
          await this.appendEvent(manager, saved, TenantActionEventType.DETECTED, TenantActionActorType.SYSTEM, null, {
            sourceKey: params.sourceKey ?? null,
          });
          return saved.id;
        }

        const item = repo.create({
          organizationId: params.organizationId,
          category: params.category,
          severity: params.severity,
          status: TenantActionStatus.OPEN,
          title: params.title,
          description: params.description,
          sourceType: params.sourceType,
          sourceKey: params.sourceKey ?? null,
          sourceEntityType: params.sourceEntityType ?? null,
          sourceEntityId: params.sourceEntityId ?? null,
          deduplicationKey,
          affectedCapabilities: params.affectedCapabilities ?? [],
          remediationType: params.remediationType ?? null,
          remediationUrl: params.remediationUrl ?? null,
          remediationInstructions: params.remediationInstructions ?? null,
          dueAt: params.dueAt ?? null,
          createdByPlatformUserId: params.createdByPlatformUserId ?? null,
          assignedPlatformUserId: params.assignedPlatformUserId ?? null,
          lastDetectedAt: new Date(),
          occurrenceCount: 1,
          metadata: params.metadata ?? {},
        });
        const saved = await repo.save(item);
        await this.appendEvent(
          manager,
          saved,
          TenantActionEventType.CREATED,
          params.createdByPlatformUserId ? TenantActionActorType.PLATFORM_USER : TenantActionActorType.SYSTEM,
          params.createdByPlatformUserId ?? null,
        );
        if (params.createdByPlatformUserId) {
          await this.writeAudit(manager, params.createdByPlatformUserId, 'tenant_action.create', saved, null, {
            status: saved.status,
          });
        }
        return saved.id;
      });
    } catch (error) {
      if (error instanceof QueryFailedError && (error as any).driverError?.code === '23505') {
        const existing = await this.repository.findByDeduplicationKey(deduplicationKey);
        if (existing) return this.createOrReconcileAction(params);
      }
      throw error;
    }
  }

  acknowledge(id: string, actor: PlatformUser, version: number) {
    return this.transition(id, actor, version, TenantActionStatus.ACKNOWLEDGED, TenantActionEventType.ACKNOWLEDGED, (item) => {
      item.acknowledgedById = actor.id;
      item.acknowledgedAt = new Date();
    });
  }

  start(id: string, actor: PlatformUser, version: number) {
    return this.transition(id, actor, version, TenantActionStatus.IN_PROGRESS, TenantActionEventType.STARTED, (item) => {
      item.startedById = actor.id;
      item.startedAt = new Date();
    });
  }

  assign(id: string, actor: PlatformUser, assigneeId: string | null, version: number, reason?: string) {
    return this.command(id, actor, version, 'assign', async (manager, item) => {
      if (assigneeId) {
        const assignee = await manager.getRepository(PlatformUser).findOneBy({ id: assigneeId });
        if (!assignee || assignee.status !== PlatformUserStatus.ACTIVE) {
          actionError('ACTION_ASSIGNEE_INVALID', 'Assignee must be an active platform user');
        }
      }
      const previous = item.assignedPlatformUserId;
      const normalizedReason = previous && previous !== assigneeId ? requireReason(reason, 'Reassignment reason') : reason?.trim();
      item.assignedPlatformUserId = assigneeId;
      const saved = await manager.getRepository(TenantActionItem).save(item);
      await this.appendEvent(manager, saved, TenantActionEventType.ASSIGNED, TenantActionActorType.PLATFORM_USER, actor.id, {
        assignedFrom: previous,
        assignedTo: assigneeId,
      }, normalizedReason);
      await this.writeAudit(manager, actor.id, 'tenant_action.assign', saved, { assignedTo: previous }, { assignedTo: assigneeId }, normalizedReason);
      return saved;
    });
  }

  snooze(id: string, actor: PlatformUser, until: Date, reason: string, version: number) {
    if (!Number.isFinite(until.getTime()) || until <= new Date()) actionError('VALIDATION_FAILED', 'Snooze time must be in the future');
    const note = requireReason(reason, 'Snooze reason');
    return this.transition(id, actor, version, TenantActionStatus.SNOOZED, TenantActionEventType.SNOOZED, (item) => {
      item.snoozedUntil = until;
      item.snoozedById = actor.id;
    }, note, { snoozedUntil: until.toISOString() });
  }

  escalate(id: string, actor: PlatformUser, reason: string, version: number) {
    const note = requireReason(reason, 'Escalation reason');
    return this.transition(id, actor, version, TenantActionStatus.ESCALATED, TenantActionEventType.ESCALATED, (item) => {
      item.escalatedAt = new Date();
    }, note);
  }

  resolve(id: string, actor: PlatformUser, code: TenantActionResolutionCode, note: string, version: number) {
    const reason = requireReason(note, 'Resolution note');
    return this.command(id, actor, version, 'resolve', async (manager, item) => {
      if (item.sourceType !== TenantActionSourceType.MANUAL && code !== TenantActionResolutionCode.OVERRIDE) {
        actionError('ACTION_SOURCE_STILL_ACTIVE', 'Reconcile the tenant source before resolving an automated action');
      }
      if (code === TenantActionResolutionCode.OVERRIDE && ![PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN].includes(actor.role)) {
        actionError('ACTION_PERMISSION_DENIED', 'Only platform owner/admin can override an automated source');
      }
      const previous = item.status;
      this.validateTransition(previous, TenantActionStatus.RESOLVED);
      item.status = TenantActionStatus.RESOLVED;
      item.resolvedByPlatformUserId = actor.id;
      item.resolvedAt = new Date();
      item.resolutionCode = code;
      item.resolutionNote = reason;
      const saved = await manager.getRepository(TenantActionItem).save(item);
      await this.appendEvent(manager, saved, TenantActionEventType.RESOLVED, TenantActionActorType.PLATFORM_USER, actor.id, { resolutionCode: code }, reason, previous, saved.status);
      await this.writeAudit(manager, actor.id, 'tenant_action.resolve', saved, { status: previous }, { status: saved.status, resolutionCode: code }, reason);
      return saved;
    });
  }

  reopen(id: string, actor: PlatformUser, reason: string, version: number) {
    const note = requireReason(reason, 'Reopen reason');
    return this.transition(id, actor, version, TenantActionStatus.OPEN, TenantActionEventType.REOPENED, (item) => {
      item.resolvedByPlatformUserId = null;
      item.resolvedAt = null;
      item.resolutionCode = null;
      item.resolutionNote = null;
      item.cancelledByPlatformUserId = null;
      item.cancelledAt = null;
      item.cancellationReason = null;
    }, note);
  }

  cancel(id: string, actor: PlatformUser, reason: string, version: number) {
    const note = requireReason(reason, 'Cancellation reason');
    return this.transition(id, actor, version, TenantActionStatus.CANCELLED, TenantActionEventType.CANCELLED, (item) => {
      item.cancelledByPlatformUserId = actor.id;
      item.cancelledAt = new Date();
      item.cancellationReason = note;
    }, note);
  }

  addNote(id: string, actor: PlatformUser, note: string): Promise<TenantActionEvent> {
    const value = note.trim();
    if (!value || value.length > 2000) actionError('VALIDATION_FAILED', 'Note must be between 1 and 2000 characters');
    return this.dataSource.transaction(async (manager) => {
      const item = await this.lockItem(manager, id);
      this.assertCanMutateCategory(actor, item.category, 'note');
      const event = await this.appendEvent(manager, item, TenantActionEventType.NOTE_ADDED, TenantActionActorType.PLATFORM_USER, actor.id, {}, value);
      await this.writeAudit(manager, actor.id, 'tenant_action.note', item, null, null, value);
      return event;
    });
  }

  async resolveRecovered(deduplicationKey: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const item = await manager.getRepository(TenantActionItem).createQueryBuilder('action')
        .setLock('pessimistic_write')
        .where('action.deduplicationKey = :key', { key: deduplicationKey })
        .andWhere('action.status NOT IN (:...closed)', { closed: CLOSED })
        .getOne();
      if (!item || item.sourceType === TenantActionSourceType.MANUAL) return false;
      const previous = item.status;
      this.validateTransition(previous, TenantActionStatus.RESOLVED);
      item.status = TenantActionStatus.RESOLVED;
      item.resolvedAt = new Date();
      item.resolutionCode = TenantActionResolutionCode.SYSTEM_RECOVERED;
      item.resolutionNote = 'Authoritative tenant source recovered';
      const saved = await manager.getRepository(TenantActionItem).save(item);
      await this.appendEvent(manager, saved, TenantActionEventType.RESOLVED, TenantActionActorType.SYSTEM, null, {
        resolutionCode: TenantActionResolutionCode.SYSTEM_RECOVERED,
      }, item.resolutionNote, previous, saved.status);
      return true;
    });
  }

  async getSummary(filters: PlatformActionFilterInput | undefined, actor: PlatformUser) {
    const effective = this.applyReadScope(filters, actor);
    const base = this.repository.buildFilterQuery(effective, actor.id);
    const count = async (where: string, parameters: Record<string, unknown> = {}) => base.clone().andWhere(where, parameters).getCount();
    const [openTotal, criticalOpen, highOpen, unassigned, overdue, dueToday, acknowledged, inProgress, snoozed, resolvedToday] = await Promise.all([
      count('action.status NOT IN (:...closed)', { closed: CLOSED }),
      count('action.severity = :critical AND action.status NOT IN (:...closed)', { critical: TenantActionSeverity.CRITICAL, closed: CLOSED }),
      count('action.severity = :high AND action.status NOT IN (:...closed)', { high: TenantActionSeverity.HIGH, closed: CLOSED }),
      count('action.assignedPlatformUserId IS NULL AND action.status NOT IN (:...closed)', { closed: CLOSED }),
      count('action.dueAt IS NOT NULL AND action.dueAt < NOW() AND action.status NOT IN (:...closed)', { closed: CLOSED }),
      count(`action.dueAt >= CURRENT_DATE AND action.dueAt < CURRENT_DATE + INTERVAL '1 day' AND action.status NOT IN (:...closed)`, { closed: CLOSED }),
      count('action.status = :ack', { ack: TenantActionStatus.ACKNOWLEDGED }),
      count('action.status = :progress', { progress: TenantActionStatus.IN_PROGRESS }),
      count('action.status = :snoozed', { snoozed: TenantActionStatus.SNOOZED }),
      count(`action.resolvedAt >= CURRENT_DATE AND action.resolvedAt < CURRENT_DATE + INTERVAL '1 day' AND action.status = :resolved`, { resolved: TenantActionStatus.RESOLVED }),
    ]);
    return { openTotal, criticalOpen, highOpen, unassigned, overdue, dueToday, acknowledged, inProgress, snoozed, resolvedToday, generatedAt: new Date() };
  }

  async getEvents(actionItemId: string, page = 1, pageSize = 25, actor?: PlatformUser) {
    if (actor) await this.findById(actionItemId, actor);
    page = Math.max(1, page);
    pageSize = Math.min(100, Math.max(1, pageSize));
    const [items, total] = await this.dataSource.getRepository(TenantActionEvent).findAndCount({
      where: { actionItemId }, order: { createdAt: 'DESC' }, skip: (page - 1) * pageSize, take: pageSize,
    });
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  private transition(
    id: string,
    actor: PlatformUser,
    version: number,
    target: TenantActionStatus,
    eventType: TenantActionEventType,
    mutate: (item: TenantActionItem) => void,
    note?: string,
    metadata: Record<string, unknown> = {},
  ) {
    return this.command(id, actor, version, target, async (manager, item) => {
      const previous = item.status;
      this.validateTransition(previous, target);
      item.status = target;
      mutate(item);
      const saved = await manager.getRepository(TenantActionItem).save(item);
      await this.appendEvent(manager, saved, eventType, TenantActionActorType.PLATFORM_USER, actor.id, metadata, note, previous, target);
      await this.writeAudit(manager, actor.id, `tenant_action.${eventType}`, saved, { status: previous }, { status: target }, note);
      return saved;
    });
  }

  private async command(
    id: string,
    actor: PlatformUser,
    expectedVersion: number,
    operation: string,
    execute: (manager: EntityManager, item: TenantActionItem) => Promise<TenantActionItem>,
  ): Promise<TenantActionItem> {
    return this.dataSource.transaction(async (manager) => {
      const item = await this.lockItem(manager, id);
      if (item.version !== expectedVersion) {
        actionError('ACTION_VERSION_CONFLICT', 'Another operator changed this action', {
          expected_version: expectedVersion,
          current_version: item.version,
        });
      }
      this.assertCanMutateCategory(actor, item.category, operation);
      return execute(manager, item);
    });
  }

  private async lockItem(manager: EntityManager, id: string) {
    const item = await manager.getRepository(TenantActionItem).createQueryBuilder('action')
      .setLock('pessimistic_write')
      .where('action.id = :id', { id })
      .getOne();
    if (!item) actionError('ACTION_NOT_FOUND', `Action item ${id} was not found`);
    return item;
  }

  private validateTransition(from: TenantActionStatus, to: TenantActionStatus) {
    try {
      validateTransition(from, to);
    } catch (error) {
      if (error instanceof ActionTransitionError) {
        actionError('ACTION_TRANSITION_INVALID', error.message, { current_status: from, target_status: to });
      }
      throw error;
    }
  }

  private async appendEvent(
    manager: EntityManager,
    item: TenantActionItem,
    eventType: TenantActionEventType,
    actorType: TenantActionActorType,
    actorId: string | null,
    metadata: Record<string, unknown> = {},
    note?: string,
    fromStatus?: TenantActionStatus,
    toStatus?: TenantActionStatus,
  ) {
    return manager.getRepository(TenantActionEvent).save(manager.getRepository(TenantActionEvent).create({
      actionItemId: item.id,
      organizationId: item.organizationId,
      actorType,
      actorId,
      eventType,
      fromStatus: fromStatus ?? null,
      toStatus: toStatus ?? null,
      note: note ?? null,
      metadata,
    }));
  }

  private async writeAudit(
    manager: EntityManager,
    actorId: string,
    action: string,
    item: TenantActionItem,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
    reason?: string,
  ) {
    await manager.getRepository(PlatformAuditLog).save(manager.getRepository(PlatformAuditLog).create({
      actorPlatformUserId: actorId,
      action,
      targetType: 'tenant_action_item',
      targetId: item.id,
      organizationId: item.organizationId,
      reason: reason ?? null,
      before,
      after,
    }));
  }

  private applyReadScope(filters: PlatformActionFilterInput | undefined, actor: PlatformUser): PlatformActionFilterInput {
    const effective = { ...(filters ?? {}) };
    if (actor.role === PlatformRole.PLATFORM_BILLING) effective.categories = BILLING_CATEGORIES;
    if (actor.role === PlatformRole.PLATFORM_READONLY && effective.categories?.includes(TenantActionCategory.SECURITY)) {
      actionError('ACTION_PERMISSION_DENIED', 'Read-only operators cannot inspect security actions');
    }
    return effective;
  }

  private assertCanRead(actor: PlatformUser, item: TenantActionItem) {
    if (actor.role === PlatformRole.PLATFORM_BILLING && !BILLING_CATEGORIES.includes(item.category)) {
      actionError('ACTION_PERMISSION_DENIED', 'Billing operators can only inspect billing actions');
    }
    if (actor.role === PlatformRole.PLATFORM_READONLY && item.category === TenantActionCategory.SECURITY) {
      actionError('ACTION_PERMISSION_DENIED', 'Read-only operators cannot inspect security actions');
    }
  }

  private assertCanMutateCategory(actor: PlatformUser, category: TenantActionCategory, operation: string) {
    if (actor.role === PlatformRole.PLATFORM_READONLY) actionError('ACTION_PERMISSION_DENIED', 'Read-only operators cannot change actions');
    if (operation === 'cancel' && ![PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN].includes(actor.role)) {
      actionError('ACTION_PERMISSION_DENIED', 'Only platform owner/admin can cancel actions');
    }
    if (actor.role === PlatformRole.PLATFORM_BILLING && !BILLING_CATEGORIES.includes(category)) {
      actionError('ACTION_PERMISSION_DENIED', 'Billing operators can only change billing actions');
    }
    if (actor.role === PlatformRole.PLATFORM_SUPPORT && BILLING_CATEGORIES.includes(category)) {
      actionError('ACTION_PERMISSION_DENIED', 'Support operators cannot change billing actions');
    }
  }

  private buildDeduplicationKey(params: CreateActionParams) {
    return params.sourceKey
      ? `${params.sourceType}::${params.sourceKey}`
      : `${params.sourceType}::${params.category}::${params.organizationId}`;
  }

  private escalateSeverity(current: TenantActionSeverity, detected: TenantActionSeverity) {
    const rank = { low: 1, medium: 2, high: 3, critical: 4 } as Record<TenantActionSeverity, number>;
    return rank[detected] > rank[current] ? detected : current;
  }
}
