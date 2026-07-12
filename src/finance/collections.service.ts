import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { compareKes, subtractKes } from '../common/money.util';
import { OrgContextService } from '../common/org-context.service';
import { Student } from '../database/entities/people.entities';
import { PaymentMethod } from '../database/enums';
import { DebtorReminder } from '../database/entities/finance.entities';
import { SMS_GATEWAY, SmsGateway } from '../notifications/sms.gateway';
import { FinanceAggregatesRepository, PaymentsRepository } from './finance.repositories';
import { PaymentsProcessingService } from './payments-processing.service';

// Director rollups (REQ-FIN-003/005 slice): totals come straight from grouped
// SQL sums — the UI never adds money on device (mock.js COLLECTIONS contract).
// Day boundaries use Africa/Nairobi wall-clock: payments are Kenyan-shop-day
// facts, not server-timezone facts.

const NAIROBI_OFFSET_MS = 3 * 3_600_000; // EAT is UTC+3, no DST

function nairobiDayStart(daysAgo = 0): Date {
  const nowEat = new Date(Date.now() + NAIROBI_OFFSET_MS);
  const dayStartEat = Date.UTC(
    nowEat.getUTCFullYear(),
    nowEat.getUTCMonth(),
    nowEat.getUTCDate() - daysAgo,
  );
  return new Date(dayStartEat - NAIROBI_OFFSET_MS);
}

function nairobiMonthStart(): Date {
  const nowEat = new Date(Date.now() + NAIROBI_OFFSET_MS);
  return new Date(Date.UTC(nowEat.getUTCFullYear(), nowEat.getUTCMonth(), 1) - NAIROBI_OFFSET_MS);
}

@Injectable()
export class CollectionsService {
  private readonly logger = new Logger(CollectionsService.name);

  constructor(
    private readonly orgContext: OrgContextService,
    private readonly paymentsRepo: PaymentsRepository,
    private readonly aggregatesRepo: FinanceAggregatesRepository,
    private readonly dataSource: DataSource,
    private readonly paymentsProcessing: PaymentsProcessingService,
    @Inject(SMS_GATEWAY) private readonly sms: SmsGateway,
  ) {}

  async summary() {
    const organizationId = this.orgContext.requireOrgId();
    const todayStart = nairobiDayStart(0);
    const yesterdayStart = nairobiDayStart(1);
    const monthStart = nairobiMonthStart();

    const [
      todayTotal,
      yesterdayTotal,
      mtdTotal,
      byBranchToday,
      byBranchYesterday,
      byBranchMtd,
      expenseByBranch,
      branches,
      newEnrolmentsYesterday,
    ] = await Promise.all([
      this.paymentsRepo.sumCompleted(organizationId, todayStart),
      this.paymentsRepo.sumCompleted(organizationId, yesterdayStart, todayStart),
      this.paymentsRepo.sumCompleted(organizationId, monthStart),
      this.paymentsRepo.sumCompletedByBranch(organizationId, todayStart),
      this.paymentsRepo.sumCompletedByBranch(organizationId, yesterdayStart, todayStart),
      this.paymentsRepo.sumCompletedByBranch(organizationId, monthStart),
      this.aggregatesRepo.sumExpensesByBranchSince(
        organizationId,
        monthStart.toISOString().slice(0, 10),
      ),
      this.aggregatesRepo.findActiveBranches(organizationId),
      this.aggregatesRepo.countEnrollmentsCreatedBetween(
        organizationId,
        yesterdayStart,
        todayStart,
      ),
    ]);

    return {
      today_total_kes: todayTotal,
      yesterday_total_kes: yesterdayTotal,
      month_to_date_kes: mtdTotal,
      by_branch: branches.map((b) => {
        const today = byBranchToday.get(b.id) ?? '0.00';
        const yesterday = byBranchYesterday.get(b.id) ?? '0.00';
        return {
          branch_id: b.id,
          name: b.name,
          today_kes: today,
          mtd_kes: byBranchMtd.get(b.id) ?? '0.00',
          expenses_mtd_kes: expenseByBranch.get(b.id) ?? '0.00',
          trend: this.trend(today, yesterday),
        };
      }),
      new_enrolments_yesterday: newEnrolmentsYesterday,
    };
  }

  async sendDebtorReminder(studentId: string): Promise<{ success: boolean; message: string }> {
    const organizationId = this.orgContext.requireOrgId();
    const student = await this.dataSource.getRepository(Student).findOneBy({ id: studentId, organizationId });
    if (!student) {
      throw new NotFoundException(`Student ${studentId} not found`);
    }
    const reminderRepo = this.dataSource.getRepository(DebtorReminder);
    const reminder = await reminderRepo.save(reminderRepo.create({
      organizationId,
      studentId,
      channel: 'sms',
      status: 'sending',
      providerReference: null,
      failureReason: null,
    }));
    try {
      const delivered = await this.sms.send({
        to: student.phone,
        message: `Hello ${student.fullName}, this is a reminder that your driving school account has an outstanding balance. Please contact the school for your current statement.`,
      });
      reminder.status = 'sent';
      reminder.providerReference = delivered.reference;
      await reminderRepo.save(reminder);
      this.logger.log({ event: 'debtor_reminder_sent', student_id: studentId, organization_id: organizationId });
      return { success: true, message: 'Reminder sent to student' };
    } catch (error) {
      reminder.status = 'failed';
      reminder.failureReason = (error as Error).message;
      await reminderRepo.save(reminder);
      throw error;
    }
  }

  async recordManualPayment(input: {
    enrollmentId: string;
    branchId?: string | null;
    amountKes: string;
    method: PaymentMethod;
    externalReference?: string | null;
    notes?: string | null;
    recordedBy?: string | null;
  }): Promise<{ id: string; enrollment_status: string; success: boolean }> {
    const organizationId = this.orgContext.requireOrgId();
    const result = await this.paymentsProcessing.recordCompletedEnrollmentPayment({
      organizationId,
      enrollmentId: input.enrollmentId,
      branchId: input.branchId ?? null,
      amountKes: input.amountKes,
      method: input.method,
      externalReference: input.externalReference ?? null,
      notes: input.notes ?? null,
      recordedBy: input.recordedBy ?? null,
    });
    const enrollmentStatus = await this.paymentsProcessing.getEnrollmentStatus(input.enrollmentId, organizationId);
    return {
      id: result.paymentId,
      enrollment_status: enrollmentStatus ?? 'unknown',
      success: true,
    };
  }

  private trend(today: string, yesterday: string): 'up' | 'down' | 'flat' {
    const cmp = compareKes(today, yesterday);
    if (cmp === 0) return 'flat';
    // Within 5% of yesterday counts as flat, matching the director's mental model.
    const diff = cmp > 0 ? subtractKes(today, yesterday) : subtractKes(yesterday, today);
    if (compareKes(yesterday, '0.00') > 0) {
      const pct = (Number(diff) / Number(yesterday)) * 100; // display heuristic only
      if (pct < 5) return 'flat';
    }
    return cmp > 0 ? 'up' : 'down';
  }
}
