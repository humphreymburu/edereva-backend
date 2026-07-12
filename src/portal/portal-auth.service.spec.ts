import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { NotificationsService } from '../notifications/notifications.service';
import { hashPassword } from './password.util';
import { PortalAuthService } from './portal-auth.service';
import { PortalRepository } from './portal.repository';

describe('PortalAuthService (R63–R69)', () => {
  let service: PortalAuthService;
  let student: any;
  let repo: any;
  let notifications: any;
  let savedTokens: any[];

  beforeEach(async () => {
    student = {
      id: 'st-1',
      organizationId: 'org-1',
      studentNumber: 'TRD-0001',
      fullName: 'Mary Njeri',
      email: 'mary@example.com',
      phone: '254700111222',
      primaryBranch: { name: 'Ngara' },
      portalPinHash: hashPassword('secret1'),
    };
    savedTokens = [];
    repo = {
      findStudentByNumber: jest.fn(async (orgId: string, no: string) =>
        orgId === 'org-1' && no === 'TRD-0001' ? student : null,
      ),
      findStudentById: jest.fn(async (id: string, orgId: string) =>
        id === 'st-1' && orgId === 'org-1' ? student : null,
      ),
      saveStudent: jest.fn(async (s: any) => s),
      saveResetToken: jest.fn(async (t: any) => {
        const saved = { ...t, id: `tok-${savedTokens.length + 1}`, used: false };
        savedTokens.push(saved);
        return saved;
      }),
      findLatestUnusedToken: jest.fn(async () =>
        savedTokens.filter((t) => !t.used).at(-1) ?? null,
      ),
      saveToken: jest.fn(async (t: any) => t),
    };
    notifications = { sendPasswordResetToken: jest.fn(async () => true) };

    const module = await Test.createTestingModule({
      providers: [
        PortalAuthService,
        { provide: PortalRepository, useValue: repo },
        { provide: NotificationsService, useValue: notifications },
        { provide: ConfigService, useValue: { get: (_: string, d: string) => d } },
      ],
    }).compile();
    service = module.get(PortalAuthService);
  });

  it('logs in with student number + password and returns a session token', async () => {
    const result = await service.login('org-1', 'TRD-0001', 'secret1');
    expect(result.token).toBeTruthy();
    expect(result.student.student_number).toBe('TRD-0001');
    // No hash or password material in the response.
    expect(JSON.stringify(result)).not.toContain('scrypt');
  });

  it('keeps the same student number isolated by organization', async () => {
    await expect(service.login('org-2', 'TRD-0001', 'secret1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(repo.findStudentByNumber).toHaveBeenCalledWith('org-2', 'TRD-0001');
  });

  it('R67: wrong number and wrong password fail with the same generic message', async () => {
    const wrongNumber = service.login('org-1', 'NOPE-1', 'secret1').catch((e) => e);
    const wrongPassword = service.login('org-1', 'TRD-0001', 'bad').catch((e) => e);
    const [a, b] = await Promise.all([wrongNumber, wrongPassword]);
    expect(a).toBeInstanceOf(UnauthorizedException);
    expect(b).toBeInstanceOf(UnauthorizedException);
    expect(a.message).toBe(b.message);
  });

  it('R68: change password checks the current one and the confirmation', async () => {
    await expect(
      service.changePassword('org-1', 'st-1', 'wrong', 'newpass1', 'newpass1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      service.changePassword('org-1', 'st-1', 'secret1', 'newpass1', 'different'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.changePassword('org-1', 'st-1', 'secret1', 'short', 'short'),
    ).rejects.toBeInstanceOf(BadRequestException);

    const result = await service.changePassword('org-1', 'st-1', 'secret1', 'newpass1', 'newpass1');
    expect(result.changed).toBe(true);
    expect(repo.saveStudent).toHaveBeenCalled();
    // Old password no longer works.
    await expect(service.login('org-1', 'TRD-0001', 'secret1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.login('org-1', 'TRD-0001', 'newpass1')).resolves.toBeTruthy();
  });

  it('R47/R69: reset issues a 5-digit code by email and consumes it once', async () => {
    await service.requestPasswordReset('org-1', 'TRD-0001');
    expect(notifications.sendPasswordResetToken).toHaveBeenCalledTimes(1);
    const token: string = notifications.sendPasswordResetToken.mock.calls[0][0].token;
    expect(token).toMatch(/^\d{5}$/);
    expect(Number(token)).toBeGreaterThanOrEqual(10000);
    expect(Number(token)).toBeLessThanOrEqual(99999);
    // The stored value is a hash, not the code.
    expect(savedTokens[0].tokenHash).not.toBe(token);

    await expect(
      service.confirmPasswordReset('org-1', 'TRD-0001', '00000', 'newpass1', 'newpass1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const result = await service.confirmPasswordReset('org-1', 'TRD-0001', token, 'newpass1', 'newpass1');
    expect(result.reset).toBe(true);
    await expect(service.login('org-1', 'TRD-0001', 'newpass1')).resolves.toBeTruthy();

    // Single use — the same token cannot reset again.
    await expect(
      service.confirmPasswordReset('org-1', 'TRD-0001', token, 'another1', 'another1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('reset request for an unknown student neither errors nor sends email', async () => {
    const result = await service.requestPasswordReset('org-1', 'NOPE-9');
    expect(result.requested).toBe(true);
    expect(notifications.sendPasswordResetToken).not.toHaveBeenCalled();
  });
});
