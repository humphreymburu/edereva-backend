import { toStudentSummary } from './students.mapper';

// Mirrors frontend/lib/mock.js st-1 (Mary Njeri) so the API contract is
// pinned to what the frontend already renders.
const student: any = {
  id: 'st-1',
  fullName: 'Mary Njeri',
  phone: '254700111222',
  nationalId: '33445566',
  status: 'active',
  primaryBranchId: 'br-1',
};

const enrollment: any = {
  id: 'en-1',
  courseId: 'co-1',
  totalFeeKes: '25000.00',
  discountKes: '0.00',
  installments: [
    { sequenceNo: 1, dueDate: '2026-05-01', amountDueKes: '10000.00', amountPaidKes: '10000.00', status: 'paid' },
    { sequenceNo: 2, dueDate: '2026-06-15', amountDueKes: '8000.00', amountPaidKes: '5000.00', status: 'partially_paid' },
    { sequenceNo: 3, dueDate: '2026-07-15', amountDueKes: '7000.00', amountPaidKes: '0.00', status: 'scheduled' },
  ],
  enrollmentPayers: [
    { relationship: 'mother', payer: { fullName: 'Esther Njeri', phone: '254700111222' } },
    { relationship: 'father', payer: { fullName: 'John Mwangi', phone: '254700999888' } },
  ],
};

describe('toStudentSummary (mock.js contract)', () => {
  it('computes paid and balance from installments — never stored separately', () => {
    const s = toStudentSummary(student, enrollment, 24, 78);
    expect(s.total_fee_kes).toBe('25000.00');
    expect(s.paid_kes).toBe('15000.00');
    expect(s.balance_kes).toBe('10000.00');
  });

  it('emits the snake_case shape the frontend consumes', () => {
    const s = toStudentSummary(student, enrollment, 24, 78);
    expect(s).toMatchObject({
      id: 'st-1',
      full_name: 'Mary Njeri',
      phone: '254700111222',
      national_id: '33445566',
      status: 'active',
      branch_id: 'br-1',
      course_id: 'co-1',
      hours_logged: 24,
      mock_avg: 78,
    });
    expect(s.payers).toEqual([
      { relationship: 'mother', full_name: 'Esther Njeri', phone: '254700111222' },
      { relationship: 'father', full_name: 'John Mwangi', phone: '254700999888' },
    ]);
    expect(s.installments[1]).toEqual({
      sequence_no: 2,
      due_date: '2026-06-15',
      amount_due_kes: '8000.00',
      amount_paid_kes: '5000.00',
      status: 'partially_paid',
    });
  });

  it('handles a student with no enrollment yet (prospect)', () => {
    const s = toStudentSummary({ ...student, status: 'prospect' }, null, 0, null);
    expect(s.total_fee_kes).toBe('0.00');
    expect(s.paid_kes).toBe('0.00');
    expect(s.balance_kes).toBe('0.00');
    expect(s.installments).toEqual([]);
    expect(s.payers).toEqual([]);
    expect(s.mock_avg).toBeNull();
  });

  it('applies enrollment discounts to the balance', () => {
    const s = toStudentSummary(student, { ...enrollment, discountKes: '2000.00' }, 24, 78);
    expect(s.balance_kes).toBe('8000.00');
  });
});
