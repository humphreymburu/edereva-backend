import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { OrgContextService } from '../../common/org-context.service';
import { AuthService } from '../auth.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { TenantAccessPolicyService } from '../../common/tenant-access-policy.service';

function requestFromContext(context: ExecutionContext) {
  if (context.getType<'http' | 'graphql'>() === 'http') {
    return context.switchToHttp().getRequest();
  }
  return GqlExecutionContext.create(context).getContext().req;
}

function tokenFromRequest(request: any): string | undefined {
  const header: string | undefined = request?.headers?.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return undefined;
}

@Injectable()
export class StaffAuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly orgContext: OrgContextService,
    private readonly reflector: Reflector,
    private readonly accessPolicy: TenantAccessPolicyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = requestFromContext(context);
    const token = tokenFromRequest(request);
    const user = token ? await this.auth.findByToken(token) : null;
    if (!user) throw new UnauthorizedException('Staff session is missing or expired');
    await this.accessPolicy.assertAvailable(user.organizationId);
    request.user = user;
    this.orgContext.enterOrganization(user.organizationId);
    return true;
  }
}
