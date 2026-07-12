import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { OrganizationsRepository } from '../common/organizations.repository';
import { OrgContextService } from '../common/org-context.service';
import { TenantResolverService } from '../common/tenant-resolver.service';
import { PortalAuthGuard } from './portal-auth.guard';
import { PortalAuthService } from './portal-auth.service';
import { PortalRepository } from './portal.repository';
import { TenantAccessPolicyService } from '../common/tenant-access-policy.service';
import { PortalService } from './portal.service';

class LoginDto {
  @IsString()
  @IsNotEmpty()
  student_number: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  current_password: string;

  @IsString()
  @MinLength(6)
  new_password: string;

  @IsString()
  @IsNotEmpty()
  confirmation: string;
}

class RequestResetDto {
  @IsString()
  @IsNotEmpty()
  student_number: string;
}

class ResolveOrgsDto {
  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  student_number?: string;
}

class ConfirmResetDto {
  @IsString()
  @IsNotEmpty()
  student_number: string;

  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @MinLength(6)
  new_password: string;

  @IsString()
  @IsNotEmpty()
  confirmation: string;
}

// Student self-service portal (docs/Edereva2-requirements.md §3.9/§3.10).
// Login/reset are public; everything else requires a portal session token.
@Controller('portal')
export class PortalController {
  constructor(
    private readonly auth: PortalAuthService,
    private readonly portal: PortalService,
    private readonly orgContext: OrgContextService,
    private readonly tenants: TenantResolverService,
    private readonly orgsRepo: OrganizationsRepository,
    private readonly portalRepo: PortalRepository,
    private readonly accessPolicy: TenantAccessPolicyService,
  ) {}

  private async enterTenant(headers: Record<string, string | undefined>) {
    const tenant = await this.tenants.resolveRequired({
      tenantSlug: headers['x-drivva-tenant-slug'],
      pathSlug: headers['x-drivva-tenant-path-slug'],
      forwardedHost: headers['x-forwarded-host'],
      host: headers.host,
    });
    this.orgContext.enterOrganization(tenant.organizationId);
    return tenant.organizationId;
  }

  @Post('resolve-orgs')
  async resolveOrgs(@Body() dto: ResolveOrgsDto) {
    const students = await this.portalRepo.findStudentsByIdentifier(dto.phone, dto.student_number);
    const orgIds = await this.accessPolicy.filterAvailableOrganizationIds([
      ...new Set(students.map((s) => s.organizationId)),
    ]);
    if (orgIds.length === 0) return { organizations: [] };
    const [orgs, brandings] = await Promise.all([
      this.orgsRepo.findByIds(orgIds),
      this.orgsRepo.findBrandingByOrgIds(orgIds),
    ]);
    const brandingMap = new Map(brandings.map((b) => [b.organizationId, b]));
    return {
      organizations: orgs.map((o) => ({
        organization_id: o.id,
        name: o.name,
        slug: brandingMap.get(o.id)?.subdomain ?? null,
      })),
    };
  }

  @Post('login')
  async login(@Headers() headers: Record<string, string | undefined>, @Body() dto: LoginDto) {
    const organizationId = await this.enterTenant(headers);
    return this.auth.login(organizationId, dto.student_number, dto.password);
  }

  @Post('password-reset/request')
  async requestReset(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: RequestResetDto,
  ) {
    const organizationId = await this.enterTenant(headers);
    return this.auth.requestPasswordReset(organizationId, dto.student_number);
  }

  @Post('password-reset/confirm')
  async confirmReset(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: ConfirmResetDto,
  ) {
    const organizationId = await this.enterTenant(headers);
    return this.auth.confirmPasswordReset(
      organizationId,
      dto.student_number,
      dto.token,
      dto.new_password,
      dto.confirmation,
    );
  }

  @UseGuards(PortalAuthGuard)
  @Post('change-password')
  changePassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(
      req.portalOrganizationId,
      req.portalStudentId,
      dto.current_password,
      dto.new_password,
      dto.confirmation,
    );
  }

  @UseGuards(PortalAuthGuard)
  @Get('me')
  me(@Req() req: any) {
    return this.portal.me(req.portalStudentId);
  }

  @UseGuards(PortalAuthGuard)
  @Get('status')
  status(@Req() req: any) {
    return this.portal.applicationStatus(req.portalStudentId);
  }

  @UseGuards(PortalAuthGuard)
  @Get('units')
  units(@Req() req: any) {
    return this.portal.units(req.portalStudentId);
  }

  @UseGuards(PortalAuthGuard)
  @Get('finances')
  finances(@Req() req: any) {
    return this.portal.finances(req.portalStudentId);
  }

  @UseGuards(PortalAuthGuard)
  @Get('statement')
  statement(@Req() req: any) {
    return this.portal.statement(req.portalStudentId);
  }

  @UseGuards(PortalAuthGuard)
  @Get('attendance/pending')
  pendingAttendance(@Req() req: any) {
    return this.portal.pendingAttendance(req.portalStudentId);
  }

  @UseGuards(PortalAuthGuard)
  @Post('attendance/:lessonId/confirm')
  confirmAttendance(@Req() req: any, @Param('lessonId', ParseUUIDPipe) lessonId: string) {
    return this.portal.confirmAttendance(req.portalStudentId, lessonId);
  }

  @UseGuards(PortalAuthGuard)
  @Get('documents/admission-letter')
  admissionLetter(@Req() req: any) {
    return this.portal.admissionLetter(req.portalStudentId);
  }
}
