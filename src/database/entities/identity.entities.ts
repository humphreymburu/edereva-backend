import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  CustomDomainStatus,
  OrganizationOnboardingStatus,
  OrganizationStatus,
  PortalLoginMode,
  StaffRole,
  StaffStatus,
  SubscriptionStatus,
  SubscriptionTier,
  UsageMetric,
} from '../enums';

// schema.sql §3. citext columns are plain text here; phone/email normalization
// happens in services (see PhoneUtil) so lookups stay case/format-stable.

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  legalName: string | null;

  @Column('text', { nullable: true })
  kraPin: string | null;

  @Column('text', { nullable: true })
  primaryPhone: string | null;

  @Column('text', { nullable: true })
  email: string | null;

  @Column('char', { length: 2, default: 'KE' })
  country: string;

  @Column('text', { default: 'Africa/Nairobi' })
  timezone: string;

  @Column('enum', {
    enum: OrganizationStatus,
    enumName: 'organization_status',
    default: OrganizationStatus.ACTIVE,
  })
  status: OrganizationStatus;

  @Column('enum', {
    enum: OrganizationOnboardingStatus,
    enumName: 'organization_onboarding_status',
    default: OrganizationOnboardingStatus.READY,
  })
  onboardingStatus: OrganizationOnboardingStatus;

  @Column('timestamptz', { nullable: true })
  suspendedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('organization_settings')
export class OrganizationSettings {
  @PrimaryColumn('uuid')
  organizationId: string;

  @OneToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('integer', { default: 60 })
  defaultLessonDurationMinutes: number;

  @Column('integer', { default: 30 })
  bookingWindowDays: number;

  @Column('integer', { default: 24 })
  cancellationCutoffHours: number;

  @Column('numeric', { precision: 5, scale: 2, nullable: true })
  minimumDepositPercent: string | null;

  @Column('boolean', { default: true })
  allowOnlineBooking: boolean;

  @Column('boolean', { default: true })
  applicationRequiresBranch: boolean;

  @Column('uuid', { nullable: true })
  applicationDefaultBranchId: string | null;

  @Column('jsonb', { default: () => "'[]'::jsonb" })
  applicationAllowedProductTypes: string[];

  @Column('boolean', { default: true })
  applicationSourceTrackingEnabled: boolean;

  @Column('boolean', { default: true })
  portalEnabled: boolean;

  @Column('enum', {
    enum: PortalLoginMode,
    enumName: 'portal_login_mode',
    default: PortalLoginMode.STUDENT_NUMBER,
  })
  portalLoginMode: PortalLoginMode;

  @Column('jsonb', { default: () => "'{}'::jsonb" })
  bookingHours: Record<string, unknown>;

  @Column('jsonb', { default: () => "'{}'::jsonb" })
  paymentRules: Record<string, unknown>;

  @Column('jsonb', { default: () => "'{}'::jsonb" })
  instructorAvailabilityRules: Record<string, unknown>;

  @Column('jsonb', { default: () => "'{}'::jsonb" })
  notificationSettings: Record<string, unknown>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('organization_branding')
@Index(['subdomain'], { unique: true, where: '"subdomain" IS NOT NULL' })
@Index(['customDomain'], { unique: true, where: '"customDomain" IS NOT NULL' })
export class OrganizationBranding {
  @PrimaryColumn('uuid')
  organizationId: string;

  @OneToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text', { nullable: true })
  logoUrl: string | null;

  @Column('text', { nullable: true })
  faviconUrl: string | null;

  @Column('text', { nullable: true })
  primaryColor: string | null;

  @Column('text', { nullable: true })
  secondaryColor: string | null;

  @Column('text', { nullable: true })
  accentColor: string | null;

  @Column('text', { nullable: true })
  receiptTemplateUrl: string | null;

  @Column('text', { nullable: true })
  certificateTemplateUrl: string | null;

  @Column('text', { nullable: true })
  invoiceTemplateUrl: string | null;

  @Column('text', { nullable: true })
  subdomain: string | null;

  @Column('text', { nullable: true })
  customDomain: string | null;

  @Column('enum', {
    enum: CustomDomainStatus,
    enumName: 'custom_domain_status',
    default: CustomDomainStatus.NOT_CONFIGURED,
  })
  customDomainStatus: CustomDomainStatus;

  @Column('text', { nullable: true })
  customDomainVerificationToken: string | null;

  @Column('timestamptz', { nullable: true })
  customDomainVerifiedAt: Date | null;

  @Column('boolean', { default: true })
  publicProfileEnabled: boolean;

  @Column('boolean', { default: true })
  publicApplyEnabled: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('branches')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'code'])
