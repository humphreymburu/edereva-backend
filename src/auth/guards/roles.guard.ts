import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { StaffRole } from '../../database/enums';
import { ROLES_KEY } from '../decorators/roles.decorator';

function requestFromContext(context: ExecutionContext) {
  if (context.getType<'http' | 'graphql'>() === 'http') {
    return context.switchToHttp().getRequest();
  }
  return GqlExecutionContext.create(context).getContext().req;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<StaffRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const user = requestFromContext(context)?.user;
    if (user && roles.includes(user.role)) return true;
    throw new ForbiddenException('You do not have permission to access this resource');
  }
}
