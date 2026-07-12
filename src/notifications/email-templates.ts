import { PublicProductType } from '../database/enums';

// Email template content (docs/Edereva2-requirements.md §3.6). Pure builders:
// input facts, output { subject, text, template }. The KES figures below are
// TEMPLATE CONTENT carried over from the legacy emails (R50–R52) — marketing
// copy, not domain calculations. Fees actually charged always come from the
// pricing module.

export interface EmailContent {
  template: string;
  subject: string;
  text: string;
}

const CONTACT_FOOTER = [
  '',
  '--',
  'Contact us: 0709 933 000 / 0709 933 999',
  'Website: www.aak.co.ke',
  'Powered by DSL Systems & Solutions Ltd.',
].join('\n');

// R51 — fixed statutory/service fees quoted in learner/premier emails.
export const LEARNER_FEE_BREAKDOWN = [
  { item: 'AA Manual Booklet', amount_kes: '700' },
  { item: 'Service Charge', amount_kes: '580' },
  { item: 'NTSA Provisional Licence', amount_kes: '700' },
  { item: 'NTSA Test Booking', amount_kes: '700' },
  { item: 'NTSA Interim Licence', amount_kes: '800' },
];

// R50 — course pricing quoted in the learner enquiry email.
export const LEARNER_COURSE_PRICING = [
  { item: 'Category A', amount_kes: '4,500' },
  { item: 'Category B', amount_kes: '17,500' },
  { item: 'Category C', amount_kes: '19,900' },
  { item: 'Category D', amount_kes: '11,500' },
];

// R52 — refresher lesson pricing quoted in the refresher enquiry email.
export const REFRESHER_PRICING_LINES = [
  'KES 600 per lesson (B, C and E classes)',
  'KES 500 per lesson (E class)',
  'Minimum of 15 lessons',
];

function feeLines(rows: Array<{ item: string; amount_kes: string }>): string {
  return rows.map((r) => `  - ${r.item}: KES ${r.amount_kes}`).join('\n');
}

// R44/R45 — application confirmation.
export function buildApplicationEmail(input: {
  productType: PublicProductType;
  fullName: string;
  applicationNumber: string;
  feeKes: string | null;
}): EmailContent {
  const refresher = input.productType === PublicProductType.REFRESHER;
  const lines = [
    `Dear ${input.fullName},`,
    '',
    `Your ${input.productType} application has been received.`,
    `Application number: ${input.applicationNumber}`,
  ];
  if (input.feeKes) lines.push(`Application fee: KES ${input.feeKes}`);
  if (!refresher) {
    lines.push('', 'Standard fees payable:', feeLines(LEARNER_FEE_BREAKDOWN));
  }
  lines.push('', 'Quote your application number when making payment.');
  return {
    template: refresher ? 'new_application_refresher' : 'new_application',
    subject: `Application received — ${input.applicationNumber}`,
    text: lines.join('\n') + '\n' + CONTACT_FOOTER,
  };
}

// R46/R50/R52 — enquiry confirmation, template chosen by product.
export function buildEnquiryEmail(input: {
  productType: PublicProductType;
  fullName: string;
  enquiryNumber: string;
}): EmailContent {
  const base = [
    `Dear ${input.fullName},`,
    '',
    'Thank you for your enquiry.',
    `Enquiry number: ${input.enquiryNumber}`,
    '',
  ];
  switch (input.productType) {
    case PublicProductType.ASSESSMENT:
      return {
        template: 'enquiry_assessment',
        subject: `Driving assessment enquiry — ${input.enquiryNumber}`,
        text:
          base.join('\n') +
          'Our team will contact you to arrange your driving assessment.' +
          '\n' +
          CONTACT_FOOTER,
      };
    case PublicProductType.REFRESHER:
      return {
        template: 'enquiry_refresher',
        subject: `Refresher course enquiry — ${input.enquiryNumber}`,
        text:
          base.join('\n') +
          'Refresher course pricing:\n' +
          REFRESHER_PRICING_LINES.map((l) => `  - ${l}`).join('\n') +
          '\n' +
          CONTACT_FOOTER,
      };
    default:
      return {
        template: 'enquiry_learner',
        subject: `Driving course enquiry — ${input.enquiryNumber}`,
        text:
          base.join('\n') +
          'Course pricing:\n' +
          feeLines(LEARNER_COURSE_PRICING) +
          '\n' +
          CONTACT_FOOTER,
      };
  }
}

// R47 — password reset token email.
export function buildPasswordResetEmail(input: {
  fullName: string;
  token: string;
}): EmailContent {
  return {
    template: 'password_reset',
    subject: 'Your password reset code',
    text:
      [
        `Dear ${input.fullName},`,
        '',
        `Your password reset code is: ${input.token}`,
        'The code can be used once. If you did not request a reset, ignore this email.',
      ].join('\n') +
      '\n' +
      CONTACT_FOOTER,
  };
}