@Index(['organizationId', 'createdAt'])
export class Branch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text')
  name: string;

  @Column('text')
  code: string;

  @Column('text', { nullable: true })
  county: string | null;

  @Column('text', { nullable: true })
  town: string | null;

  @Column('text', { nullable: true })
  physicalAddress: string | null;

  @Column('text', { nullable: true })
  phone: string | null;

  @Column('numeric', { precision: 9, scale: 6, nullable: true })
  latitude: string | null;

  @Column('numeric', { precision: 9, scale: 6, nullable: true })
  longitude: string | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('staff_users')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'email'], { unique: true })
@Index(['organizationId', 'phone'], { unique: true })
@Index(['organizationId', 'status'])
export class StaffUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text')
  fullName: string;

  @Column('text')
  email: string;

  @Column('text', { nullable: true })
  phone: string | null;

  @Column('text')
  passwordHash: string;

  @Column('enum', { enum: StaffRole, enumName: 'staff_role', default: StaffRole.STAFF })
  role: StaffRole;

  @Column('enum', { enum: StaffStatus, enumName: 'staff_status', default: StaffStatus.ACTIVE })
  status: StaffStatus;

  @Column('timestamptz', { nullable: true })
  lastLoginAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('staff_password_reset_tokens')
@Index(['tokenHash'], { unique: true })
export class StaffPasswordResetToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  staffUserId: string;

  @ManyToOne(() => StaffUser, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staffUserId' })
  staffUser: StaffUser;

  @Column('text')
  tokenHash: string;

  @Column('timestamptz')
  expiresAt: Date;

  @Column('timestamptz', { nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('staff_token_revocation')
@Index(['jti'], { unique: true })
export class StaffTokenRevocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('text')
  jti: string;

  @Column('timestamptz')
  expiresAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('staff_refresh_tokens')
@Index(['tokenHash'], { unique: true })
export class StaffRefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  staffUserId: string;

  @ManyToOne(() => StaffUser, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staffUserId' })
  staffUser: StaffUser;

  @Column('uuid')
  organizationId: string;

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

@Entity('subscription_plans')
export class SubscriptionPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('enum', { enum: SubscriptionTier, enumName: 'subscription_tier', unique: true })
  code: SubscriptionTier;

  @Column('text')
  name: string;

  @Column('numeric', { precision: 12, scale: 2 })
  priceKesMonthly: string;

  @Column('integer', { default: 0 })
  includedSms: number;

  @Column('integer', { nullable: true })
  maxBranches: number | null;

  @Column('integer', { nullable: true })
  maxInstructors: number | null;

  @Column('integer', { nullable: true })
  maxStudents: number | null;

  @Column('integer', { nullable: true })
  maxVehicles: number | null;

  @Column('integer', { nullable: true })
  maxUsers: number | null;

  @Column('integer', { nullable: true })
  maxStorageMb: number | null;

  @Column('jsonb', { default: () => "'{}'::jsonb" })
  features: Record<string, unknown>;

  @Column('boolean', { default: true })
  isActive: boolean;
}

@Entity('subscriptions')
@Index(['organizationId'])
@Index(['organizationId', 'id'])
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid')
  planId: string;

  @ManyToOne(() => SubscriptionPlan)
  @JoinColumn({ name: 'planId' })
  plan: SubscriptionPlan;

  @Column('enum', {
    enum: SubscriptionStatus,
    enumName: 'subscription_status',
    default: SubscriptionStatus.TRIALING,
  })
  status: SubscriptionStatus;

  @Column('timestamptz', { nullable: true })
  trialEndsAt: Date | null;

  @Column('date', { nullable: true })
  currentPeriodStart: string | null;

  @Column('date', { nullable: true })
  currentPeriodEnd: string | null;

  @Column('boolean', { default: false })
  accessRestricted: boolean;

  @Column('timestamptz', { nullable: true })
  restrictedAt: Date | null;

  @Column('text', { nullable: true })
  restrictionReason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('saas_usage_records')
@Index(['organizationId', 'metric', 'occurredAt'])
export class SaasUsageRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('enum', { enum: UsageMetric, enumName: 'usage_metric' })
  metric: UsageMetric;

  @Column('integer', { default: 1 })
  quantity: number;

  @Column('numeric', { precision: 10, scale: 4, default: 0 })
  unitCostKes: string;

  @Column('uuid', { nullable: true })
  referenceId: string | null;

  @Column('boolean', { default: false })
  billed: boolean;

  @Column('timestamptz', { default: () => 'now()' })
  occurredAt: Date;
}
