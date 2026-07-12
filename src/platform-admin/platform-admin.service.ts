import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Organization,
  OrganizationBranding,
  Subscription,
  SubscriptionPlan,
  SaasUsageRecord,
  StaffUser,
} from '../database/entities/identity.entities';
import {
  PlatformUser,
  PlatformAuditLog,
  PlatformTokenRevocation,
  PlatformRefreshToken,
} from '../database/entities/platform.entities';
import { PlatformRole, PlatformUserStatus, OrganizationStatus, OrganizationOnboardingStatus, StaffRole, StaffStatus, SubscriptionTier } from '../database/enums';
import { hashPassword, verifyPassword } from '../portal/password.util';
import { generateRefreshToken, issuePlatformToken, verifyPlatformToken } from './platform-token.util';
import { createHash, randomUUID } from 'crypto';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 8;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function assertRateLimit(key: string): void {
  const now = Date.now();
  for (const [storedKey, bucket] of rateLimitBuckets) {
    if (bucket.resetAt <= now) rateLimitBuckets.delete(storedKey);
  }
  const bucket = rateLimitBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return;
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    throw new UnauthorizedException('Too many attempts. Try again later.');
  }
  bucket.count += 1;
}

@Injectable()
export class PlatformAdminService {
  constructor(
    @InjectRepository(PlatformUser) private readonly platformUserRepo: Repository<PlatformUser>,
    @InjectRepository(PlatformAuditLog) private readonly auditLogRepo: Repository<PlatformAuditLog>,
    @InjectRepository(PlatformTokenRevocation) private readonly revocationRepo: Repository<PlatformTokenRevocation>,
    @InjectRepository(PlatformRefreshToken) private readonly refreshRepo: Repository<PlatformRefreshToken>,
    @InjectRepository(Organization) private readonly orgRepo: Repository<Organization>,
    @InjectRepository(OrganizationBranding) private readonly brandingRepo: Repository<OrganizationBranding>,
    @InjectRepository(Subscription) private readonly subRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionPlan) private readonly planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(SaasUsageRecord) private readonly usageRepo: Repository<SaasUsageRecord>,
    @InjectRepository(StaffUser) private readonly staffUserRepo: Repository<StaffUser>,
    private readonly config: ConfigService,
  ) {}

  private platformSecret(): string {
    return this.config.get<string>('PLATFORM_JWT_SECRET', 'dev-platform-secret');
  }

  private ttlSeconds(): number {
    const raw = this.config.get<string>('PLATFORM_JWT_EXPIRES_IN', '1h');
    if (/^\d+$/.test(raw)) return Number(raw);
    const match = raw.match(/^(\d+)([hm])$/);
    if (!match) return 60 * 60;
    const value = Number(match[1]);
    return match[2] === 'h' ? value * 60 * 60 : value * 60;
  }

  // --- Platform auth ---

  async findByToken(token: string): Promise<PlatformUser | null> {
    const payload = verifyPlatformToken(token, this.platformSecret());
    if (!payload) return null;
    if (payload.jti && (await this.revocationRepo.exists({ where: { jti: payload.jti } }))) {
      return null;
    }
    const user = await this.platformUserRepo.findOne({ where: { id: payload.sub } });
    if (!user || user.status !== PlatformUserStatus.ACTIVE) return null;
    return user;
  }

  async revokeTokenFromHeader(token: string | undefined): Promise<void> {
    if (!token) return;
    const payload = verifyPlatformToken(token, this.platformSecret());
    if (!payload?.jti) return;
    await this.revocationRepo.save(
      this.revocationRepo.create({
        jti: payload.jti,
        expiresAt: new Date(payload.exp * 1000),
      }),
    );
  }

  async login(email: string, password: string) {
    const login = email.trim();
    assertRateLimit(`platform:login:${login.toLowerCase()}`);
    const user = await this.platformUserRepo.findOne({ where: { email: normalizeEmail(login) } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.status !== PlatformUserStatus.ACTIVE) {
      throw new UnauthorizedException('Platform account is not active');
    }
    user.lastLoginAt = new Date();
    await this.platformUserRepo.save(user);
    const { token, expiresIn, jti } = issuePlatformToken(
      { sub: user.id, email: user.email, role: user.role },
      this.platformSecret(),
      this.ttlSeconds(),
    );
    const refresh = await this.issueRefreshToken(user, jti);
    return { access_token: token, token_type: 'Bearer', expires_in: expiresIn, refresh_token: refresh, user };
  }

  private async issueRefreshToken(user: PlatformUser, accessJti: string): Promise<string> {
    const raw = generateRefreshToken();
    const familyId = randomUUID();
    await this.refreshRepo.save(
      this.refreshRepo.create({
        platformUserId: user.id,
        tokenHash: tokenHash(raw),
        familyId,
        accessJti,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        revokedAt: null,
      }),
    );
    return raw;
  }

  async refresh(refreshToken: string): Promise<{
    access_token: string;
    token_type: string;
    expires_in: number;
    refresh_token: string;
    user: PlatformUser;
  }> {
    const row = await this.refreshRepo.findOne({ where: { tokenHash: tokenHash(refreshToken) } });
    if (!row || row.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }
    if (row.revokedAt) {
      await this.refreshRepo.update({ familyId: row.familyId }, { revokedAt: new Date() });
      throw new UnauthorizedException('Refresh token was already used');
    }
    const user = await this.platformUserRepo.findOne({ where: { id: row.platformUserId } });
    if (!user || user.status !== PlatformUserStatus.ACTIVE) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }
    row.revokedAt = new Date();
    await this.refreshRepo.save(row);
    const { token, expiresIn, jti } = issuePlatformToken(
      { sub: user.id, email: user.email, role: user.role },
      this.platformSecret(),
      this.ttlSeconds(),
    );
    const newRefresh = await this.issueRefreshToken(user, jti);
    return {
      access_token: token,
      token_type: 'Bearer',
      expires_in: expiresIn,
      refresh_token: newRefresh,
      user,
    };
  }

  async revokeRefreshToken(refreshToken: string): Promise<void> {
    if (!refreshToken) return;
    const row = await this.refreshRepo.findOne({ where: { tokenHash: tokenHash(refreshToken) } });
    if (!row) return;
    await this.refreshRepo.update({ familyId: row.familyId }, { revokedAt: new Date() });
  }

  // --- Audit logging ---

  async writeAudit(params: {
    actorPlatformUserId: string;
    action: string;
    targetType: string;
    targetId?: string;
    organizationId?: string;
    reason?: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    requestIp?: string;
    userAgent?: string;
  }) {
    await this.auditLogRepo.save(this.auditLogRepo.create(params));
  }

  requireReason(context: string, reason?: string): string {
    if (!reason || !reason.trim()) {
      throw new ConflictException(`Reason note is required for: ${context}`);
    }
    return reason.trim();
  }

  // --- Tenant directory ---

  async listTenants(filters: {
    status?: string;
    onboardingStatus?: string;
    subscriptionStatus?: string;
    accessRestricted?: boolean;
    search?: string;
    plan?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
    const skip = (page - 1) * pageSize;

    const qb = this.orgRepo.createQueryBuilder('org')
      .leftJoinAndMapOne('org.branding', OrganizationBranding, 'branding', 'branding.organizationId = org.id')
      .leftJoinAndMapOne(
        'org.subscription',
        Subscription,
        'sub',
        'sub.organizationId = org.id AND sub.createdAt = (SELECT MAX(latest."createdAt") FROM subscriptions latest WHERE latest."organizationId" = org.id)',
      )
      .leftJoinAndMapOne('org.subscriptionPlan', SubscriptionPlan, 'plan', 'plan.id = sub.planId')
      .leftJoinAndMapOne('org.owner', StaffUser, 'owner', 'owner.organizationId = org.id AND owner.role = \'owner\'')
      .select([
        'org.id', 'org.name', 'org.legalName', 'org.kraPin', 'org.primaryPhone', 'org.email',
        'org.country', 'org.status', 'org.onboardingStatus', 'org.suspendedAt', 'org.createdAt',
        'branding.subdomain', 'branding.customDomain', 'branding.publicProfileEnabled', 'branding.publicApplyEnabled',
        'sub.id', 'sub.status', 'sub.trialEndsAt', 'sub.accessRestricted',
        'plan.code', 'plan.name', 'plan.priceKesMonthly',
        'owner.id', 'owner.fullName', 'owner.email', 'owner.phone',
      ]);

    if (filters.status) {
      qb.andWhere('org.status = :status', { status: filters.status });
    }
    if (filters.onboardingStatus) {
      qb.andWhere('org.onboardingStatus = :onboardingStatus', { onboardingStatus: filters.onboardingStatus });
    }
    if (filters.subscriptionStatus) {
      qb.andWhere('sub.status = :subStatus', { subStatus: filters.subscriptionStatus });
    }
    if (filters.accessRestricted !== undefined) {
      qb.andWhere('sub.accessRestricted = :accessRestricted', { accessRestricted: filters.accessRestricted });
    }
    if (filters.search) {
      const s = `%${filters.search}%`;
      qb.andWhere(
        '(org.name ILIKE :s OR org.legalName ILIKE :s OR branding.subdomain ILIKE :s OR org.email ILIKE :s OR org.primaryPhone ILIKE :s OR org.kraPin ILIKE :s)',
        { s },
      );
    }
    if (filters.plan) {
      qb.andWhere('plan.code = :planCode', { planCode: filters.plan });
    }

    qb.orderBy('org.createdAt', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((row: any) => ({
        id: row.id,
        name: row.name,
        legal_name: row.legalName,
        kra_pin: row.kraPin,
        primary_phone: row.primaryPhone,
        email: row.email,
        country: row.country,
        status: row.status,
        onboarding_status: row.onboardingStatus,
        suspended_at: row.suspendedAt,
        subdomain: row.branding?.subdomain ?? null,
        custom_domain: row.branding?.customDomain ?? null,
        public_profile_enabled: row.branding?.publicProfileEnabled ?? false,
        public_apply_enabled: row.branding?.publicApplyEnabled ?? false,
        subscription: row.subscription ? {
          id: row.subscription.id,
          status: row.subscription.status,
          trial_ends_at: row.subscription.trialEndsAt,
          access_restricted: row.subscription.accessRestricted,
          plan_code: row.subscriptionPlan?.code ?? null,
          plan_name: row.subscriptionPlan?.name ?? null,
        } : null,
        owner: row.owner ? {
          id: row.owner.id,
          full_name: row.owner.fullName,
          email: row.owner.email,
          phone: row.owner.phone,
        } : null,
        created_at: row.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  // --- Tenant detail ---

  async getTenant(organizationId: string) {
    const org = await this.orgRepo.findOne({
      where: { id: organizationId },
    });
    if (!org) throw new NotFoundException('Tenant not found');
    const [branding, sub, owner] = await Promise.all([
      this.brandingRepo.findOne({ where: { organizationId } }),
      this.subRepo.findOne({ where: { organizationId }, relations: ['plan'], order: { createdAt: 'DESC' } }),
      this.staffUserRepo.findOne({ where: { organizationId, role: 'owner' as any } }),
    ]);
    return { org: Object.assign(org, { branding }), sub, owner };
  }

  async getTenantHealth(organizationId: string) {
    const { org, sub, owner } = await this.getTenant(organizationId);
    const branding = await this.brandingRepo.findOne({ where: { organizationId } });

    const checks: { key: string; label: string; ok: boolean; reason?: string }[] = [
      {
        key: 'profile_complete',
        label: 'Tenant profile complete',
        ok: Boolean(org.name && org.primaryPhone),
        reason: !org.name ? 'School name is missing' : !org.primaryPhone ? 'Primary phone is missing' : undefined,
      },
      {
        key: 'owner_active',
        label: 'Active owner exists',
        ok: Boolean(owner),
        reason: !owner ? 'No owner staff account found' : undefined,
      },
      {
        key: 'public_profile_enabled',
        label: 'Public profile enabled',
        ok: Boolean(branding?.publicProfileEnabled),
      },
      {
        key: 'public_apply_enabled',
        label: 'Public apply enabled',
        ok: Boolean(branding?.publicApplyEnabled),
      },
      {
        key: 'subdomain_present',
        label: 'Subdomain present',
        ok: Boolean(branding?.subdomain),
        reason: !branding?.subdomain ? 'No subdomain configured' : undefined,
      },
    ];

    return checks;
  }

  // --- Tenant lifecycle mutations ---

  async suspendTenant(organizationId: string, reason: string, actor: PlatformUser, ip?: string, ua?: string) {
    const org = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Tenant not found');
    if (org.status === OrganizationStatus.SUSPENDED) {
      throw new ConflictException('Tenant is already suspended');
    }
    const before: any = { status: org.status, suspendedAt: org.suspendedAt };
    org.status = OrganizationStatus.SUSPENDED;
    org.suspendedAt = new Date();
    await this.orgRepo.save(org);
    await this.writeAudit({
      actorPlatformUserId: actor.id,
      action: 'suspend_tenant',
      targetType: 'organization',
      targetId: organizationId,
      organizationId,
      reason,
      before,
      after: { status: org.status, suspendedAt: org.suspendedAt },
      requestIp: ip,
      userAgent: ua,
    });
    return org;
  }

  async unsuspendTenant(organizationId: string, reason: string, actor: PlatformUser, ip?: string, ua?: string) {
    const org = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Tenant not found');
    if (org.status !== OrganizationStatus.SUSPENDED) {
      throw new ConflictException('Tenant is not currently suspended');
    }
    const before: any = { status: org.status, suspendedAt: org.suspendedAt };
    org.status = OrganizationStatus.ACTIVE;
    org.suspendedAt = null;
    await this.orgRepo.save(org);
    await this.writeAudit({
      actorPlatformUserId: actor.id,
      action: 'unsuspend_tenant',
      targetType: 'organization',
      targetId: organizationId,
      organizationId,
      reason,
      before,
      after: { status: org.status, suspendedAt: org.suspendedAt },
      requestIp: ip,
      userAgent: ua,
    });
    return org;
  }

  async restrictTenantAccess(organizationId: string, reason: string, actor: PlatformUser, ip?: string, ua?: string) {
    const sub = await this.subRepo.findOne({ where: { organizationId }, order: { createdAt: 'DESC' } });
    if (!sub) throw new NotFoundException('No subscription found for tenant');
    if (sub.accessRestricted) throw new ConflictException('Tenant access is already restricted');
    const before: any = { accessRestricted: sub.accessRestricted, restrictionReason: sub.restrictionReason };
    sub.accessRestricted = true;
    sub.restrictedAt = new Date();
    sub.restrictionReason = reason;
    await this.subRepo.save(sub);
    await this.writeAudit({
      actorPlatformUserId: actor.id,
      action: 'restrict_tenant_access',
      targetType: 'subscription',
      targetId: sub.id,
      organizationId,
      reason,
      before,
      after: { accessRestricted: sub.accessRestricted, restrictionReason: sub.restrictionReason },
      requestIp: ip,
      userAgent: ua,
    });
    return sub;
  }

  async unrestrictTenantAccess(organizationId: string, reason: string, actor: PlatformUser, ip?: string, ua?: string) {
    const sub = await this.subRepo.findOne({ where: { organizationId }, order: { createdAt: 'DESC' } });
    if (!sub) throw new NotFoundException('No subscription found for tenant');
    if (!sub.accessRestricted) throw new ConflictException('Tenant access is not currently restricted');
    const before: any = { accessRestricted: sub.accessRestricted, restrictionReason: sub.restrictionReason };
    sub.accessRestricted = false;
    sub.restrictedAt = null;
    sub.restrictionReason = null;
    await this.subRepo.save(sub);
    await this.writeAudit({
      actorPlatformUserId: actor.id,
      action: 'unrestrict_tenant_access',
      targetType: 'subscription',
      targetId: sub.id,
      organizationId,
      reason,
      before,
      after: { accessRestricted: sub.accessRestricted, restrictionReason: sub.restrictionReason },
      requestIp: ip,
      userAgent: ua,
    });
    return sub;
  }

  // --- Subscription / Plan ---

  async listPlans() {
    return this.planRepo.find({ where: { isActive: true }, order: { priceKesMonthly: 'ASC' } });
  }

  async changeTenantPlan(organizationId: string, planId: string, reason: string, actor: PlatformUser, ip?: string, ua?: string) {
    const org = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Tenant not found');
    const plan = await this.planRepo.findOne({ where: { id: planId, isActive: true } });
    if (!plan) throw new NotFoundException('Plan not found or not active');
    const sub = await this.subRepo.findOne({ where: { organizationId }, relations: ['plan'], order: { createdAt: 'DESC' } });
    if (!sub) throw new NotFoundException('No subscription found for tenant');

    const before: any = { planId: sub.planId, planCode: sub.plan?.code };
    sub.planId = planId;
    await this.subRepo.save(sub);
    const after: any = { planId: sub.planId, planCode: plan.code };
    await this.writeAudit({
      actorPlatformUserId: actor.id,
      action: 'change_tenant_plan',
      targetType: 'subscription',
      targetId: sub.id,
      organizationId,
      reason,
      before,
      after,
      requestIp: ip,
      userAgent: ua,
    });
    return this.subRepo.findOne({ where: { id: sub.id }, relations: ['plan'] });
  }

  async setSubscriptionStatus(organizationId: string, status: string, reason: string, actor: PlatformUser, ip?: string, ua?: string) {
    const org = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Tenant not found');
    const sub = await this.subRepo.findOne({ where: { organizationId }, relations: ['plan'], order: { createdAt: 'DESC' } });
    if (!sub) throw new NotFoundException('No subscription found for tenant');
    const validStatuses = ['trialing', 'active', 'past_due', 'cancelled'];
    if (!validStatuses.includes(status)) {
      throw new ConflictException(`Invalid subscription status: ${status}. Must be one of: ${validStatuses.join(', ')}`);
    }
    const before: any = { status: sub.status };
    sub.status = status as any;
    await this.subRepo.save(sub);
    const after: any = { status: sub.status };
    await this.writeAudit({
      actorPlatformUserId: actor.id,
      action: 'set_subscription_status',
      targetType: 'subscription',
      targetId: sub.id,
      organizationId,
      reason,
      before,
      after,
      requestIp: ip,
      userAgent: ua,
    });
    return this.subRepo.findOne({ where: { id: sub.id }, relations: ['plan'] });
  }

  async getTenantUsage(organizationId: string, metric?: string) {
    const where: any = { organizationId };
    if (metric) where.metric = metric;
    return this.usageRepo.find({ where, order: { occurredAt: 'DESC' }, take: 100 });
  }

  // --- Audit logs ---

  async listAuditLogs(filters: {
    actorId?: string;
    organizationId?: string;
    action?: string;
    targetType?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
    const skip = (page - 1) * pageSize;

    const qb = this.auditLogRepo.createQueryBuilder('log')
      .leftJoinAndMapOne('log.actor', PlatformUser, 'actor', 'actor.id = log.actorPlatformUserId')
      .select([
        'log.id', 'log.action', 'log.targetType', 'log.targetId', 'log.organizationId',
        'log.reason', 'log.before', 'log.after', 'log.requestIp', 'log.userAgent', 'log.createdAt',
        'actor.id', 'actor.fullName', 'actor.email',
      ]);

    if (filters.actorId) qb.andWhere('log.actorPlatformUserId = :actorId', { actorId: filters.actorId });
    if (filters.organizationId) qb.andWhere('log.organizationId = :organizationId', { organizationId: filters.organizationId });
    if (filters.action) qb.andWhere('log.action = :action', { action: filters.action });
    if (filters.targetType) qb.andWhere('log.targetType = :targetType', { targetType: filters.targetType });

    qb.orderBy('log.createdAt', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((log: any) => ({
        id: log.id,
        action: log.action,
        target_type: log.targetType,
        target_id: log.targetId,
        organization_id: log.organizationId,
        reason: log.reason,
        before: log.before,
        after: log.after,
        request_ip: log.requestIp,
        user_agent: log.userAgent,
        created_at: log.createdAt,
        actor: log.actor ? {
          id: log.actor.id,
          full_name: log.actor.fullName,
          email: log.actor.email,
        } : null,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  // --- Platform user management ---

  // --- Plan CRUD ---

  async createPlan(data: {
    code: string;
    name: string;
    priceKesMonthly: string;
    includedSms: number;
    maxBranches?: number;
    maxInstructors?: number;
    maxStudents?: number;
    maxVehicles?: number;
    maxUsers?: number;
    maxStorageMb?: number;
    features?: string;
  }) {
    const existing = await this.planRepo.findOne({ where: { code: data.code as SubscriptionTier } });
    if (existing) throw new ConflictException(`Plan with code "${data.code}" already exists`);
    return this.planRepo.save(this.planRepo.create({
      ...data,
      code: data.code as SubscriptionTier,
      isActive: true,
      features: data.features ? JSON.parse(data.features) : {},
    }));
  }

  async updatePlan(id: string, data: Partial<{
    code: string;
    name: string;
    priceKesMonthly: string;
    includedSms: number;
    maxBranches: number;
    maxInstructors: number;
    maxStudents: number;
    maxVehicles: number;
    maxUsers: number;
    maxStorageMb: number;
    features: string;
    isActive: boolean;
  }>) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Plan not found');
    if (data.code && data.code !== plan.code) {
      const dup = await this.planRepo.findOne({ where: { code: data.code as SubscriptionTier } });
      if (dup) throw new ConflictException(`Plan with code "${data.code}" already exists`);
    }
    const updateData: any = { ...data };
    if (updateData.code) updateData.code = updateData.code as SubscriptionTier;
    if (updateData.features) updateData.features = JSON.parse(updateData.features);
    Object.assign(plan, updateData);
    return this.planRepo.save(plan);
  }

  async archivePlan(id: string) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Plan not found');
    const usageCount = await this.subRepo.count({ where: { planId: id } });
    if (usageCount > 0) throw new ConflictException('Cannot archive a plan in use by existing subscriptions');
    plan.isActive = false;
    return this.planRepo.save(plan);
  }

  // --- Platform overview stats ---

  async getOverviewStats() {
    const [totalTenants, activeTenants, suspendedTenants, cancelledTenants] = await Promise.all([
      this.orgRepo.count(),
      this.orgRepo.count({ where: { status: OrganizationStatus.ACTIVE } }),
      this.orgRepo.count({ where: { status: OrganizationStatus.SUSPENDED } }),
      this.orgRepo.count({ where: { status: OrganizationStatus.CANCELLED } }),
    ]);

    const [trialingTenants, pastDueTenants, restrictedTenants] = await Promise.all([
      this.countCurrentSubscriptions('sub.status = :status', { status: 'trialing' }),
      this.countCurrentSubscriptions('sub.status = :status', { status: 'past_due' }),
      this.countCurrentSubscriptions('sub.accessRestricted = :restricted', { restricted: true }),
    ]);

    const onboardingIncomplete = await this.orgRepo.count({
      where: { onboardingStatus: OrganizationOnboardingStatus.STARTED },
    });

    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const weekCountResult = await this.orgRepo.createQueryBuilder('org')
      .where('org.createdAt >= :since', { since: oneWeekAgo })
      .getCount();

    const tenantsWithoutOwner = await this.orgRepo.createQueryBuilder('org')
      .leftJoin(
        StaffUser,
        'owner',
        'owner.organizationId = org.id AND owner.role = :ownerRole AND owner.status = :ownerStatus',
        { ownerRole: StaffRole.OWNER, ownerStatus: StaffStatus.ACTIVE },
      )
      .where('owner.id IS NULL')
      .getCount();

    return {
      totalTenants,
      activeTenants,
      suspendedTenants,
      cancelledTenants,
      trialingTenants,
      pastDueTenants,
      restrictedTenants,
      onboardingIncomplete,
      tenantsWithoutOwner,
      tenantsThisWeek: weekCountResult,
    };
  }

  private countCurrentSubscriptions(condition: string, parameters: Record<string, unknown>) {
    return this.subRepo.createQueryBuilder('sub')
      .where(
        'sub.createdAt = (SELECT MAX(latest."createdAt") FROM subscriptions latest WHERE latest."organizationId" = sub.organizationId)',
      )
      .andWhere(condition, parameters)
      .select('COUNT(DISTINCT sub.organizationId)', 'count')
      .getRawOne<{ count: string }>()
      .then((row) => Number(row?.count ?? 0));
  }

  // --- Platform users ---

  async listPlatformUsers() {
    return this.platformUserRepo.find({ order: { createdAt: 'DESC' } });
  }

  async createPlatformUser(data: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    role: string;
  }) {
    const existing = await this.platformUserRepo.findOne({ where: { email: data.email.toLowerCase().trim() } });
    if (existing) throw new ConflictException('A platform user with this email already exists');
    const validRoles = Object.values(PlatformRole);
    if (!validRoles.includes(data.role as PlatformRole)) {
      throw new ConflictException(`Invalid role. Must be one of: ${validRoles.join(', ')}`);
    }
    return this.platformUserRepo.save(
      this.platformUserRepo.create({
        fullName: data.fullName,
        email: data.email.toLowerCase().trim(),
        phone: data.phone ?? null,
        passwordHash: hashPassword(data.password),
        role: data.role as PlatformRole,
        status: PlatformUserStatus.ACTIVE,
      }),
    );
  }

  async createSeedPlatformOwner(): Promise<void> {
    const email = normalizeEmail(this.config.get<string>('PLATFORM_OWNER_EMAIL', 'platform@edereva.local'));
    const password = this.config.get<string>('PLATFORM_OWNER_PASSWORD');
    if (!password) return;
    const existing = await this.platformUserRepo.findOne({ where: { email } });
    if (existing) return;
    await this.platformUserRepo.save(
      this.platformUserRepo.create({
        fullName: 'Platform Owner',
        email,
        phone: null,
        passwordHash: hashPassword(password),
        role: PlatformRole.PLATFORM_OWNER,
        status: PlatformUserStatus.ACTIVE,
      }),
    );
  }
}
