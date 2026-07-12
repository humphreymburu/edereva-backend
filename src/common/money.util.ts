// KES amounts travel as strings end-to-end (pg numeric -> node-postgres string
// -> JSON string), exactly like frontend/lib/mock.js. Arithmetic happens here
// in integer cents so no float ever touches money.

export function kesToCents(amount: string): bigint {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!m) throw new Error(`Invalid KES amount: ${amount}`);
  const [, sign, whole, frac = ''] = m;
  const cents = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0'));
  return sign === '-' ? -cents : cents;
}

export function centsToKes(cents: bigint): string {
  const sign = cents < 0n ? '-' : '';
  const abs = cents < 0n ? -cents : cents;
  return `${sign}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`;
}

export function addKes(...amounts: string[]): string {
  return centsToKes(amounts.reduce((acc, a) => acc + kesToCents(a), 0n));
}

export function subtractKes(a: string, b: string): string {
  return centsToKes(kesToCents(a) - kesToCents(b));
}

export function compareKes(a: string, b: string): number {
  const diff = kesToCents(a) - kesToCents(b);
  return diff === 0n ? 0 : diff > 0n ? 1 : -1;
}
