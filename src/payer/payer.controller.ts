import { Body, Controller, Get, Headers, Post, Req, UseGuards } from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import { OrgContextService } from '../common/org-context.service';
import { TenantResolverService } from '../common/tenant-resolver.service';
import { PayerAuthGuard } from './payer-auth.guard';
import { PayerService } from './payer.service';

class PayerLoginDto {
  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @IsNotEmpty()
  student_number: string;
}

@Controller('payer')
export class PayerController {
  constructor(
    private readonly payer: PayerService,
    private readonly tenants: TenantResolverService,
    private readonly orgContext: OrgContextService,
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

  @Post('login')
  async login(@Headers() headers: Record<string, string | undefined>, @Body() dto: PayerLoginDto) {
    const organizationId = await this.enterTenant(headers);
    return this.payer.login(organizationId, dto.phone, dto.student_number);
  }

  @UseGuards(PayerAuthGuard)
  @Get('statement')
  statement(@Req() req: any) {
    return this.payer.statement(req.payerOrganizationId, req.payerId);
  }
}
