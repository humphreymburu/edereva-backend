import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { StaffRole } from '../../database/enums';
import { Roles } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

@Roles(StaffRole.ADMIN, StaffRole.DIRECTOR)
class DirectorOnlyResolver {}

function resolverMethod() {}

function contextWithUser(role?: StaffRole): ExecutionContext {
  return {
    getType: () => 'http',
    getClass: () => DirectorOnlyResolver,
    getHandler: () => resolverMethod,
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { role } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows users whose role is listed on the resolver', () => {
    expect(guard.canActivate(contextWithUser(StaffRole.DIRECTOR))).toBe(true);
  });

  it('rejects users whose role is not listed on the resolver', () => {
    expect(() => guard.canActivate(contextWithUser(StaffRole.INSTRUCTOR))).toThrow(ForbiddenException);
  });
});
