import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { CatalogRepository } from '../catalog/catalog.repository';
import { OrgContextService } from '../common/org-context.service';
import { OrganizationsRepository } from '../common/organizations.repository';
import { TenantResolverService } from '../common/tenant-resolver.service';
import {
  Branch,
  Organization,
  OrganizationBranding,
  OrganizationSettings,
  StaffUser,
  Subscription,
  SubscriptionPlan,
} from '../database/entities/identity.entities';
import { Course } from '../database/entities/catalog.entities';
import { Instructor, Vehicle } from '../database/entities/people.entities';
import { MpesaProviderConfig } from '../database/entities/finance.entities';
import { StaffRole, StaffStatus, SubscriptionStatus, SubscriptionTier, VehicleStatus } from '../database/enums';
import { hashPassword } from '../portal/password.util';
import type { OnboardTenantDto } from './tenant.controller';

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function normalizePhone(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || `school-${Date.now()}`;
}

const RESERVED_TENANT_SLUGS = new Set([
  'www',
  'app',
  'api',
  'admin',
  'apply',
  'portal',
  'support',
  'billing',
  'drivva',
]);

function assertTenantSlug(slug: string): void {
  if (!/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(slug)) {
    throw new BadRequestException('School subdomain must be 3-48 lowercase letters, numbers, or hyphens');
  }
  if (RESERVED_TENANT_SLUGS.has(slug)) {
    throw new BadRequestException('That school subdomain is reserved');
  }
}

@Injectable()
export class TenantService {
  private readonly logger = new Logger(TenantService.name);

