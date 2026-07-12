import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PlatformRole, PlatformUserStatus } from '../enums';

@Entity('platform_users')
@Index(['email'], { unique: true })
export class PlatformUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('text')
  fullName: string;

  @Column('text')
  email: string;

  @Column('text', { nullable: true })
  phone: string | null;

  @Column('text')
  passwordHash: string;

  @Column('enum', {
    enum: PlatformRole,
    enumName: 'platform_role',
    default: PlatformRole.PLATFORM_READONLY,
  })
  role: PlatformRole;

  @Column('enum', {
    enum: PlatformUserStatus,
    enumName: 'platform_user_status',
    default: PlatformUserStatus.ACTIVE,
  })
  status: PlatformUserStatus;

  @Column('timestamptz', { nullable: true })
  lastLoginAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('platform_password_reset_tokens')
@Index(['tokenHash'], { unique: true })
export class PlatformPasswordResetToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  platformUserId: string;

  @Column('text')
  tokenHash: string;

  @Column('timestamptz')
  expiresAt: Date;

  @Column('timestamptz', { nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('platform_audit_logs')
@Index(['actorPlatformUserId'])
@Index(['organizationId'])
@Index(['createdAt'])
export class PlatformAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  actorPlatformUserId: string;

  @Column('text')
  action: string;

  @Column('text')
  targetType: string;

  @Column('text', { nullable: true })
  targetId: string | null;

  @Column('uuid', { nullable: true })
  organizationId: string | null;

  @Column('text', { nullable: true })
  reason: string | null;

  @Column('jsonb', { nullable: true })
  before: Record<string, unknown> | null;

  @Column('jsonb', { nullable: true })
  after: Record<string, unknown> | null;

  @Column('text', { nullable: true })
  requestIp: string | null;

  @Column('text', { nullable: true })
  userAgent: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('platform_token_revocation')
@Index(['jti'], { unique: true })
export class PlatformTokenRevocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('text')
  jti: string;

  @Column('timestamptz')
  expiresAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('platform_refresh_tokens')
@Index(['tokenHash'], { unique: true })
export class PlatformRefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  platformUserId: string;

  @Column('text')
  tokenHash: string;

  @Column('text')
  familyId: string;

  @Column('text')
  accessJti: string;

  @Column('timestamptz')
  expiresAt: Date;

  @Column('timestamptz', { nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
