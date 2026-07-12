import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { PlatformRole } from '../database/enums';

const DEFAULT_TTL_SECONDS = 60 * 60;

export function generateRefreshToken(): string {
  return randomBytes(48).toString('hex');
}

export interface PlatformTokenPayload {
  sub: string;
  email: string;
  role: PlatformRole;
  exp: number;
  iss: string;
  aud: string;
  jti: string;
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function issuePlatformToken(
  payload: Omit<PlatformTokenPayload, 'exp' | 'iss' | 'aud' | 'jti'>,
  secret: string,
  ttlSeconds = DEFAULT_TTL_SECONDS,
  now = new Date(),
): { token: string; expiresIn: number; jti: string } {
  const jti = randomUUID();
  const body: PlatformTokenPayload = {
    ...payload,
    jti,
    exp: Math.floor(now.getTime() / 1000) + ttlSeconds,
    iss: 'edereva',
    aud: 'edereva-platform',
  };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  return { token: `${encoded}.${sign(encoded, secret)}`, expiresIn: ttlSeconds, jti };
}

export function verifyPlatformToken(
  token: string,
  secret: string,
  now = new Date(),
): PlatformTokenPayload | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const expected = sign(encoded, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString()) as PlatformTokenPayload;
    if (payload.iss !== 'edereva' || payload.aud !== 'edereva-platform') return null;
    if (!payload.sub || !payload.email || !payload.role) return null;
    if (!payload.exp || Math.floor(now.getTime() / 1000) >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