  constructor(
    private readonly orgContext: OrgContextService,
    private readonly organizations: OrganizationsRepository,
    private readonly tenants: TenantResolverService,
    private readonly catalog: CatalogRepository,
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async profile() {
    const organizationId = this.orgContext.requireOrgId();
    const profile = await this.organizations.findTenantProfile(organizationId);
    if (!profile) throw new NotFoundException('Tenant profile not found');
    return this.toProfileDto(profile);
  }

  async updateProfile(input: { name?: string; primary_phone?: string; email?: string; legal_name?: string; kra_pin?: string; logo_url?: string }) {
    const organizationId = this.orgContext.requireOrgId();
    const profile = await this.organizations.findTenantProfile(organizationId);
    if (!profile) throw new NotFoundException('Tenant profile not found');

    const { organization, branding } = profile;

    if (input.name !== undefined) organization.name = input.name;
    if (input.primary_phone !== undefined) organization.primaryPhone = input.primary_phone;
    if (input.email !== undefined) organization.email = input.email;
    if (input.legal_name !== undefined) organization.legalName = input.legal_name || null;
    if (input.kra_pin !== undefined) organization.kraPin = input.kra_pin || null;

    await this.dataSource.manager.save(organization);

    if (input.logo_url !== undefined && branding) {
      branding.logoUrl = input.logo_url || null;
      await this.dataSource.manager.save(branding);
    }

    const updated = await this.organizations.findTenantProfile(organizationId);
    return this.toProfileDto(updated!);
  }

  async updatePublishing(input: { public_profile_enabled?: boolean; public_apply_enabled?: boolean }) {
    const organizationId = this.orgContext.requireOrgId();
    const profile = await this.organizations.findTenantProfile(organizationId);
    if (!profile) throw new NotFoundException('Tenant profile not found');
    if (!profile.branding) throw new NotFoundException('Tenant branding not found');

    if (input.public_apply_enabled === true) {
      const readiness = await this.setupReadiness();
      if (!readiness.public_page_ready) {
        throw new BadRequestException(
          readiness.incomplete_reason ?? 'Complete school setup before enabling applications',
        );
      }
      const profileWillBePublic =
        input.public_profile_enabled === true || profile.branding.publicProfileEnabled === true;
      if (!profileWillBePublic) {
        throw new BadRequestException('Publish the school profile before enabling applications');
      }
    }

    const { branding } = profile;
    if (input.public_profile_enabled !== undefined) branding.publicProfileEnabled = input.public_profile_enabled;
    if (input.public_apply_enabled !== undefined) branding.publicApplyEnabled = input.public_apply_enabled;

    await this.dataSource.manager.save(branding);

    const updated = await this.organizations.findTenantProfile(organizationId);
    return this.toProfileDto(updated!);
  }

  async assertAccessAllowed(): Promise<void> {
    const profile = await this.profile();
    if (profile.subscription?.access_restricted) {
      throw new ForbiddenException(
        profile.subscription.restriction_reason ?? 'Tenant subscription access is restricted',
      );
    }
  }

  async setupReadiness() {
    const organizationId = this.orgContext.requireOrgId();
    const profile = await this.organizations.findTenantProfile(organizationId);
    if (!profile) throw new NotFoundException('Tenant profile not found');

    const { organization } = profile;
    const em = this.dataSource.manager;

    const activeBranches = await em.find(Branch, {
      where: { organizationId, isActive: true },
    });
    const hasBranchWithCounty = activeBranches.some((branch) => Boolean(branch.county?.trim()));

    const courseCount = await em.count(Course, { where: { organizationId, isActive: true } });

    const instructorCount = await em.count(Instructor, {
      where: { organizationId, isActive: true },
    });

    const vehicleCount = await em.count(Vehicle, {
      where: { organizationId, status: VehicleStatus.ACTIVE },
    });

    const mpesaConfig = await em.getRepository(MpesaProviderConfig).findOne({ where: { organizationId } });
    const hasPaybill = Boolean(
      mpesaConfig?.isActive &&
      (mpesaConfig.environment === 'sandbox-stub' ||
        (mpesaConfig.shortcode && mpesaConfig.callbackUrl && mpesaConfig.consumerKeyEncrypted &&
          mpesaConfig.consumerSecretEncrypted && mpesaConfig.passkeyEncrypted)),
    );

    const profileComplete = Boolean(organization.name) && Boolean(organization.primaryPhone || organization.email);
    const branchComplete = hasBranchWithCounty;
    const catalogueComplete = courseCount > 0;
    const staffComplete = instructorCount > 0;
    const fleetComplete = vehicleCount > 0;
    const paymentsComplete = hasPaybill;
    const publicPageReady = profileComplete && branchComplete && catalogueComplete;

    const missing: string[] = [];
    if (!profileComplete) missing.push('Complete school name and contact details');
    if (!branchComplete) missing.push('Add a branch with a county');
    if (!catalogueComplete) missing.push('Configure at least one course');
    if (!staffComplete) missing.push('Add at least one instructor');
    if (!fleetComplete) missing.push('Add at least one vehicle');
    if (!paymentsComplete) missing.push('Configure M-Pesa paybill');

    return {
      profile_complete: profileComplete,
      branch_complete: branchComplete,
      catalogue_complete: catalogueComplete,
      staff_complete: staffComplete,
      fleet_complete: fleetComplete,
      payments_complete: paymentsComplete,
      public_page_ready: publicPageReady,
      incomplete_reason: missing.length > 0 ? missing[0] : null,
    };
  }

  async onboard(input: OnboardTenantDto) {
    const ownerEmail = normalizeEmail(input.owner_email);
    const ownerPhone = normalizePhone(input.owner_phone);
    const subdomain = slugify(input.subdomain || input.school_name);
    const branchName = input.branch_name?.trim() || 'Main Branch';
    const branchCounty = input.county?.trim() || input.town?.trim() || null;
    assertTenantSlug(subdomain);
    this.logger.log(JSON.stringify({ event: 'tenant_onboarding_started', subdomain }));

    const existingBranding = await this.dataSource
      .getRepository(OrganizationBranding)
      .findOne({ where: { subdomain } });
    if (existingBranding) {
      throw new ConflictException('That school subdomain is already taken');
    }

    try {
      const result = await this.dataSource.transaction(async (em) => {
      const planRepo = em.getRepository(SubscriptionPlan);
      let starter = await planRepo.findOne({ where: { code: SubscriptionTier.STARTER } });
      if (!starter) {
        starter = await planRepo.save(
          planRepo.create({
            code: SubscriptionTier.STARTER,
            name: 'Starter',
            priceKesMonthly: '3500.00',
            includedSms: 250,
            maxBranches: 1,
            maxInstructors: 5,
            maxStudents: 250,
            maxVehicles: 5,
            maxUsers: 8,
            maxStorageMb: 1024,
            features: { reports: 'basic', publicApplications: true, whatsapp: false },
            isActive: true,
          }),
        );
      }

      const organization = await em.save(
        em.create(Organization, {
          name: input.school_name.trim(),
          legalName: input.legal_name?.trim() || null,
          kraPin: input.kra_pin?.trim() || null,
          primaryPhone: ownerPhone,
          email: ownerEmail,
          country: 'KE',
          timezone: 'Africa/Nairobi',
        }),
      );

      const branch = await em.save(
        em.create(Branch, {
          organizationId: organization.id,
          name: branchName,
          code: slugify(branchName).slice(0, 8).toUpperCase(),
          county: branchCounty,
          town: null,
          phone: ownerPhone,
          isActive: true,
        }),
      );

      await em.save(
        em.create(OrganizationSettings, {
          organizationId: organization.id,
          defaultLessonDurationMinutes: 60,
          bookingWindowDays: 30,
          cancellationCutoffHours: 24,
          minimumDepositPercent: '30.00',
          allowOnlineBooking: true,
          bookingHours: {
            monFri: { opens: '07:00', closes: '18:00' },
            sat: { opens: '08:00', closes: '14:00' },
            sun: { closed: true },
          },
          paymentRules: { minimumDepositPercent: 30, installments: [30, 40, 30] },
          instructorAvailabilityRules: { maxLessonsPerDay: 8, breakMinutesBetweenLessons: 15 },
          notificationSettings: { sms: true, whatsapp: false },
        }),
      );

      await em.save(
        em.create(OrganizationBranding, {
          organizationId: organization.id,
          primaryColor: '#0F766E',
          secondaryColor: '#111827',
          accentColor: '#F59E0B',
          subdomain,
          publicProfileEnabled: false,
          publicApplyEnabled: false,
        }),
      );

      await em.save(
        em.create(Subscription, {
          organizationId: organization.id,
          planId: starter.id,
          status: SubscriptionStatus.TRIALING,
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          currentPeriodStart: new Date().toISOString().slice(0, 10),
          currentPeriodEnd: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
            .toISOString()
            .slice(0, 10),
          accessRestricted: false,
        }),
      );

      const owner = await em.save(
        em.create(StaffUser, {
          organizationId: organization.id,
          fullName: input.owner_name.trim(),
          email: ownerEmail,
          phone: ownerPhone,
          passwordHash: hashPassword(input.password),
          role: StaffRole.OWNER,
          status: StaffStatus.ACTIVE,
        }),
      );

        return {
        organization_id: organization.id,
        school_name: organization.name,
        branch_id: branch.id,
        owner_id: owner.id,
        owner_email: owner.email,
        subdomain,
        public_url: this.tenantUrl(subdomain, ''),
        apply_url: this.tenantUrl(subdomain, '/apply'),
        portal_url: this.tenantUrl(subdomain, '/portal'),
        admin_url: this.tenantUrl(subdomain, '/admin'),
        fallback_public_url: this.platformUrl(`/s/${subdomain}`),
        fallback_apply_url: this.platformUrl(`/s/${subdomain}/apply`),
        fallback_portal_url: this.platformUrl(`/s/${subdomain}/portal/login`),
        fallback_admin_url: this.platformUrl('/admin/login'),
        login_path: '/admin/login',
        };
      });
      this.logger.log(JSON.stringify({
        event: 'tenant_onboarding_created',
        organization_id: result.organization_id,
        subdomain: result.subdomain,
      }));
      return result;
    } catch (error) {
      this.logger.warn(JSON.stringify({
        event: 'tenant_onboarding_failed',
        subdomain,
        error_type: error instanceof Error ? error.name : 'UnknownError',
      }));
      throw error;
    }
  }

  async publicProfileBySlug(slug: string) {
    const tenant = await this.tenants.resolveRequired({ pathSlug: slug });
    return this.publicProfileByOrganizationId(tenant.organizationId);
  }

  async publicAvailabilityBySlug(slug: string) {
    const tenant = await this.tenants.resolveRequired({ pathSlug: slug });
    const profile = await this.organizations.findTenantProfile(tenant.organizationId);
    if (!profile?.branding?.subdomain) {
      throw new NotFoundException('Driving school tenant was not found');
    }
    const profileEnabled = profile.branding.publicProfileEnabled === true;
    const applicationsEnabled =
      profileEnabled &&
      profile.branding.publicApplyEnabled === true &&
      profile.settings?.allowOnlineBooking !== false;
    return {
      name: profile.organization.name,
      slug: profile.branding.subdomain,
      public_profile_enabled: profileEnabled,
      public_apply_enabled: applicationsEnabled,
    };
  }

  async publicProfileForCurrentTenant() {
    const organizationId = this.orgContext.requireOrgId();
    return this.publicProfileByOrganizationId(organizationId);
  }

  private async publicProfileByOrganizationId(organizationId: string) {
    const profile = await this.organizations.findTenantProfile(organizationId);
    if (
      !profile?.branding?.subdomain ||
      profile.branding.publicProfileEnabled === false
    ) {
      throw new NotFoundException('Driving school tenant was not found');
    }
    const [branches, courses] = await Promise.all([
      this.catalog.findActiveBranches(organizationId),
      this.catalog.findActiveCourses(organizationId),
    ]);
    const { organization, branding, settings } = profile;
    const slug = branding.subdomain;
    if (!slug) throw new NotFoundException('Driving school tenant was not found');
    return {
      organization_id: organization.id,
      name: organization.name,
      legal_name: organization.legalName,
      slug,
      subdomain: branding.subdomain,
      custom_domain: branding.customDomain,
      logo_url: branding.logoUrl,
      favicon_url: branding.faviconUrl,
      primary_color: branding.primaryColor,
      secondary_color: branding.secondaryColor,
      accent_color: branding.accentColor,
      public_apply_enabled:
        branding.publicApplyEnabled !== false && settings?.allowOnlineBooking !== false,
      public_url: this.tenantUrl(slug, ''),
      apply_url: this.tenantUrl(slug, '/apply'),
      portal_url: this.tenantUrl(slug, '/portal'),
      fallback_public_url: this.platformUrl(`/s/${slug}`),
      fallback_apply_url: this.platformUrl(`/s/${slug}/apply`),
      fallback_portal_url: this.platformUrl(`/s/${slug}/portal/login`),
      branches: branches.map((branch) => ({
        id: branch.id,
        name: branch.name,
        code: branch.code,
        county: branch.county,
        town: branch.town,
        phone: branch.phone,
      })),
      courses: courses.map((course) => ({
        id: course.id,
        name: course.name,
        required_practical_hours: Number(course.requiredPracticalHours),
        default_fee_kes: course.defaultFeeKes,
      })),
    };
  }

  private tenantUrl(subdomain: string, path: string): string {
    const suffix = this.config.get<string>('TENANT_DOMAIN_SUFFIX', 'drivva.co.ke');
    return `https://${subdomain}.${suffix}${path}`;
  }

  private platformUrl(path: string): string {
    const base =
      this.config.get<string>('FRONTEND_PUBLIC_URL') ??
      this.config.get<string>('FRONTEND_URL') ??
      'http://localhost:3000';
    return `${base.replace(/\/$/, '')}${path}`;
  }

  private toProfileDto(profile: NonNullable<Awaited<ReturnType<OrganizationsRepository['findTenantProfile']>>>) {
    const { organization, settings, branding, subscription } = profile;
    return {
      id: organization.id,
      name: organization.name,
      legal_name: organization.legalName,
      kra_pin: organization.kraPin,
      primary_phone: organization.primaryPhone,
      email: organization.email,
      country: organization.country,
      timezone: organization.timezone,
      settings: settings
        ? {
            default_lesson_duration_minutes: settings.defaultLessonDurationMinutes,
            booking_window_days: settings.bookingWindowDays,
            cancellation_cutoff_hours: settings.cancellationCutoffHours,
            minimum_deposit_percent: settings.minimumDepositPercent,
            allow_online_booking: settings.allowOnlineBooking,
          }
        : null,
      branding: branding
        ? {
            logo_url: branding.logoUrl,
            favicon_url: branding.faviconUrl,
            primary_color: branding.primaryColor,
            secondary_color: branding.secondaryColor,
            accent_color: branding.accentColor,
            receipt_template_url: branding.receiptTemplateUrl,
            certificate_template_url: branding.certificateTemplateUrl,
            invoice_template_url: branding.invoiceTemplateUrl,
            subdomain: branding.subdomain,
            custom_domain: branding.customDomain,
            public_profile_enabled: branding.publicProfileEnabled,
            public_apply_enabled: branding.publicApplyEnabled,
          }
        : null,
      subscription: subscription
        ? {
            status: subscription.status,
            current_period_start: subscription.currentPeriodStart,
            current_period_end: subscription.currentPeriodEnd,
            access_restricted: subscription.accessRestricted,
            restriction_reason: subscription.restrictionReason,
            plan: subscription.plan
              ? {
                  code: subscription.plan.code,
                  name: subscription.plan.name,
                  price_kes_monthly: subscription.plan.priceKesMonthly,
                  included_sms: subscription.plan.includedSms,
                  max_branches: subscription.plan.maxBranches,
                  max_instructors: subscription.plan.maxInstructors,
                  max_students: subscription.plan.maxStudents,
                  max_vehicles: subscription.plan.maxVehicles,
                  max_users: subscription.plan.maxUsers,
                  max_storage_mb: subscription.plan.maxStorageMb,
                }
              : null,
          }
        : null,
    };
  }
}
