import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { StaffAuthGuard } from '../auth/guards/staff-auth.guard';
import { StaffRole } from '../database/enums';
import { TenantService } from './tenant.service';
import { OrgContextService } from '../common/org-context.service';
import { TenantResolverService } from '../common/tenant-resolver.service';

export class OnboardTenantDto {
  @IsString()
  @IsNotEmpty()
  school_name: string;

  @IsOptional()
  @IsString()
  legal_name?: string;

  @IsOptional()
  @IsString()
  kra_pin?: string;

  @IsOptional()
  @IsString()
  branch_name?: string;

  @IsOptional()
  @IsString()
  county?: string;

  @IsOptional()
  @IsString()
  town?: string;

  @IsString()
  @IsNotEmpty()
  owner_name: string;

  @IsEmail()
  owner_email: string;

  @Matches(/^\+?[0-9]{10,15}$/)
  owner_phone: string;

  @MinLength(8)
  password: string;

  @IsOptional()
  @IsString()
  subdomain?: string;
}

@Controller('tenant')
@UseGuards(StaffAuthGuard, RolesGuard)
export class TenantController {
  constructor(
    private readonly tenant: TenantService,
    private readonly orgContext: OrgContextService,
    private readonly tenants: TenantResolverService,
  ) {}

  @Public()
  @Post('onboarding')
  onboard(@Body() dto: OnboardTenantDto) {
    return this.tenant.onboard(dto);
  }

  @Get('profile')
  @Roles(StaffRole.OWNER, StaffRole.ADMIN, StaffRole.DIRECTOR, StaffRole.BRANCH_MANAGER)
  profile() {
    return this.tenant.profile();
  }

  @Public()
  @Get('public/availability/:slug')
  publicAvailability(@Param('slug') slug: string) {
    return this.tenant.publicAvailabilityBySlug(slug);
  }

  @Public()
  @Get('public/by-slug/:slug')
  publicBySlug(@Param('slug') slug: string) {
    return this.tenant.publicProfileBySlug(slug);
  }

  @Public()
  @Get('public/current')
  async publicCurrent(@Headers() headers: Record<string, string | undefined>) {
    const resolved = await this.tenants.resolveRequired({
      tenantSlug: headers['x-drivva-tenant-slug'],
      pathSlug: headers['x-drivva-tenant-path-slug'],
      forwardedHost: headers['x-forwarded-host'],
      host: headers.host,
    });
    this.orgContext.enterOrganization(resolved.organizationId);
    return this.tenant.publicProfileForCurrentTenant();
  }
}
