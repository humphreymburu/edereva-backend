import { isNormalizedKenyanPhone, normalizeKenyanPhone } from './phone.util';

describe('normalizeKenyanPhone', () => {
  it('keeps already-normalized 254 numbers', () => {
    expect(normalizeKenyanPhone('254712000111')).toBe('254712000111');
  });

  it('strips + from international format', () => {
    expect(normalizeKenyanPhone('+254712000111')).toBe('254712000111');
  });

  it('converts local 07XX format', () => {
    expect(normalizeKenyanPhone('0712000111')).toBe('254712000111');
  });

  it('converts local 01XX (landline-style Safaricom) format', () => {
    expect(normalizeKenyanPhone('0110000111')).toBe('254110000111');
  });

  it('converts bare 7XXXXXXXX', () => {
    expect(normalizeKenyanPhone('712000111')).toBe('254712000111');
  });

  it('tolerates spaces and dashes', () => {
    expect(normalizeKenyanPhone('+254 712-000 111')).toBe('254712000111');
  });

  it('rejects non-Kenyan or malformed numbers', () => {
    expect(() => normalizeKenyanPhone('12345')).toThrow();
    expect(() => normalizeKenyanPhone('+15551234567')).toThrow();
    expect(() => normalizeKenyanPhone('25471200011')).toThrow(); // one digit short
  });
});

describe('isNormalizedKenyanPhone', () => {
  it('accepts 254XXXXXXXXX only', () => {
    expect(isNormalizedKenyanPhone('254712000111')).toBe(true);
    expect(isNormalizedKenyanPhone('0712000111')).toBe(false);
    expect(isNormalizedKenyanPhone('+254712000111')).toBe(false);
  });
});
