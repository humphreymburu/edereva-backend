import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrgContextService } from '../common/org-context.service';
import { verifyPayerToken } from './payer-token.util';

@Injectable()
export class PayerAuthGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly orgContext: OrgContextService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request?.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const secret = this.config.get<string>('PAYER_SESSION_SECRET', 'dev-payer-secret');
    const session = token ? verifyPayerToken(token, secret) : null;
    if (!session) throw new UnauthorizedException('Payer session is missing or expired');
    request.payerId = session.payerId;
    request.payerOrganizationId = session.organizationId;
    this.orgContext.enterOrganization(session.organizationId);
    return true;
  }
}
