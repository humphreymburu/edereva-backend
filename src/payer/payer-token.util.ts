import { createHmac, timingSafeEqual } from 'crypto';

const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000;

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function issuePayerToken(
  payerId: string,
  organizationId: string,
  secret: string,
  now = new Date(),
): string {
  const expiresAt = now.getTime() + DEFAULT_TTL_MS;
  const payload = `${payerId}.${organizationId}.${expiresAt}`;
  return `${Buffer.from(payload).toString('base64url')}.${sign(payload, secret)}`;
}

export function verifyPayerToken(
  token: string,
  secret: string,
  now = new Date(),
): { payerId: string; organizationId: string } | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const payload = Buffer.from(encoded, 'base64url').toString();
  const expected = sign(payload, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [payerId, organizationId, expiresAtRaw] = payload.split('.');
  const expiresAt = Number(expiresAtRaw);
  if (!payerId || !organizationId || !Number.isFinite(expiresAt) || now.getTime() >= expiresAt) return null;
  return { payerId, organizationId };
}
