import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { StaffAuthGuard } from './staff-auth.guard';

function httpContext(request: any): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => function handler() {},
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('StaffAuthGuard tenant isolation', () => {
  it('uses the authenticated staff organization, ignoring spoofed tenant headers', async () => {
    const user = { id: 'staff-1', organizationId: 'org-jwt' };
    const auth = { findByToken: jest.fn(async () => user) };
    const orgContext = { enterOrganization: jest.fn() };
    const accessPolicy = { assertAvailable: jest.fn(async () => undefined) };
    const guard = new StaffAuthGuard(auth as any, orgContext as any, new Reflector(), accessPolicy as any);
    const request: any = {
      headers: {
        authorization: 'Bearer token-1',
        'x-drivva-tenant-slug': 'spoofed-school',
      },
      cookies: {},
    };

    await expect(guard.canActivate(httpContext(request))).resolves.toBe(true);

    expect(request.user).toBe(user);
    expect(accessPolicy.assertAvailable).toHaveBeenCalledWith('org-jwt');
    expect(orgContext.enterOrganization).toHaveBeenCalledWith('org-jwt');
  });

  it('checks tenant availability before entering organization context', async () => {
    const user = { id: 'staff-1', organizationId: 'org-suspended' };
    const auth = { findByToken: jest.fn(async () => user) };
    const orgContext = { enterOrganization: jest.fn() };
    const accessPolicy = {
      assertAvailable: jest.fn(async () => {
        throw new Error('TENANT_SUSPENDED');
      }),
    };
    const guard = new StaffAuthGuard(auth as any, orgContext as any, new Reflector(), accessPolicy as any);
    const request: any = { headers: { authorization: 'Bearer token-1' } };

    await expect(guard.canActivate(httpContext(request))).rejects.toThrow('TENANT_SUSPENDED');
    expect(orgContext.enterOrganization).not.toHaveBeenCalled();
    expect(request.user).toBeUndefined();
  });
});
