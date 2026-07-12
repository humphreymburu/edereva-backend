import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { addKes, compareKes, subtractKes } from '../common/money.util';
import { OrgContextService } from '../common/org-context.service';
import { Course } from '../database/entities/catalog.entities';
import {
  Enrollment,
  Installment,
  Student,
} from '../database/entities/people.entities';
import { MpesaTransaction, Payment, PaymentAllocation } from '../database/entities/finance.entities';
import {
  EnrollmentStatus,
  InstallmentStatus,
  PaymentMethod,
  PaymentStatus,
  MpesaTxStatus,
  StudentStatus,
} from '../database/enums';

@Injectable()
export class PaymentsProcessingService {
  private readonly logger = new Logger(PaymentsProcessingService.name);

  constructor(
    private readonly orgContext: OrgContextService,
    private readonly dataSource: DataSource,
  ) {}

  async validateEnrollmentForPayment(input: {
    organizationId: string;
    enrollmentId: string;
    branchId?: string;
    amountKes: string;
  }) {
    const enrollment = await this.dataSource.getRepository(Enrollment).findOne({
      where: { id: input.enrollmentId },
      relations: ['installments', 'course', 'student'],
    });
    if (!enrollment) {
      throw new NotFoundException(`Enrollment ${input.enrollmentId} not found`);
    }
    if (enrollment.organizationId !== input.organizationId) {
      throw new BadRequestException('Enrollment does not belong to this school');
    }
    if (![EnrollmentStatus.PENDING_PAYMENT, EnrollmentStatus.ACTIVE].includes(enrollment.status)) {
      throw new BadRequestException(`Enrollment is in status "${enrollment.status}" — cannot accept payment`);
    }
    if (input.branchId && enrollment.branchId !== input.branchId) {
      throw new BadRequestException('Branch mismatch');
    }

    const outstanding = this.calculateOutstanding(enrollment.installments);
    if (compareKes(input.amountKes, outstanding) > 0) {
      throw new BadRequestException(
        `Payment amount ${input.amountKes} exceeds outstanding balance ${outstanding}`,
      );
    }
    if (compareKes(input.amountKes, '0.00') <= 0) {
      throw new BadRequestException('Payment amount must be positive');
    }

    return { enrollment, outstanding };
  }

