import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { OrgContextService } from '../common/org-context.service';
import { TenantResolverService } from '../common/tenant-resolver.service';
import { TenantService } from '../tenant/tenant.service';
import { CollectionsService } from './collections.service';
import { MpesaService } from './mpesa.service';

class InitiateStkDto {
  @IsString()
  @IsNotEmpty()
  phone: string;

  // Money is a string end-to-end; two decimals max.
  @Matches(/^\d+(\.\d{1,2})?$/, { message: 'amount_kes must be a positive decimal string' })
  amount_kes: string;

  @IsOptional()
  @IsUUID()
  public_application_id?: string;

  @IsOptional()
  @IsUUID()
  enrollment_id?: string;

  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @IsString()
  account_reference?: string;
}

@Controller()
export class PaymentsController {
  constructor(
    private readonly mpesa: MpesaService,
    private readonly collections: CollectionsService,
    private readonly orgContext: OrgContextService,
    private readonly tenant: TenantService,
    private readonly tenants: TenantResolverService,
  ) {}

  private async enterTenant(headers: Record<string, string | undefined>): Promise<string> {
    const resolved = await this.tenants.resolveRequired({
      tenantSlug: headers['x-drivva-tenant-slug'],
      pathSlug: headers['x-drivva-tenant-path-slug'],
      forwardedHost: headers['x-forwarded-host'],
      host: headers.host,
    });
    this.orgContext.enterOrganization(resolved.organizationId);
    return resolved.organizationId;
  }

  @Post('payments/stk')
  async initiate(@Body() dto: InitiateStkDto, @Headers() headers: Record<string, string | undefined>) {
    const organizationId = await this.enterTenant(headers);
    await this.tenant.assertAccessAllowed();
    const result = await this.mpesa.initiateStk({
      organizationId,
      publicApplicationId: dto.public_application_id,
      enrollmentId: dto.enrollment_id,
      branchId: dto.branch_id,
      phone: dto.phone,
      amountKes: dto.amount_kes,
      accountReference: dto.account_reference,
    });
    return {
      transaction_id: result.id,
      checkout_request_id: result.checkoutRequestId,
      status: result.status,
    };
  }

  // Daraja posts the raw callback here. It must always get a 200-shaped ack —
  // the handler is idempotent and swallows unknown/duplicate callbacks.
  @Post('payments/stk/callback')
  @HttpCode(200)
  async callback(@Body() body: unknown) {
    await this.mpesa.handleCallback(body);
    return { ResultCode: 0, ResultDesc: 'Accepted' };
  }

  // Polled by the frontend StkStatusChip: pending | success | failed stay
  // distinguishable so failure is retryable.
  @Get('payments/stk/:checkoutRequestId/status')
  async status(
    @Headers() headers: Record<string, string | undefined>,
    @Param('checkoutRequestId') checkoutRequestId: string,
  ) {
    const organizationId = await this.enterTenant(headers);
    return this.mpesa.getStatus(checkoutRequestId, organizationId);
  }

  @Get('director/collections')
  collectionsSummary() {
    return this.collections.summary();
  }
}
