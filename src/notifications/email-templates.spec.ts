import { PublicProductType } from '../database/enums';
import {
  buildApplicationEmail,
  buildEnquiryEmail,
  buildPasswordResetEmail,
} from './email-templates';

describe('email templates (R44–R52)', () => {
  it('R44: learner application email carries the fixed fee breakdown', () => {
    const email = buildApplicationEmail({
      productType: PublicProductType.LEARNER,
      fullName: 'Jane Kamau',
      applicationNumber: 'APP-2026-111111',
      feeKes: '25650.00',
    });
    expect(email.template).toBe('new_application');
    expect(email.text).toContain('APP-2026-111111');
    expect(email.text).toContain('KES 25650.00');
    expect(email.text).toContain('AA Manual Booklet: KES 700');
    expect(email.text).toContain('NTSA Interim Licence: KES 800');
  });

  it('R45: refresher application email uses the refresher template without the learner breakdown', () => {
    const email = buildApplicationEmail({
      productType: PublicProductType.REFRESHER,
      fullName: 'Jane Kamau',
      applicationNumber: 'APP-2026-222222',
      feeKes: '6000.00',
    });
    expect(email.template).toBe('new_application_refresher');
    expect(email.text).not.toContain('AA Manual Booklet');
  });

  it('R46: enquiry template is selected by product', () => {
    const pick = (productType: PublicProductType) =>
      buildEnquiryEmail({ productType, fullName: 'J', enquiryNumber: 'ENQ-2026-1' }).template;
    expect(pick(PublicProductType.ASSESSMENT)).toBe('enquiry_assessment');
    expect(pick(PublicProductType.REFRESHER)).toBe('enquiry_refresher');
    expect(pick(PublicProductType.LEARNER)).toBe('enquiry_learner');
    expect(pick(PublicProductType.PREMIER)).toBe('enquiry_learner');
  });

  it('R50/R52: enquiry emails quote the legacy pricing copy', () => {
    const learner = buildEnquiryEmail({
      productType: PublicProductType.LEARNER,
      fullName: 'J',
      enquiryNumber: 'ENQ-2026-1',
    });
    expect(learner.text).toContain('Category B: KES 17,500');
    const refresher = buildEnquiryEmail({
      productType: PublicProductType.REFRESHER,
      fullName: 'J',
      enquiryNumber: 'ENQ-2026-1',
    });
    expect(refresher.text).toContain('Minimum of 15 lessons');
  });

  it('R47/R49: reset email carries the token, every email carries the footer', () => {
    const reset = buildPasswordResetEmail({ fullName: 'J', token: '48213' });
    expect(reset.text).toContain('48213');
    for (const text of [
      reset.text,
      buildEnquiryEmail({
        productType: PublicProductType.LEARNER,
        fullName: 'J',
        enquiryNumber: 'E',
      }).text,
      buildApplicationEmail({
        productType: PublicProductType.LEARNER,
        fullName: 'J',
        applicationNumber: 'A',
        feeKes: null,
      }).text,
    ]) {
      expect(text).toContain('0709 933 000 / 0709 933 999');
      expect(text).toContain('Powered by DSL Systems & Solutions Ltd.');
    }
  });
});
