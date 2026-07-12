import { hashPassword, verifyPassword } from './password.util';
import { issuePortalToken, verifyPortalToken } from './portal-token.util';

describe('portal password hashing (R64 — never plaintext)', () => {
  it('verifies the original password and rejects others', () => {
    const stored = hashPassword('s3cret-pass');
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(stored).not.toContain('s3cret-pass');
    expect(verifyPassword('s3cret-pass', stored)).toBe(true);
    expect(verifyPassword('wrong', stored)).toBe(false);
  });

  it('rejects null/malformed stored values', () => {
    expect(verifyPassword('x', null)).toBe(false);
    expect(verifyPassword('x', 'plaintext')).toBe(false);
  });
});

describe('portal session tokens', () => {
  const secret = 'test-secret';

  it('round-trips a valid token', () => {
    const token = issuePortalToken('student-1', 'org-1', secret);
    expect(verifyPortalToken(token, secret)).toEqual({ studentId: 'student-1', organizationId: 'org-1' });
  });

  it('rejects tampering, wrong secret, and expiry', () => {
    const token = issuePortalToken('student-1', 'org-1', secret);
    expect(verifyPortalToken(token + 'x', secret)).toBeNull();
    expect(verifyPortalToken(token, 'other-secret')).toBeNull();
    const expired = issuePortalToken('student-1', 'org-1', secret, new Date(Date.now() - 3 * 60 * 60 * 1000));
    expect(verifyPortalToken(expired, secret)).toBeNull();
  });
});
