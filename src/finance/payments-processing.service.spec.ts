import { Course } from '../database/entities/catalog.entities';
import { MpesaTransaction, Payment, PaymentAllocation } from '../database/entities/finance.entities';
import { Enrollment, Installment, Student } from '../database/entities/people.entities';
import {
  EnrollmentStatus,
  InstallmentStatus,
  MpesaTxStatus,
} from '../database/enums';
import { PaymentsProcessingService } from './payments-processing.service';

describe('PaymentsProcessingService', () => {
  function harness(firstPaid = '0.00', payment = '1000.00', status = EnrollmentStatus.PENDING_PAYMENT) {
    const tx: any = {
      id: 'tx-1', organizationId: 'org-1', status: MpesaTxStatus.PENDING,
      mpesaReceiptNumber: null,
    };
    const installment: any = {
      id: 'inst-1', enrollmentId: 'enr-1', sequenceNo: 1,
      amountDueKes: '3000.00', amountPaidKes: firstPaid,
      status: firstPaid === '0.00' ? InstallmentStatus.SCHEDULED : InstallmentStatus.PARTIALLY_PAID,
    };
    const enrollment: any = {
      id: 'enr-1', organizationId: 'org-1', branchId: 'br-1', courseId: 'course-1', studentId: 'student-1',
      totalFeeKes: '9000.00', status, installments: [installment],
    };
    const course: any = { id: 'course-1', minimumDepositPercent: null };
    const payments: any[] = [];
    const allocations: any[] = [];
    const studentRepo = { update: jest.fn(async () => ({ affected: 1 })) };

    const repos = new Map<any, any>([
      [MpesaTransaction, {
        findOne: jest.fn(async () => tx),
        save: jest.fn(async (value) => Object.assign(tx, value)),
      }],
      [Enrollment, {
        findOne: jest.fn(async () => enrollment),
        save: jest.fn(async (value) => Object.assign(enrollment, value)),
      }],
      [Installment, {
        find: jest.fn(async () => [installment]),
        save: jest.fn(async (value) => Object.assign(installment, value)),
      }],
      [Course, { findOne: jest.fn(async () => course) }],
      [Student, studentRepo],
      [Payment, {
        findOne: jest.fn(async () => payments[0] ?? null),
        save: jest.fn(async (value) => {
          const saved = { id: `pay-${payments.length + 1}`, ...value };
          payments.push(saved);
          return saved;
        }),
      }],
      [PaymentAllocation, {
        save: jest.fn(async (value) => {
          const saved = { id: `alloc-${allocations.length + 1}`, ...value };
          allocations.push(saved);
          return saved;
        }),
      }],
    ]);
    const manager = { getRepository: (entity: any) => repos.get(entity) };
    let beforeTransaction: (() => void) | null = null;
    const dataSource: any = {
      transaction: jest.fn(async (work) => {
        beforeTransaction?.();
        return work(manager);
      }),
      getRepository: (entity: any) => repos.get(entity),
    };
    const service = new PaymentsProcessingService({} as any, dataSource);
    const process = () => service.processSuccessfulPayment(
      'org-1', 'tx-1', 'enr-1', 'br-1', payment, 'RECEIPT-1',
      { resultCode: 0, resultDesc: 'Success', raw: {}, completedAt: new Date() },
    );
    const recordManual = () => service.recordCompletedEnrollmentPayment({
      organizationId: 'org-1', enrollmentId: 'enr-1', branchId: 'br-1', amountKes: payment,
      method: 'cash' as any,
    });
    return { service, process, recordManual, tx, enrollment, installment, payments, allocations, studentRepo, setBeforeTransaction: (fn: () => void) => { beforeTransaction = fn; } };
  }

  it('keeps enrollment pending when a partial payment does not cover the first installment', async () => {
    const h = harness('0.00', '1000.00');
    const result = await h.process();

    expect(result.enrollmentActivated).toBe(false);
    expect(h.enrollment.status).toBe(EnrollmentStatus.PENDING_PAYMENT);
    expect(h.installment.status).toBe(InstallmentStatus.PARTIALLY_PAID);
    expect(h.tx.status).toBe(MpesaTxStatus.SUCCESS);
  });

  it('activates enrollment when the first installment becomes fully paid', async () => {
    const h = harness('2000.00', '1000.00');
    const result = await h.process();

    expect(result.enrollmentActivated).toBe(true);
    expect(h.enrollment.status).toBe(EnrollmentStatus.ACTIVE);
    expect(h.installment.status).toBe(InstallmentStatus.PAID);
    expect(h.studentRepo.update).toHaveBeenCalledWith(
      { id: 'student-1', organizationId: 'org-1' },
      { status: 'active' },
    );
  });

  it('allows an active enrollment to pay its remaining balance', async () => {
    const h = harness('1000.00', '500.00', EnrollmentStatus.ACTIVE);

    await expect(h.service.validateEnrollmentForPayment({
      organizationId: 'org-1', enrollmentId: 'enr-1', branchId: 'br-1', amountKes: '500.00',
    })).resolves.toMatchObject({ outstanding: '2000.00' });
  });

  it('rechecks outstanding after the enrollment lock before recording a manual payment', async () => {
    const h = harness('0.00', '1000.00');
    h.setBeforeTransaction(() => { h.installment.amountPaidKes = '3000.00'; });
    await expect(h.recordManual()).rejects.toThrow(/exceeds outstanding balance/i);
    expect(h.payments).toHaveLength(0);
  });

  it('records callback overage as unapplied credit', async () => {
    const h = harness('0.00', '4000.00');
    await h.process();
    expect(h.payments.at(-1)).toMatchObject({ amountKes: '4000.00', unallocatedKes: '1000.00' });
    expect(h.allocations).toHaveLength(1);
    expect(h.allocations[0].amountKes).toBe('3000.00');
  });
});
