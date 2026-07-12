import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import {
  Organization,
  OrganizationBranding,
  StaffPasswordResetToken,
  StaffRefreshToken,
  StaffTokenRevocation,
  StaffUser,
} from '../database/entities/identity.entities';
import { StaffRole, StaffStatus } from '../database/enums';
import { hashPassword, verifyPassword } from '../portal/password.util';
import { NotificationsService } from '../notifications/notifications.service';
import { generateRefreshToken, issueStaffToken, verifyStaffToken } from './staff-token.util';
import { createHash, randomBytes, randomUUID } from 'crypto';

const RESET_TTL_MS = 60 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 8;
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function phoneVariants(raw: string): string[] {
  const digits = raw.replace(/[^\d]/g, '');
  const e164 = digits.startsWith('0') ? `254${digits.slice(1)}` : digits;
  return [`+${e164}`, e164];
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
    throw new HttpException('Too many attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
  }
  bucket.count += 1;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(StaffUser) private readonly staffRepo: Repository<StaffUser>,
    @InjectRepository(StaffPasswordResetToken)
    private readonly resetRepo: Repository<StaffPasswordResetToken>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(OrganizationBranding)
    private readonly brandingRepo: Repository<OrganizationBranding>,
    @InjectRepository(StaffTokenRevocation)
    private readonly revocationRepo: Repository<StaffTokenRevocation>,
    @InjectRepository(StaffRefreshToken)
    private readonly refreshRepo: Repository<StaffRefreshToken>,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  private secret(): string {
    return this.config.get<string>('JWT_ACCESS_SECRET', 'dev-staff-secret');
  }

  private ttlSeconds(): number {
    const raw = this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '1h');
    if (/^\d+$/.test(raw)) return Number(raw);
    const match = raw.match(/^(\d+)([hm])$/);
    if (!match) return 60 * 60;
    const value = Number(match[1]);
    return match[2] === 'h' ? value * 60 * 60 : value * 60;
  }

  findById(id: string, organizationId?: string): Promise<StaffUser | null> {
    return this.staffRepo.findOne({ where: { id, ...(organizationId ? { organizationId } : {}) } });
  }

  async findByToken(token: string): Promise<StaffUser | null> {
    const payload = verifyStaffToken(token, this.secret());
    if (!payload) return null;
    if (payload.jti && (await this.revocationRepo.exists({ where: { jti: payload.jti } }))) {
      return null;
    }
    const user = await this.findById(payload.sub, payload.organizationId);
    if (!user || user.status !== StaffStatus.ACTIVE) return null;
    return user;
  }

  async revokeTokenFromHeader(token: string | undefined): Promise<void> {
    if (!token) return;
    const payload = verifyStaffToken(token, this.secret());
    if (!payload?.jti) return;
    await this.revocationRepo.save(
      this.revocationRepo.create({
        jti: payload.jti,
        expiresAt: new Date(payload.exp * 1000),
      }),
    );
  }

  async login(emailOrPhone: string, password: string, organizationId?: string) {
    const login = emailOrPhone.trim();
    assertRateLimit(`login:${login.toLowerCase()}`);
    const where = login.includes('@')
      ? { email: normalizeEmail(login), ...(organizationId ? { organizationId } : {}) }
      : phoneVariants(login).map((phone) => ({ phone, ...(organizationId ? { organizationId } : {}) }));
    const users = await this.staffRepo.find({ where });
    if (!organizationId && users.length > 1) {
      const orgIds = users.map((u) => u.organizationId);
      const [orgs, brandings] = await Promise.all([
        this.orgRepo.findBy({ id: In(orgIds) }),
        this.brandingRepo.findBy({ organizationId: In(orgIds) }),
      ]);
      const brandingMap = new Map(brandings.map((b) => [b.organizationId, b]));
      throw new ConflictException({
        message: 'Choose a driving school before signing in.',
        organizations: orgs.map((o) => ({
          organization_id: o.id,
          name: o.name,
          slug: brandingMap.get(o.id)?.subdomain ?? null,
        })),
      });
    }
    const user = users[0] ?? null;
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email/phone or password');
    }
    if (user.status !== StaffStatus.ACTIVE) {
      throw new UnauthorizedException('Staff account is not active');
    }
    user.lastLoginAt = new Date();
    await this.staffRepo.save(user);
    const { token, expiresIn, jti } = issueStaffToken(
      {
        sub: user.id,
        email: user.email,
        organizationId: user.organizationId,
        role: user.role,
      },
      this.secret(),
      this.ttlSeconds(),
    );
    const refresh = await this.issueRefreshToken(user, jti);
    return {
      access_token: token,
      token_type: 'Bearer',
      expires_in: expiresIn,
      refresh_token: refresh,
      user,
    };
  }

  private async issueRefreshToken(user: StaffUser, accessJti: string): Promise<string> {
    const raw = generateRefreshToken();
    const familyId = randomUUID();
    await this.refreshRepo.save(
      this.refreshRepo.create({
        staffUserId: user.id,
        organizationId: user.organizationId,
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
    user: StaffUser;
  }> {
    const row = await this.refreshRepo.findOne({ where: { tokenHash: tokenHash(refreshToken) } });
    if (!row || row.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }
    if (row.revokedAt) {
      await this.refreshRepo.update({ familyId: row.familyId }, { revokedAt: new Date() });
      throw new UnauthorizedException('Refresh token was already used');
    }
    const user = await this.findById(row.staffUserId, row.organizationId);
    if (!user || user.status !== StaffStatus.ACTIVE) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }
    row.revokedAt = new Date();
    await this.refreshRepo.save(row);
    const { token, expiresIn, jti } = issueStaffToken(
      {
        sub: user.id,
        email: user.email,
        organizationId: user.organizationId,
        role: user.role,
      },
      this.secret(),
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

  async requestPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
    const normalizedEmail = normalizeEmail(email);
    assertRateLimit(`reset:${normalizedEmail}`);
    const user = await this.staffRepo.findOne({ where: { email: normalizedEmail } });
    if (user) {
      const rawToken = randomBytes(32).toString('hex');
      await this.resetRepo.update(
        { staffUserId: user.id, usedAt: IsNull() },
        { usedAt: new Date() },
      );
      await this.resetRepo.save(
        this.resetRepo.create({
          staffUserId: user.id,
          tokenHash: tokenHash(rawToken),
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
          usedAt: null,
        }),
      );
      await this.notifications.sendPasswordResetToken({
        to: user.email,
        fullName: user.fullName,
        token: rawToken,
      });
    }
    return {
      success: true,
      message: 'If that account exists, password reset instructions will be sent.',
    };
  }

  async resetPassword(token: string, password: string): Promise<{ success: boolean; message: string }> {
    const reset = await this.resetRepo.findOne({
      where: { tokenHash: tokenHash(token), usedAt: IsNull() },
    });
    if (reset && reset.expiresAt > new Date()) {
      await this.staffRepo.update(reset.staffUserId, { passwordHash: hashPassword(password) });
      reset.usedAt = new Date();
      await this.resetRepo.save(reset);
    }
    return {
      success: true,
      message: 'If the reset link is valid, the password has been updated.',
    };
  }

  async createSeedAdmin(organizationId: string): Promise<void> {
    const email = normalizeEmail(this.config.get<string>('STAFF_ADMIN_EMAIL', 'admin@edereva.local'));
    const password = this.config.get<string>('STAFF_ADMIN_PASSWORD');
    if (!password) return;

    const existing = await this.staffRepo.findOne({ where: { email } });
    if (existing) return;
    await this.staffRepo.save(
      this.staffRepo.create({
        organizationId,
        fullName: 'Edereva Admin',
        email,
        phone: '254700000000',
        passwordHash: hashPassword(password),
        role: StaffRole.ADMIN,
        status: StaffStatus.ACTIVE,
      }),
    );
  }
}
