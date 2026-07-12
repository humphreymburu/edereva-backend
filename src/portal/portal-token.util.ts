import { createHmac, timingSafeEqual } from 'crypto';

// Stateless portal session tokens: HMAC-SHA256 over "studentId.expiresAtMs".
// No external JWT dependency; the payload carries no PII (a UUID and a
// timestamp). Secret comes from PORTAL_SESSION_SECRET.

const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000; // 120 min, matching legacy session lifetime

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function issuePortalToken(
  studentId: string,
  organizationId: string,
  secret: string,
  now: Date = new Date(),
  ttlMs: number = DEFAULT_TTL_MS,
): string {
  const expiresAt = now.getTime() + ttlMs;
  const payload = `${studentId}.${organizationId}.${expiresAt}`;
  return `${Buffer.from(payload).toString('base64url')}.${sign(payload, secret)}`;
}

export function verifyPortalToken(
  token: string,
  secret: string,
  now: Date = new Date(),
): { studentId: string; organizationId: string } | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const payload = Buffer.from(encoded, 'base64url').toString();
  const expected = sign(payload, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [studentId, organizationId, expiresAtRaw] = payload.split('.');
  const expiresAt = Number(expiresAtRaw);
  if (!studentId || !organizationId || !Number.isFinite(expiresAt) || now.getTime() >= expiresAt) {
    return null;
  }
  return { studentId, organizationId };
}
