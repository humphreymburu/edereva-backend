import { ConflictException, UnauthorizedException, HttpException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { StaffRole, StaffStatus } from '../database/enums';
import { hashPassword } from '../portal/password.util';

function repo<T extends { id?: string }>(rows: T[] = []) {
  return {
    rows,
    findOne: jest.fn(async ({ where }: { where: Partial<T> }) => {
      return rows.find((row) => Object.entries(where).every(([key, value]) => (row as any)[key] === value)) ?? null;
    }),
    find: jest.fn(async (query: { where: Partial<T> | Partial<T>[] }) => {
      const wheres = Array.isArray(query.where) ? query.where : [query.where];
      return rows.filter((row) =>
        wheres.some((w) => Object.entries(w).every(([key, value]) => (row as any)[key] === value)),
      );
    }),
    save: jest.fn(async (value: T) => {
      const entity = { ...value, id: value.id ?? `id-${rows.length + 1}` };
      const index = rows.findIndex((row) => row.id === entity.id);
      if (index >= 0) rows[index] = entity as T;
      else rows.push(entity as T);
      return entity;
    }),
    create: jest.fn((value: T) => value),
    update: jest.fn(async (criteria: Partial<T> | string, patch: Partial<T>) => {
      for (const row of rows) {
        if (typeof criteria === 'string') {
          if (row.id === criteria) Object.assign(row, patch);
        } else if (Object.entries(criteria).every(([key, value]) => (row as any)[key] === value || String(value).includes('isNull'))) {
          Object.assign(row, patch);
        }
      }
      return { affected: 1 };
    }),
  };
}

function emptyRepo() {
  return {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    findBy: jest.fn().mockResolvedValue([]),
    exists: jest.fn().mockResolvedValue(false),
    save: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
}

function service(staffRows: any[] = [], resetRows: any[] = []) {
  return new AuthService(
    repo(staffRows) as any,
    repo(resetRows) as any,
    emptyRepo() as any,
    emptyRepo() as any,
    emptyRepo() as any,
    emptyRepo() as any,
    { get: (_key: string, fallback: string) => fallback } as any,
    { sendPasswordResetToken: jest.fn().mockResolvedValue(true) } as any,
  );
}

describe('AuthService', () => {
  it('logs in active staff and returns a signed bearer token', async () => {
    const auth = service([
      {
        id: 'staff-1',
        organizationId: 'org-1',
        fullName: 'Admin User',
        email: 'admin@example.com',
        phone: '254700000000',
        passwordHash: hashPassword('password123'),
        role: StaffRole.ADMIN,
        status: StaffStatus.ACTIVE,
      },
    ]);

    const result = await auth.login('ADMIN@example.com', 'password123');

    expect(result.token_type).toBe('Bearer');
    expect(result.expires_in).toBe(3600);
    expect(result.access_token).toContain('.');
    expect(result.user.passwordHash).toBeDefined();
  });

  it('can scope login to a tenant when staff emails overlap', async () => {
    const auth = service([
      {
        id: 'staff-1',
        organizationId: 'org-1',
        fullName: 'Safeway Owner',
        email: 'owner@example.com',
        phone: '254700000010',
        passwordHash: hashPassword('password123'),
        role: StaffRole.OWNER,
        status: StaffStatus.ACTIVE,
      },
      {
        id: 'staff-2',
        organizationId: 'org-2',
        fullName: 'Ngara Owner',
        email: 'owner@example.com',
        phone: '254700000020',
        passwordHash: hashPassword('password123'),
        role: StaffRole.OWNER,
        status: StaffStatus.ACTIVE,
      },
    ]);

    const result = await auth.login('owner@example.com', 'password123', 'org-2');

    expect(result.user.organizationId).toBe('org-2');
  });

  it('rejects a login scoped to the wrong tenant', async () => {
    const auth = service([
      {
        id: 'staff-1',
        organizationId: 'org-1',
        fullName: 'Safeway Owner',
        email: 'owner@example.com',
        phone: '254700000010',
        passwordHash: hashPassword('password123'),
        role: StaffRole.OWNER,
        status: StaffStatus.ACTIVE,
      },
    ]);

    await expect(auth.login('owner@example.com', 'password123', 'org-2')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects central login when the identifier exists in multiple schools', async () => {
    const auth = service([
      {
        id: 'staff-1',
        organizationId: 'org-1',
        fullName: 'Safeway Owner',
        email: 'owner@example.com',
        phone: '254700000010',
        passwordHash: hashPassword('password123'),
        role: StaffRole.OWNER,
        status: StaffStatus.ACTIVE,
      },
      {
        id: 'staff-2',
        organizationId: 'org-2',
        fullName: 'Ngara Owner',
        email: 'owner@example.com',
        phone: '254700000020',
        passwordHash: hashPassword('password123'),
        role: StaffRole.OWNER,
        status: StaffStatus.ACTIVE,
      },
    ]);

    await expect(auth.login('owner@example.com', 'password123')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects bad credentials and inactive staff', async () => {
    const auth = service([
      {
        id: 'staff-2',
        organizationId: 'org-1',
        fullName: 'Inactive User',
        email: 'inactive@example.com',
        phone: '254700000001',
        passwordHash: hashPassword('password123'),
        role: StaffRole.STAFF,
        status: StaffStatus.INACTIVE,
      },
    ]);

    await expect(auth.login('missing@example.com', 'password123')).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(auth.login('inactive@example.com', 'password123')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('stores only hashed password reset tokens and returns enumeration-safe messages', async () => {
    const resetRows: any[] = [];
    const auth = service(
      [
        {
          id: 'staff-3',
          organizationId: 'org-1',
          fullName: 'Reset User',
          email: 'reset@example.com',
          phone: '254700000002',
          passwordHash: hashPassword('old-password'),
          role: StaffRole.STAFF,
          status: StaffStatus.ACTIVE,
        },
      ],
      resetRows,
    );

    const known = await auth.requestPasswordReset('reset@example.com');
    const unknown = await auth.requestPasswordReset('unknown@example.com');

    expect(known).toEqual(unknown);
    expect(resetRows).toHaveLength(1);
    expect(resetRows[0].tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('throttles repeated login attempts per identifier', async () => {
    const auth = service([]);

    for (let i = 0; i < 8; i += 1) {
      await expect(auth.login('throttle@example.com', 'bad-password')).rejects.toBeInstanceOf(UnauthorizedException);
    }

    await expect(auth.login('throttle@example.com', 'bad-password')).rejects.toBeInstanceOf(HttpException);
  });

  it('matches a stored E.164 phone regardless of how the caller formats it', async () => {
    const auth = service([
      {
        id: 'staff-phone',
        organizationId: 'org-1',
        fullName: 'Phone User',
        email: 'phone@example.com',
        phone: '254712000000',
        passwordHash: hashPassword('password123'),
        role: StaffRole.INSTRUCTOR,
        status: StaffStatus.ACTIVE,
      },
    ]);

    const byLocal = await auth.login('0712000000', 'password123');
    const byPlus = await auth.login('+254712000000', 'password123');
    const byE164 = await auth.login('254712000000', 'password123');

    expect(byLocal.user.id).toBe('staff-phone');
    expect(byPlus.user.id).toBe('staff-phone');
    expect(byE164.user.id).toBe('staff-phone');
  });

  it('invalidates a token after logout so it can no longer authorize requests', async () => {
    const revocationStore: any[] = [];
    const revocationRepo = {
      exists: jest.fn(async ({ where }: any) => revocationStore.some((row) => row.jti === where.jti)),
      save: jest.fn(async (value: any) => {
        revocationStore.push(value);
        return value;
      }),
      create: jest.fn((value: any) => value),
    };
    const auth = new AuthService(
      repo([
        {
          id: 'staff-logout',
          organizationId: 'org-1',
          fullName: 'Logout User',
          email: 'logout@example.com',
          phone: '254700000099',
          passwordHash: hashPassword('password123'),
          role: StaffRole.ADMIN,
          status: StaffStatus.ACTIVE,
        },
      ]) as any,
      repo([]) as any,
      emptyRepo() as any,
      emptyRepo() as any,
      revocationRepo as any,
      emptyRepo() as any,
      { get: (_key: string, fallback: string) => fallback } as any,
      { sendPasswordResetToken: jest.fn().mockResolvedValue(true) } as any,
    );

    const { access_token: token } = await auth.login('logout@example.com', 'password123');

    expect(await auth.findByToken(token)).not.toBeNull();

    auth.revokeTokenFromHeader(token);
    await Promise.resolve();

    expect(await auth.findByToken(token)).toBeNull();
  });

  it('rotates the refresh token on use and rejects a replayed refresh token', async () => {
    const refreshStore: any[] = [];
    const refreshRepo = {
      findOne: jest.fn(async ({ where }: any) =>
        refreshStore.find((row) => Object.entries(where).every(([key, value]) => row[key] === value)) ?? null,
      ),
      update: jest.fn(async (criteria: any, patch: any) => {
        if (criteria && typeof criteria === 'object') {
          for (const row of refreshStore) {
            if (Object.entries(criteria).every(([key, value]) => row[key] === value)) Object.assign(row, patch);
          }
        }
        return { affected: 1 };
      }),
      save: jest.fn(async (value: any) => {
        const entity = { ...value, id: value.id ?? `rid-${refreshStore.length + 1}` };
        const index = refreshStore.findIndex((row) => row.id === entity.id);
        if (index >= 0) refreshStore[index] = entity;
        else refreshStore.push(entity);
        return entity;
      }),
      create: jest.fn((value: any) => value),
    };
    const auth = new AuthService(
      repo([
        {
          id: 'staff-refresh',
          organizationId: 'org-1',
          fullName: 'Refresh User',
          email: 'refresh@example.com',
          phone: '254700000098',
          passwordHash: hashPassword('password123'),
          role: StaffRole.ADMIN,
          status: StaffStatus.ACTIVE,
        },
      ]) as any,
      repo([]) as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      refreshRepo as any,
      { get: (_key: string, fallback: string) => fallback } as any,
      { sendPasswordResetToken: jest.fn().mockResolvedValue(true) } as any,
    );

    const first = await auth.login('refresh@example.com', 'password123');
    expect(first.refresh_token).toBeDefined();

    const rotated = await auth.refresh(first.refresh_token);
    expect(rotated.refresh_token).not.toBe(first.refresh_token);
    expect(rotated.access_token).not.toBe(first.access_token);

    await expect(auth.refresh(first.refresh_token)).rejects.toBeInstanceOf(UnauthorizedException);

    const again = await auth.refresh(rotated.refresh_token);
    expect(again.access_token).toBeDefined();
  });
});
