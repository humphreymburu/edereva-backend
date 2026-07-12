import { UnauthorizedException } from '@nestjs/common';
import { PlatformAdminService } from './platform-admin.service';
import { PlatformRole, PlatformUserStatus } from '../database/enums';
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
    exists: jest.fn(async ({ where }: { where: Partial<T> }) =>
      rows.some((row) => Object.entries(where).every(([key, value]) => (row as any)[key] === value)),
    ),
    findBy: jest.fn().mockResolvedValue([]),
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

function service(platformRows: any[] = []) {
  return new PlatformAdminService(
    repo(platformRows) as any,
    emptyRepo() as any,
    repo() as any,
    repo() as any,
    emptyRepo() as any,
    emptyRepo() as any,
    emptyRepo() as any,
    emptyRepo() as any,
    emptyRepo() as any,
    emptyRepo() as any,
    { get: (_key: string, fallback: string) => fallback } as any,
  );
}

describe('PlatformAdminService auth', () => {
  const owner = {
    id: 'platform-1',
    fullName: 'Platform Owner',
    email: 'owner@edereva.local',
    phone: null,
    passwordHash: hashPassword('password123'),
    role: PlatformRole.PLATFORM_OWNER,
    status: PlatformUserStatus.ACTIVE,
  };

  it('logs in an active platform user and issues an access + refresh token', async () => {
    const auth = service([{ ...owner }]);

    const result = await auth.login('owner@edereva.local', 'password123');

    expect(result.token_type).toBe('Bearer');
    expect(result.expires_in).toBe(3600);
    expect(result.access_token).toContain('.');
    expect(typeof result.refresh_token).toBe('string');
    expect(result.refresh_token.length).toBeGreaterThan(0);
  });

  it('resolves the user from a valid token and rejects it after logout revocation', async () => {
    const auth = service([{ ...owner }]);

    const result = await auth.login('owner@edereva.local', 'password123');
    const before = await auth.findByToken(result.access_token);
    expect(before?.id).toBe('platform-1');

    await auth.revokeTokenFromHeader(result.access_token);
    const after = await auth.findByToken(result.access_token);
    expect(after).toBeNull();
  });

  it('rejects bad credentials', async () => {
    const auth = service([{ ...owner }]);
    await expect(auth.login('owner@edereva.local', 'wrong')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rotates the refresh token and revokes the prior family on reuse', async () => {
    const auth = service([{ ...owner }]);

    const result = await auth.login('owner@edereva.local', 'password123');
    const rotated = await auth.refresh(result.refresh_token);

    expect(rotated.access_token).not.toBe(result.access_token);
    expect(rotated.refresh_token).not.toBe(result.refresh_token);

    // Replaying the original refresh token must fail (reuse detected).
    await expect(auth.refresh(result.refresh_token)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an unknown refresh token', async () => {
    const auth = service([{ ...owner }]);
    await expect(auth.refresh('not-a-real-token')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('revokes the whole refresh family on logout', async () => {
    const auth = service([{ ...owner }]);

    const result = await auth.login('owner@edereva.local', 'password123');
    await auth.revokeRefreshToken(result.refresh_token);

    await expect(auth.refresh(result.refresh_token)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