  async processSuccessfulPayment(
    organizationId: string,
    mpesaTransactionId: string,
    enrollmentId: string,
    branchId: string | null,
    amountKes: string,
    mpesaReceiptNumber: string,
    callback: { resultCode: number; resultDesc: string | null; raw: unknown; completedAt: Date },
  ): Promise<{ paymentId: string; enrollmentActivated: boolean }> {
    return this.dataSource.transaction(async (em) => {
      const txRepo = em.getRepository(MpesaTransaction);
      const enrollmentRepo = em.getRepository(Enrollment);
      const installmentRepo = em.getRepository(Installment);
      const paymentRepo = em.getRepository(Payment);
      const allocationRepo = em.getRepository(PaymentAllocation);
      const courseRepo = em.getRepository(Course);

      const tx = await txRepo.findOne({
        where: { id: mpesaTransactionId, organizationId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!tx) throw new NotFoundException(`M-Pesa transaction ${mpesaTransactionId} not found`);
      if (tx.status === MpesaTxStatus.SUCCESS) {
        const existing = await paymentRepo.findOne({ where: { mpesaTransactionId } });
        if (!existing) throw new BadRequestException('Successful transaction has no payment record');
        return {
          paymentId: existing.id,
          enrollmentActivated: false,
        };
      }
      if ([MpesaTxStatus.FAILED, MpesaTxStatus.TIMEOUT, MpesaTxStatus.REVERSED].includes(tx.status)) {
        throw new BadRequestException(`M-Pesa transaction is already ${tx.status}`);
      }

      const enrollment = await enrollmentRepo.findOne({
        where: { id: enrollmentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!enrollment) {
        throw new NotFoundException(`Enrollment ${enrollmentId} vanished during payment processing`);
      }
      if (enrollment.organizationId !== organizationId) {
        throw new BadRequestException('Enrollment does not belong to this school');
      }
      // The enrollment row serializes payments for this ledger. Load children
      // separately so PostgreSQL does not apply FOR UPDATE to an outer join.
      enrollment.installments = await installmentRepo.find({
        where: { enrollmentId },
        order: { sequenceNo: 'ASC' },
      });

      const course = await courseRepo.findOne({ where: { id: enrollment.courseId } });

      const payment = await paymentRepo.save({
        organizationId,
        branchId: branchId ?? null,
        enrollmentId,
        method: PaymentMethod.MPESA_STK,
        amountKes,
        unallocatedKes: '0.00',
        status: PaymentStatus.COMPLETED,
        mpesaTransactionId,
        externalReference: mpesaReceiptNumber,
        receivedAt: new Date(),
      });

      // Allocate to oldest unpaid installments first
      let remaining = amountKes;
      const sorted = (enrollment.installments ?? [])
        .slice()
        .sort((a, b) => a.sequenceNo - b.sequenceNo);

      for (const installment of sorted) {
        if (compareKes(remaining, '0.00') <= 0) break;

        const alreadyPaid = installment.amountPaidKes;
        const due = installment.amountDueKes;
        const unpaid = subtractKes(due, alreadyPaid);

        if (compareKes(unpaid, '0.00') <= 0) continue;

        const apply = compareKes(remaining, unpaid) >= 0 ? unpaid : remaining;

        installment.amountPaidKes = addKes(alreadyPaid, apply);

        if (compareKes(installment.amountPaidKes, due) >= 0) {
          installment.status = InstallmentStatus.PAID;
        } else if (compareKes(installment.amountPaidKes, '0.00') > 0) {
          installment.status = InstallmentStatus.PARTIALLY_PAID;
        }

        await installmentRepo.save(installment);

        await allocationRepo.save({
          paymentId: payment.id,
          installmentId: installment.id,
          amountKes: apply,
        });

        remaining = subtractKes(remaining, apply);
      }

      if (compareKes(remaining, '0.00') > 0) {
        this.logger.warn({
          event: 'payment_overage',
          enrollment_id: enrollmentId,
          overage_kes: remaining,
        });
      }
      payment.unallocatedKes = remaining;
      await paymentRepo.save(payment);

      // Activate enrollment if threshold met
      const totalPaid = sorted.reduce(
        (sum, inst) => addKes(sum, inst.amountPaidKes),
        '0.00',
      );

      let threshold: string | null = null;
      if (course?.minimumDepositPercent) {
        const pct = Number(course.minimumDepositPercent);
        if (pct > 0) {
          threshold = (Number(enrollment.totalFeeKes) * (pct / 100)).toFixed(2);
        }
      }
      if (threshold === null) {
        // No minimum deposit — activate when first installment is fully paid
        const first = sorted[0];
        threshold = first?.amountDueKes ?? enrollment.totalFeeKes;
      }

      const activated = compareKes(totalPaid, threshold) >= 0;
      if (activated) {
        enrollment.status = EnrollmentStatus.ACTIVE;
        await enrollmentRepo.save(enrollment);
        await em.getRepository(Student).update(
          { id: enrollment.studentId, organizationId },
          { status: StudentStatus.ACTIVE },
        );
        this.logger.log({
          event: 'enrollment_activated',
          enrollment_id: enrollmentId,
          total_paid_kes: totalPaid,
        });
      }

      tx.resultCode = callback.resultCode;
      tx.resultDesc = callback.resultDesc;
      tx.rawCallback = callback.raw;
      tx.completedAt = callback.completedAt;
      tx.mpesaReceiptNumber = mpesaReceiptNumber;
      tx.status = MpesaTxStatus.SUCCESS;
      await txRepo.save(tx);

      return { paymentId: payment.id, enrollmentActivated: activated };
    });
  }

  async recordCompletedEnrollmentPayment(input: {
    organizationId: string;
    enrollmentId: string;
    branchId?: string | null;
    amountKes: string;
    method: PaymentMethod;
    externalReference?: string | null;
    notes?: string | null;
    recordedBy?: string | null;
    receivedAt?: Date;
  }): Promise<{ paymentId: string; enrollmentActivated: boolean }> {
    await this.validateEnrollmentForPayment({
      organizationId: input.organizationId,
      enrollmentId: input.enrollmentId,
      branchId: input.branchId ?? undefined,
      amountKes: input.amountKes,
    });

    return this.dataSource.transaction(async (em) => {
      const enrollmentRepo = em.getRepository(Enrollment);
      const installmentRepo = em.getRepository(Installment);
      const paymentRepo = em.getRepository(Payment);
      const allocationRepo = em.getRepository(PaymentAllocation);
      const courseRepo = em.getRepository(Course);

      const enrollment = await enrollmentRepo.findOne({
        where: { id: input.enrollmentId, organizationId: input.organizationId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!enrollment) throw new NotFoundException(`Enrollment ${input.enrollmentId} not found`);
      enrollment.installments = await installmentRepo.find({
        where: { enrollmentId: input.enrollmentId },
        order: { sequenceNo: 'ASC' },
      });

      const lockedOutstanding = this.calculateOutstanding(enrollment.installments);
      if (compareKes(input.amountKes, lockedOutstanding) > 0) {
        throw new BadRequestException(
          `Payment amount ${input.amountKes} exceeds outstanding balance ${lockedOutstanding}`,
        );
      }

      const payment = await paymentRepo.save({
        organizationId: input.organizationId,
        branchId: input.branchId ?? enrollment.branchId,
        enrollmentId: input.enrollmentId,
        method: input.method,
        amountKes: input.amountKes,
        status: PaymentStatus.COMPLETED,
        externalReference: input.externalReference ?? null,
        recordedBy: input.recordedBy ?? null,
        receivedAt: input.receivedAt ?? new Date(),
        notes: input.notes ?? null,
      });

      const sorted = (enrollment.installments ?? []).slice().sort((a, b) => a.sequenceNo - b.sequenceNo);
      let remaining = input.amountKes;
      for (const installment of sorted) {
        if (compareKes(remaining, '0.00') <= 0) break;
        const unpaid = subtractKes(installment.amountDueKes, installment.amountPaidKes);
        if (compareKes(unpaid, '0.00') <= 0) continue;
        const apply = compareKes(remaining, unpaid) >= 0 ? unpaid : remaining;
        installment.amountPaidKes = addKes(installment.amountPaidKes, apply);
        installment.status = compareKes(installment.amountPaidKes, installment.amountDueKes) >= 0
          ? InstallmentStatus.PAID
          : InstallmentStatus.PARTIALLY_PAID;
        await installmentRepo.save(installment);
        await allocationRepo.save({ paymentId: payment.id, installmentId: installment.id, amountKes: apply });
        remaining = subtractKes(remaining, apply);
      }

      const course = await courseRepo.findOne({ where: { id: enrollment.courseId } });
      const totalPaid = sorted.reduce((sum, inst) => addKes(sum, inst.amountPaidKes), '0.00');
      let threshold: string | null = null;
      if (course?.minimumDepositPercent) {
        const pct = Number(course.minimumDepositPercent);
        if (pct > 0) threshold = (Number(enrollment.totalFeeKes) * (pct / 100)).toFixed(2);
      }
      threshold ??= sorted[0]?.amountDueKes ?? enrollment.totalFeeKes;
      const activated = compareKes(totalPaid, threshold) >= 0;
      if (activated) {
        enrollment.status = EnrollmentStatus.ACTIVE;
        await enrollmentRepo.save(enrollment);
        await em.getRepository(Student).update(
          { id: enrollment.studentId, organizationId: input.organizationId },
          { status: StudentStatus.ACTIVE },
        );
      }

      return { paymentId: payment.id, enrollmentActivated: activated };
    });
  }

  calculateOutstanding(installments: Installment[]): string {
    return (installments ?? []).reduce((sum, inst) => {
      const unpaid = subtractKes(inst.amountDueKes, inst.amountPaidKes);
      return compareKes(unpaid, '0.00') > 0 ? addKes(sum, unpaid) : sum;
    }, '0.00');
  }

  async getEnrollmentStatus(enrollmentId: string, organizationId: string): Promise<EnrollmentStatus | null> {
    const enrollment = await this.dataSource.getRepository(Enrollment).findOne({
      where: { id: enrollmentId, organizationId },
      select: { id: true, status: true },
    });
    return enrollment?.status ?? null;
  }
}
