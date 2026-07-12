// Kenyan MSISDN normalization. Daraja requires 254XXXXXXXXX; the schema CHECK
// on normalized_payment_phone enforces the same shape.

const KENYA_PREFIX = '254';

export function normalizeKenyanPhone(input: string): string {
  const digits = input.replace(/[\s\-()]/g, '').replace(/^\+/, '');
  if (/^254[0-9]{9}$/.test(digits)) return digits;
  if (/^0[0-9]{9}$/.test(digits)) return KENYA_PREFIX + digits.slice(1);
  if (/^[17][0-9]{8}$/.test(digits)) return KENYA_PREFIX + digits;
  throw new Error(`Not a valid Kenyan phone number: ${input}`);
}

export function isNormalizedKenyanPhone(value: string): boolean {
  return /^254[0-9]{9}$/.test(value);
}
