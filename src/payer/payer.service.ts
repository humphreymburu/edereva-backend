import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, In } from 'typeorm';
import { addKes, subtractKes } from '../common/money.util';
import { normalizeKenyanPhone } from '../common/phone.util';
import { Payment } from '../database/entities/finance.entities';
import { Enrollment, EnrollmentPayer, Payer } from '../database/entities/people.entities';
import { PaymentStatus } from '../database/enums';
import { issuePayerToken } from './payer-token.util';

@Injectable()
export class PayerService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  async login(organizationId: string, phone: string, studentNumber: string) {
    const normalizedPhone = normalizeKenyanPhone(phone);
    const payer = await this.dataSource.getRepository(Payer).findOne({
      where: { organizationId, phone: normalizedPhone },
    });
    if (!payer) throw new UnauthorizedException('Payer details were not found');

    const links = await this.linkedEnrollments(organizationId, payer.id);
    const allowed = links.some((link) => link.enrollment.student?.studentNumber === studentNumber);
    if (!allowed) throw new UnauthorizedException('Payer details do not match that student');

    const token = issuePayerToken(
      payer.id,
      organizationId,
      this.config.get<string>('PAYER_SESSION_SECRET', 'dev-payer-secret'),
    );
    return {
      token,
      payer: {
        id: payer.id,
        full_name: payer.fullName,
        phone: payer.phone,
      },
    };
  }

  async statement(organizationId: string, payerId: string) {
    const payer = await this.dataSource.getRepository(Payer).findOneBy({ id: payerId, organizationId });
    const links = await this.linkedEnrollments(organizationId, payerId);
    const enrollmentIds = links.map((link) => link.enrollmentId);
    const payments = enrollmentIds.length
      ? await this.dataSource.getRepository(Payment).find({
          where: { organizationId, enrollmentId: In(enrollmentIds), status: PaymentStatus.COMPLETED },
          order: { receivedAt: 'DESC' },
        })
      : [];
    const paymentsByEnrollment = new Map<string, Payment[]>();
    for (const payment of payments) {
      if (!payment.enrollmentId) continue;
      paymentsByEnrollment.set(payment.enrollmentId, [
        ...(paymentsByEnrollment.get(payment.enrollmentId) ?? []),
        payment,
      ]);
    }

    return {
      payer: {
        id: payer?.id ?? payerId,
        full_name: payer?.fullName ?? null,
        phone: payer?.phone ?? null,
      },
      enrollments: links.map((link) => {
        const enrollment = link.enrollment;
        const installments = (enrollment.installments ?? []).slice().sort((a, b) => a.sequenceNo - b.sequenceNo);
        const totalDue = installments.reduce((sum, item) => addKes(sum, item.amountDueKes), '0.00');
        const totalPaid = installments.reduce((sum, item) => addKes(sum, item.amountPaidKes), '0.00');
        const balance = subtractKes(totalDue, totalPaid);
        return {
          enrollment_id: enrollment.id,
          branch_id: enrollment.branchId,
          student_number: enrollment.student?.studentNumber,
          student_name: enrollment.student?.fullName,
          programme: enrollment.course?.name,
          relationship: link.relationship,
          status: enrollment.status,
          total_due_kes: totalDue,
          total_paid_kes: totalPaid,
          balance_kes: balance,
          installments: installments.map((item) => ({
            sequence_no: item.sequenceNo,
            due_date: item.dueDate,
            amount_due_kes: item.amountDueKes,
            amount_paid_kes: item.amountPaidKes,
            status: item.status,
          })),
          receipts: (paymentsByEnrollment.get(enrollment.id) ?? []).map((payment) => ({
            id: payment.id,
            amount_kes: payment.amountKes,
            method: payment.method,
            reference: payment.externalReference,
            received_at: payment.receivedAt,
          })),
        };
      }),
    };
  }

  private linkedEnrollments(organizationId: string, payerId: string): Promise<EnrollmentPayer[]> {
    return this.dataSource.getRepository(EnrollmentPayer).find({
      where: { payerId, enrollment: { organizationId } as Enrollment },
      relations: {
        enrollment: {
          student: true,
          course: true,
          installments: true,
        },
      },
    });
  }
}
