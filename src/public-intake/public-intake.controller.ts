import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CatalogService } from '../catalog/catalog.service';
import { OrgContextService } from '../common/org-context.service';
import { TenantResolverService } from '../common/tenant-resolver.service';
import { CorporateIntakeService } from './corporate-intake.service';
import {
  CreateApplicationDto,
  CreateEnquiryDto,
  UploadCorporateDriversDto,
} from './dto/public-intake.dto';
import { PublicIntakeService } from './public-intake.service';

// Public, unauthenticated surface for applicants
// (docs/public-applicant-frontend-tasks.md). Everything else in this API is
// destined to sit behind staff auth; this controller is public by design.
@Controller('public')
export class PublicIntakeController {
  constructor(
    private readonly intake: PublicIntakeService,
    private readonly corporate: CorporateIntakeService,
    private readonly catalog: CatalogService,
    private readonly orgContext: OrgContextService,
    private readonly tenants: TenantResolverService,
  ) {}

  private async enterTenant(headers: Record<string, string | undefined>) {
    const tenant = await this.tenants.resolveRequired({
      tenantSlug: headers['x-drivva-tenant-slug'],
      pathSlug: headers['x-drivva-tenant-path-slug'],
      forwardedHost: headers['x-forwarded-host'],
      host: headers.host,
    });
    this.orgContext.enterOrganization(tenant.organizationId);
    return tenant;
  }

  @Get('lookups')
  async lookups(@Headers() headers: Record<string, string | undefined>) {
    const tenant = await this.enterTenant(headers);
    await this.intake.assertPublicApplicationsEnabled(tenant.organizationId);
    return this.catalog.publicLookups();
  }

  @Post('enquiries')
  async createEnquiry(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: CreateEnquiryDto,
  ) {
    await this.enterTenant(headers);
    return this.intake.createEnquiry(dto);
  }

  @Post('applications')
  async createApplication(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: CreateApplicationDto,
  ) {
    await this.enterTenant(headers);
    return this.intake.createApplication(dto);
  }

  @Get('applications/:reference')
  async getApplication(
    @Headers() headers: Record<string, string | undefined>,
    @Param('reference') reference: string,
  ) {
    await this.enterTenant(headers);
    return this.intake.getApplication(reference);
  }

  @Get('enquiries/:reference')
  async getEnquiry(
    @Headers() headers: Record<string, string | undefined>,
    @Param('reference') reference: string,
  ) {
    await this.enterTenant(headers);
    return this.intake.getEnquiry(reference);
  }

  // Corporate refresher/assessment driver batches (R55–R58, R61).
  @Post('applications/:id/drivers')
  async uploadDrivers(
    @Headers() headers: Record<string, string | undefined>,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadCorporateDriversDto,
  ) {
    await this.enterTenant(headers);
    return this.corporate.uploadDrivers(id, dto);
  }

  @Get('applications/:id/drivers')
  async listDrivers(
    @Headers() headers: Record<string, string | undefined>,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.enterTenant(headers);
    return this.corporate.listDrivers(id);
  }

  @Get('applications/:id/proforma')
  async proforma(
    @Headers() headers: Record<string, string | undefined>,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.enterTenant(headers);
    return this.corporate.getProforma(id);
  }
}
