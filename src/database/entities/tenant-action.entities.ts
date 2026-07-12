import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { Organization } from './identity.entities';
import { PlatformUser } from './platform.entities';
import {
  TenantActionStatus,
  TenantActionSeverity,
  TenantActionCategory,
  TenantActionSourceType,
  TenantActionEventType,
  TenantActionResolutionCode,
  TenantActionActorType,
} from '../enums';

@Entity('tenant_action_items')
@Index(['status', 'severity', 'dueAt'])
@Index(['organizationId', 'status', 'updatedAt'])
@Index(['assignedPlatformUserId', 'status', 'dueAt'])
@Index(['category', 'status', 'createdAt'])
@Index(['sourceType', 'sourceKey'])
@Index(['deduplicationKey'], {
  unique: true,
  where: '"deduplicationKey" IS NOT NULL AND status NOT IN (\'resolved\', \'cancelled\')',
})
export class TenantActionItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('enum', { enum: TenantActionCategory, enumName: 'tenant_action_category' })
  category: TenantActionCategory;

  @Column('enum', { enum: TenantActionSeverity, enumName: 'tenant_action_severity', default: TenantActionSeverity.MEDIUM })
  severity: TenantActionSeverity;

  @Column('enum', { enum: TenantActionStatus, enumName: 'tenant_action_status', default: TenantActionStatus.OPEN })
  status: TenantActionStatus;

  @Column('text')
  title: string;

  @Column('text')
  description: string;

  @Column('enum', { enum: TenantActionSourceType, enumName: 'tenant_action_source_type' })
  sourceType: TenantActionSourceType;

  @Column('text', { nullable: true })
  sourceKey: string | null;

  @Column('text', { nullable: true })
  sourceEntityType: string | null;

  @Column('text', { nullable: true })
  sourceEntityId: string | null;

  @Column('text', { nullable: true })
  deduplicationKey: string | null;

  @Column('jsonb', { default: [] })
  affectedCapabilities: string[];

  @Column('text', { nullable: true })
  remediationType: string | null;

  @Column('text', { nullable: true })
  remediationUrl: string | null;

  @Column('text', { nullable: true })
  remediationInstructions: string | null;

  @Column('uuid', { nullable: true })
  assignedPlatformUserId: string | null;

  @ManyToOne(() => PlatformUser, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignedPlatformUserId' })
  assignedPlatformUser: PlatformUser | null;

  @Column('uuid', { nullable: true })
  createdByPlatformUserId: string | null;

  @ManyToOne(() => PlatformUser, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdByPlatformUserId' })
  createdByPlatformUser: PlatformUser | null;

  @Column('uuid', { nullable: true })
  acknowledgedByPlatformUserId: string | null;

  @Column('timestamptz', { nullable: true })
  acknowledgedAt: Date | null;

  @Column('timestamptz', { nullable: true })
  startedAt: Date | null;

  @Column('timestamptz', { nullable: true })
  dueAt: Date | null;

  @Column('timestamptz', { nullable: true })
  restrictionAt: Date | null;

  @Column('timestamptz', { nullable: true })
  snoozedUntil: Date | null;

  @Column('timestamptz', { nullable: true })
  escalatedAt: Date | null;

  @Column('uuid', { nullable: true })
  resolvedByPlatformUserId: string | null;

  @ManyToOne(() => PlatformUser, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolvedByPlatformUserId' })
  resolvedByPlatformUser: PlatformUser | null;

  @Column('timestamptz', { nullable: true })
  resolvedAt: Date | null;

  @Column('enum', { enum: TenantActionResolutionCode, enumName: 'tenant_action_resolution_code', nullable: true })
  resolutionCode: TenantActionResolutionCode | null;

  @Column('text', { nullable: true })
  resolutionNote: string | null;

  @Column('uuid', { nullable: true })
  cancelledByPlatformUserId: string | null;

  @Column('timestamptz', { nullable: true })
  cancelledAt: Date | null;

  @Column('text', { nullable: true })
  cancellationReason: string | null;

  @Column('timestamptz', { nullable: true })
  lastDetectedAt: Date | null;

  @Column('integer', { default: 1 })
  occurrenceCount: number;

  @Column('jsonb', { default: {} })
  metadata: Record<string, unknown>;

  @VersionColumn({ default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  snoozedById: string | null;

  @Column('uuid', { nullable: true })
  acknowledgedById: string | null;

  @Column('uuid', { nullable: true })
  startedById: string | null;

  @OneToMany(() => TenantActionEvent, (event) => event.actionItem)
  events: TenantActionEvent[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('tenant_action_events')
@Index(['actionItemId', 'createdAt'])
@Index(['organizationId'])
export class TenantActionEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  actionItemId: string;

  @ManyToOne(() => TenantActionItem, (item) => item.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'actionItemId' })
  actionItem: TenantActionItem;

  @Column('uuid')
  organizationId: string;

  @Column('enum', { enum: TenantActionActorType, enumName: 'tenant_action_actor_type' })
  actorType: TenantActionActorType;

  @Column('uuid', { nullable: true })
  actorId: string | null;

  @Column('enum', { enum: TenantActionEventType, enumName: 'tenant_action_event_type' })
  eventType: TenantActionEventType;

  @Column('text', { nullable: true })
  fromStatus: string | null;

  @Column('text', { nullable: true })
  toStatus: string | null;

  @Column('text', { nullable: true })
  note: string | null;

  @Column('jsonb', { default: {} })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
