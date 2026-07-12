import { Logger, UseGuards } from '@nestjs/common';
import {
  Args,
  Int,
  Mutation,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { PlatformAuthGuard } from '../platform-admin/platform-auth.guard';
import { PlatformRolesGuard } from '../platform-admin/platform-roles.guard';
import { PlatformRoles } from '../platform-admin/platform-roles.decorator';
import { CurrentPlatformUser } from '../platform-admin/platform-current-user.decorator';
import { PlatformUser } from '../database/entities/platform.entities';
import { PlatformRole, TenantActionCategory, TenantActionResolutionCode, TenantActionSeverity, TenantActionSourceType } from '../database/enums';
import { TenantActionService } from './tenant-action.service';
import {
  PlatformActionItemType,
  PlatformActionPageType,
  PlatformActionSummaryType,
  PlatformActionEventType,
  PlatformActionEventPageType,
  PlatformActionReconcileResultType,
  PlatformUserRefType,
} from './tenant-action.types';
import {
  PlatformActionFilterInput,
  PlatformActionSummaryFilterInput,
  CreatePlatformActionInput,
  AssignPlatformActionInput,
  PlatformActionTransitionInput,
  SnoozePlatformActionInput,
  ResolvePlatformActionInput,
  CancelPlatformActionInput,
  AddPlatformActionNoteInput,
} from './tenant-action.inputs';
import { TenantActionRulesService } from './tenant-action-rules.service';

@Resolver()
@UseGuards(PlatformAuthGuard, PlatformRolesGuard)
export class TenantActionsResolver {
  private readonly logger = new Logger(TenantActionsResolver.name);

  constructor(
    private readonly actionService: TenantActionService,
    private readonly rulesService: TenantActionRulesService,
  ) {}

  // ----------------------------------------------------------------
  // Queries
  // ----------------------------------------------------------------

  @Query(() => PlatformActionPageType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_READONLY, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async platformActions(
    @Args('filter', { nullable: true }) filter?: PlatformActionFilterInput,
    @CurrentPlatformUser() user?: PlatformUser,
  ): Promise<PlatformActionPageType> {
    const result = await this.actionService.findMany(filter, user!);
    return {
      items: result.items.map(mapActionItem),
      total: result.total,
      page: result.page,
      page_size: result.pageSize,
      total_pages: result.totalPages,
    };
  }

  @Query(() => PlatformActionPageType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_READONLY, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async platformTenantActions(
    @Args('organization_id') organizationId: string,
    @Args('filter', { type: () => PlatformActionFilterInput, nullable: true }) filter: PlatformActionFilterInput | undefined,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionPageType> {
    const result = await this.actionService.findMany({ ...(filter ?? {}), organization_id: organizationId }, user);
    return { items: result.items.map(mapActionItem), total: result.total, page: result.page, page_size: result.pageSize, total_pages: result.totalPages };
  }

  @Query(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_READONLY, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async platformAction(
    @Args('id') id: string,
    @CurrentPlatformUser() user?: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.findById(id, user);
    return mapActionItem(item);
  }

  @Query(() => PlatformActionSummaryType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_READONLY, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async platformActionSummary(
    @Args('filter', { nullable: true }) filter?: PlatformActionSummaryFilterInput,
    @CurrentPlatformUser() user?: PlatformUser,
  ): Promise<PlatformActionSummaryType> {
    const result = await this.actionService.getSummary(filter as PlatformActionFilterInput, user!);
    return {
      open_total: result.openTotal,
      critical_open: result.criticalOpen,
      high_open: result.highOpen,
      unassigned: result.unassigned,
      overdue: result.overdue,
      due_today: result.dueToday,
      acknowledged: result.acknowledged,
      in_progress: result.inProgress,
      snoozed: result.snoozed,
      resolved_today: result.resolvedToday,
      generated_at: result.generatedAt,
    };
  }

  @Query(() => PlatformActionEventPageType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_READONLY, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async platformActionEvents(
    @Args('action_item_id') actionItemId: string,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 }) page: number,
    @Args('page_size', { type: () => Int, nullable: true, defaultValue: 25 }) pageSize: number,
    @CurrentPlatformUser() user?: PlatformUser,
  ): Promise<PlatformActionEventPageType> {
    const result = await this.actionService.getEvents(actionItemId, page, pageSize, user);
    return {
      items: result.items.map(mapEvent),
      total: result.total,
      page: result.page,
      page_size: result.pageSize,
      total_pages: result.totalPages,
    };
  }

  @Query(() => [PlatformUserRefType])
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async platformActionAssignees(@CurrentPlatformUser() user: PlatformUser): Promise<PlatformUserRefType[]> {
    const users = await this.actionService.listAssignableUsers(user);
    return users.map((candidate) => ({ id: candidate.id, full_name: candidate.fullName, email: candidate.email }));
  }

  // ----------------------------------------------------------------
  // Mutations
  // ----------------------------------------------------------------

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async createPlatformAction(
    @Args('input') input: CreatePlatformActionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.createManualAction({
      organizationId: input.organization_id,
      category: input.category as TenantActionCategory,
      severity: (input.severity as TenantActionSeverity) ?? TenantActionSeverity.MEDIUM,
      sourceType: TenantActionSourceType.MANUAL,
      title: input.title,
      description: input.description,
      affectedCapabilities: input.affected_capabilities ?? [],
      createdByPlatformUserId: user.id,
      assignedPlatformUserId: input.assigned_platform_user_id ?? undefined,
    }, user);
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async acknowledgePlatformAction(
    @Args('input') input: PlatformActionTransitionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.acknowledge(input.action_item_id, user, input.expected_version);
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async startPlatformAction(
    @Args('input') input: PlatformActionTransitionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.start(input.action_item_id, user, input.expected_version);
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async assignPlatformAction(
    @Args('input') input: AssignPlatformActionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.assign(
      input.action_item_id,
      user,
      input.assigned_platform_user_id ?? null,
      input.expected_version,
      input.reason,
    );
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async snoozePlatformAction(
    @Args('input') input: SnoozePlatformActionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.snooze(
      input.action_item_id,
      user,
      new Date(input.snoozed_until),
      input.reason,
      input.expected_version,
    );
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async escalatePlatformAction(
    @Args('input') input: PlatformActionTransitionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.escalate(
      input.action_item_id,
      user,
      input.reason ?? '',
      input.expected_version,
    );
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async resolvePlatformAction(
    @Args('input') input: ResolvePlatformActionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.resolve(
      input.action_item_id,
      user,
      input.resolution_code as TenantActionResolutionCode,
      input.note,
      input.expected_version,
    );
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async reopenPlatformAction(
    @Args('input') input: PlatformActionTransitionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.reopen(
      input.action_item_id,
      user,
      input.reason ?? '',
      input.expected_version,
    );
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionItemType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN)
  async cancelPlatformAction(
    @Args('input') input: CancelPlatformActionInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionItemType> {
    const item = await this.actionService.cancel(
      input.action_item_id,
      user,
      input.reason,
      input.expected_version,
    );
    return mapActionItem(item);
  }

  @Mutation(() => PlatformActionEventType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT, PlatformRole.PLATFORM_BILLING)
  async addPlatformActionNote(
    @Args('input') input: AddPlatformActionNoteInput,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionEventType> {
    const event = await this.actionService.addNote(
      input.action_item_id,
      user,
      input.note,
    );
    return mapEvent(event);
  }

  @Mutation(() => PlatformActionReconcileResultType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT)
  async reconcilePlatformActions(
    @Args('batch_size', { type: () => Int, nullable: true, defaultValue: 100 }) batchSize: number,
    @Args('cursor', { type: () => String, nullable: true }) cursor: string | undefined,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionReconcileResultType> {
    this.logger.log(`Manual reconciliation triggered by user ${user.id}`);
    const result = await this.rulesService.reconcileAll(batchSize, cursor);
    return result;
  }

  @Mutation(() => PlatformActionReconcileResultType)
  @PlatformRoles(PlatformRole.PLATFORM_OWNER, PlatformRole.PLATFORM_ADMIN, PlatformRole.PLATFORM_SUPPORT)
  async reconcilePlatformTenantActions(
    @Args('organization_id') organizationId: string,
    @CurrentPlatformUser() user: PlatformUser,
  ): Promise<PlatformActionReconcileResultType> {
    this.logger.log(`Tenant reconciliation for ${organizationId} triggered by ${user.id}`);
    return this.rulesService.reconcileForOrganization(organizationId);
  }
}

function mapActionItem(item: any): PlatformActionItemType {
  return {
    id: item.id,
    organization_id: item.organizationId,
    category: item.category,
    severity: item.severity,
    status: item.status,
    title: item.title,
    description: item.description,
    source_type: item.sourceType,
    source_key: item.sourceKey,
    source_entity_type: item.sourceEntityType,
    source_entity_id: item.sourceEntityId,
    deduplication_key: item.deduplicationKey,
    affected_capabilities: item.affectedCapabilities,
    remediation_type: item.remediationType,
    remediation_url: item.remediationUrl,
    remediation_instructions: item.remediationInstructions,
    assigned_platform_user_id: item.assignedPlatformUserId,
    assigned_user: item.assignedPlatformUser
      ? { id: item.assignedPlatformUser.id, full_name: item.assignedPlatformUser.fullName ?? `${item.assignedPlatformUser.firstName ?? ''} ${item.assignedPlatformUser.lastName ?? ''}`.trim(), email: item.assignedPlatformUser.email }
      : null,
    created_by_platform_user_id: item.createdByPlatformUserId,
    acknowledged_at: item.acknowledgedAt,
    started_at: item.startedAt,
    due_at: item.dueAt,
    snoozed_until: item.snoozedUntil,
    escalated_at: item.escalatedAt,
    resolved_by_platform_user_id: item.resolvedByPlatformUserId,
    resolved_at: item.resolvedAt,
    resolution_code: item.resolutionCode,
    resolution_note: item.resolutionNote,
    cancelled_by_platform_user_id: item.cancelledByPlatformUserId,
    cancelled_at: item.cancelledAt,
    cancellation_reason: item.cancellationReason,
    last_detected_at: item.lastDetectedAt,
    occurrence_count: item.occurrenceCount,
    version: item.version,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
    organization: item.organization
      ? { id: item.organization.id, name: item.organization.name }
      : null,
  };
}

function mapEvent(event: any): PlatformActionEventType {
  return {
    id: event.id,
    action_item_id: event.actionItemId,
    organization_id: event.organizationId,
    actor_type: event.actorType,
    actor_id: event.actorId,
    event_type: event.eventType,
    from_status: event.fromStatus,
    to_status: event.toStatus,
    note: event.note,
    created_at: event.createdAt,
  };
}
