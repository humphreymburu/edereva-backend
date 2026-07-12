import { PublicProductType } from '../database/enums';
import { resolveApplicationFee } from './pricing';

describe('resolveApplicationFee', () => {
  it('learner: uses stage fee plus extra charges when a stage is selected (R30)', () => {
    const fee = resolveApplicationFee(
      PublicProductType.LEARNER,
      { defaultFeeKes: '7000.00', extraChargesKes: '650.00' },
      { defaultFeeKes: '25000.00' },
    );
    expect(fee.feeKes).toBe('7650.00');
  });

  it('premier: prices identically to learner (R27/R30)', () => {
    const fee = resolveApplicationFee(
      PublicProductType.PREMIER,
      { defaultFeeKes: '7000.00', extraChargesKes: '650.00' },
      null,
    );
    expect(fee.feeKes).toBe('7650.00');
  });

  it('refresher: uses the stage fee only — extra charges are NOT included (R32)', () => {
    const fee = resolveApplicationFee(
      PublicProductType.REFRESHER,
      { defaultFeeKes: '6000.00', extraChargesKes: '650.00' },
      null,
    );
    expect(fee.feeKes).toBe('6000.00');
  });

  it('assessment: has no fee (R33)', () => {
    const fee = resolveApplicationFee(
      PublicProductType.ASSESSMENT,
      { defaultFeeKes: '6000.00', extraChargesKes: '650.00' },
      { defaultFeeKes: '25000.00' },
    );
    expect(fee.feeKes).toBeNull();
    expect(fee.minimumRequiredKes).toBeNull();
  });

  it('falls back to the course fee when the stage has no fee', () => {
    const fee = resolveApplicationFee(
      PublicProductType.LEARNER,
      { defaultFeeKes: null, extraChargesKes: '0.00' },
      { defaultFeeKes: '25000.00' },
    );
    expect(fee.feeKes).toBe('25000.00');
  });

  it('returns null when nothing prices the application (surface, do not guess)', () => {
    const fee = resolveApplicationFee(PublicProductType.LEARNER, null, null);
    expect(fee.feeKes).toBeNull();
    expect(fee.minimumRequiredKes).toBeNull();
  });

  it('CONSERVATIVE DEFAULT: minimum required equals the full fee until the deposit rule is decided', () => {
    // Open product question: Edereva2 allowed minimum deposits; the deposit
    // percentage rule for this platform is not yet specified. Until then the
    // conservative path requires the full fee. Changing this test is a
    // product decision, not a refactor.
    const fee = resolveApplicationFee(
      PublicProductType.LEARNER,
      { defaultFeeKes: '7000.00', extraChargesKes: '0.00' },
      null,
    );
    expect(fee.minimumRequiredKes).toBe('7000.00');
  });
});
