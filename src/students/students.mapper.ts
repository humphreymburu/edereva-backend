import { addKes, subtractKes } from '../common/money.util';
import { Enrollment, Student } from '../database/entities/people.entities';

// The frontend contract: snake_case keys and money-as-strings, exactly the
// shape of frontend/lib/mock.js STUDENTS. paid/balance are DERIVED from the
// installment ledger here — never stored alongside it.

export interface StudentSummary {
  id: string;
  latest_enrollment_id: string | null;
  full_name: string;
  phone: string;
  national_id: string | null;
  status: string;
  branch_id: string | null;
  course_id: string | null;
  total_fee_kes: string;
  paid_kes: string;
  balance_kes: string;
  hours_logged: number;
  mock_avg: number | null;
  payers: Array<{ relationship: string; full_name: string; phone: string | null }>;
  installments: Array<{
    sequence_no: number;
    due_date: string;
    amount_due_kes: string;
    amount_paid_kes: string;
    status: string;
  }>;
}

export function toStudentSummary(
  student: Student,
  enrollment: Enrollment | null,
  hoursLogged: number,
  mockAvg: number | null,
): StudentSummary {
  const installments = enrollment?.installments ?? [];
  const paid = addKes('0.00', ...installments.map((i) => i.amountPaidKes));
  const totalFee = enrollment?.totalFeeKes ?? '0.00';
  const discount = enrollment?.discountKes ?? '0.00';
  const balance = enrollment ? subtractKes(subtractKes(totalFee, discount), paid) : '0.00';

  return {
    id: student.id,
    latest_enrollment_id: enrollment?.id ?? null,
    full_name: student.fullName,
    phone: student.phone,
    national_id: student.nationalId ?? null,
    status: student.status,
    branch_id: student.primaryBranchId ?? null,
    course_id: enrollment?.courseId ?? null,
    total_fee_kes: totalFee,
    paid_kes: paid,
    balance_kes: balance,
    hours_logged: hoursLogged,
    mock_avg: mockAvg,
    payers: (enrollment?.enrollmentPayers ?? []).map((ep) => ({
      relationship: ep.relationship,
      full_name: ep.payer.fullName,
      phone: ep.payer.phone ?? null,
    })),
    installments: [...installments]
      .sort((a, b) => a.sequenceNo - b.sequenceNo)
      .map((i) => ({
        sequence_no: i.sequenceNo,
        due_date: i.dueDate,
        amount_due_kes: i.amountDueKes,
        amount_paid_kes: i.amountPaidKes,
        status: i.status,
      })),
  };
}
