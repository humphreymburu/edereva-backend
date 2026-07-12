import { addKes, compareKes, kesToCents, centsToKes, subtractKes } from './money.util';

describe('money.util (exact string arithmetic, no floats)', () => {
  it('round-trips pg numeric strings', () => {
    expect(centsToKes(kesToCents('25000.00'))).toBe('25000.00');
    expect(centsToKes(kesToCents('0.05'))).toBe('0.05');
    expect(centsToKes(kesToCents('184500.5'))).toBe('184500.50');
  });

  it('adds without float drift', () => {
    // 0.1 + 0.2 famously !== 0.3 in floats.
    expect(addKes('0.10', '0.20')).toBe('0.30');
    expect(addKes('10000.00', '8000.00', '7000.00')).toBe('25000.00');
  });

  it('subtracts to compute balances (mock.js st-1: 25000 - 15000)', () => {
    expect(subtractKes('25000.00', '15000.00')).toBe('10000.00');
    expect(subtractKes('22000.00', '22000.00')).toBe('0.00');
  });

  it('supports negative results distinctly', () => {
    expect(subtractKes('100.00', '150.50')).toBe('-50.50');
  });

  it('compares amounts', () => {
    expect(compareKes('100.00', '100.00')).toBe(0);
    expect(compareKes('100.01', '100.00')).toBe(1);
    expect(compareKes('99.99', '100.00')).toBe(-1);
  });

  it('rejects malformed amounts', () => {
    expect(() => kesToCents('12.345')).toThrow();
    expect(() => kesToCents('abc')).toThrow();
    expect(() => kesToCents('1,000.00')).toThrow();
  });
});
