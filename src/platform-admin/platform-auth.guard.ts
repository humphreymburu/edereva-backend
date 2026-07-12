import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { PlatformAdminService } from './platform-admin.service';
import { IS_PLATFORM_PUBLIC_KEY } from './platform-public.decorator';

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
export class PlatformAuthGuard implements CanActivate {
  constructor(
    private readonly platformAdmin: PlatformAdminService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PLATFORM_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = requestFromContext(context);
    const token = tokenFromRequest(request);
    const user = token ? await this.platformAdmin.findByToken(token) : null;
    if (!user) throw new UnauthorizedException('Platform session is missing or expired');
    request.platformUser = user;
    return true;
  }
}
