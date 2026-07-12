import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

function keyFromSecret(secret: string) {
  if (!secret) throw new Error('PAYMENT_CREDENTIALS_ENCRYPTION_KEY is required');
  return createHash('sha256').update(secret).digest();
}

export function encryptCredential(value: string, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFromSecret(secret), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

export function decryptCredential(value: string, secret: string) {
  const [iv, tag, encrypted] = value.split('.').map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', keyFromSecret(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
