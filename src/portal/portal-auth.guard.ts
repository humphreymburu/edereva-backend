import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrgContextService } from '../common/org-context.service';
import { TenantResolverService } from '../common/tenant-resolver.service';
import { verifyPortalToken } from './portal-token.util';
import { TenantAccessPolicyService } from '../common/tenant-access-policy.service';

// Bearer-token guard for /portal/* self-service routes (R66's session
// middleware, reimplemented stateless). Sets request.portalStudentId.
@Injectable()
export class PortalAuthGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly orgContext: OrgContextService,
    private readonly tenants: TenantResolverService,
    private readonly accessPolicy: TenantAccessPolicyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const secret = this.config.get<string>('PORTAL_SESSION_SECRET', 'dev-portal-secret');
    const session = token ? verifyPortalToken(token, secret) : null;
    if (!session) throw new UnauthorizedException('Portal session is missing or expired');
    await this.accessPolicy.assertAvailable(session.organizationId);
    const tenantSignal =
      request.headers?.['x-drivva-tenant-slug'] ||
      request.headers?.['x-drivva-tenant-path-slug'] ||
      request.headers?.['x-forwarded-host'];
    if (tenantSignal) {
      const resolved = await this.tenants.resolveRequired({
        tenantSlug: request.headers?.['x-drivva-tenant-slug'],
        pathSlug: request.headers?.['x-drivva-tenant-path-slug'],
        forwardedHost: request.headers?.['x-forwarded-host'],
        host: request.headers?.host,
      });
      if (resolved.organizationId !== session.organizationId) {
        throw new UnauthorizedException('Portal session does not belong to this school');
      }
    }
    this.orgContext.enterOrganization(session.organizationId);
    request.portalStudentId = session.studentId;
    request.portalOrganizationId = session.organizationId;
    return true;
  }
}
