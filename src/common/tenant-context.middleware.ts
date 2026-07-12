import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { OrgContextService } from './org-context.service';
import { TenantResolverService } from './tenant-resolver.service';
import { TenantAccessPolicyService } from './tenant-access-policy.service';

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  constructor(
    private readonly tenants: TenantResolverService,
    private readonly orgContext: OrgContextService,
    private readonly accessPolicy: TenantAccessPolicyService,
  ) {}

  async use(req: Request, _res: Response, next: NextFunction) {
    try {
      const slug = req.headers['x-drivva-tenant-slug'] as string | undefined;
      const pathSlug = req.headers['x-drivva-tenant-path-slug'] as string | undefined;
      const host = req.headers['x-forwarded-host'] as string | undefined || req.headers['host'];

      const tenant = slug || pathSlug
        ? await this.tenants.resolveRequired({
            tenantSlug: slug,
            pathSlug,
            forwardedHost: req.headers['x-forwarded-host'] as string | undefined,
            host: req.headers.host,
          })
        : host
          ? await this.tenants.resolveFromHost(host)
          : null;
      if (tenant) {
        await this.accessPolicy.assertAvailable(tenant.organizationId);
        this.orgContext.enterOrganization(tenant.organizationId);
      }

      next();
    } catch (error) {
      next(error);
    }
  }
}
