import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Expense, MpesaTransaction, Payment } from '../database/entities/finance.entities';
import { Branch } from '../database/entities/identity.entities';
import { Enrollment } from '../database/entities/people.entities';
import { PaymentStatus } from '../database/enums';

@Injectable()
export class MpesaTransactionsRepository {
  constructor(
    @InjectRepository(MpesaTransaction)
    private readonly txRepo: Repository<MpesaTransaction>,
  ) {}

  findByCheckoutRequestId(checkoutRequestId: string): Promise<MpesaTransaction | null> {
    return this.txRepo.findOne({ where: { checkoutRequestId } });
  }

  findByCheckoutRequestIdForOrg(
    checkoutRequestId: string,
    organizationId: string,
  ): Promise<MpesaTransaction | null> {
    return this.txRepo.findOne({ where: { checkoutRequestId, organizationId } });
  }

  saveNew(data: Partial<MpesaTransaction>): Promise<MpesaTransaction> {
    return this.txRepo.save(this.txRepo.create(data));
  }

  save(tx: MpesaTransaction): Promise<MpesaTransaction> {
    return this.txRepo.save(tx);
  }
}

@Injectable()
export class PaymentsRepository {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
  ) {}

  saveNew(data: Partial<Payment>): Promise<Payment> {
    return this.paymentRepo.save(this.paymentRepo.create(data));
  }

  async sumCompleted(organizationId: string, from: Date, to?: Date): Promise<string> {
    const qb = this.paymentRepo
      .createQueryBuilder('p')
      .select('COALESCE(SUM(p.amountKes), 0)::text', 'total')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.status = :status', { status: PaymentStatus.COMPLETED })
      .andWhere('p.receivedAt >= :from', { from });
    if (to) qb.andWhere('p.receivedAt < :to', { to });
    const row = await qb.getRawOne<{ total: string }>();
    return row?.total ?? '0.00';
  }

  async sumCompletedByBranch(
    organizationId: string,
    from: Date,
    to?: Date,
  ): Promise<Map<string, string>> {
    const qb = this.paymentRepo
      .createQueryBuilder('p')
      .select('p.branchId', 'branch_id')
      .addSelect('COALESCE(SUM(p.amountKes), 0)::text', 'total')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.status = :status', { status: PaymentStatus.COMPLETED })
      .andWhere('p.receivedAt >= :from', { from })
      .groupBy('p.branchId');
    if (to) qb.andWhere('p.receivedAt < :to', { to });
    const rows = await qb.getRawMany<{ branch_id: string; total: string }>();
    return new Map(rows.map((r) => [r.branch_id, r.total]));
  }
}

@Injectable()
export class FinanceAggregatesRepository {
  constructor(
    @InjectRepository(Expense) private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(Branch) private readonly branchRepo: Repository<Branch>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
  ) {}

  async sumExpensesByBranchSince(
    organizationId: string,
    fromDate: string,
  ): Promise<Map<string, string>> {
    const rows = await this.expenseRepo
      .createQueryBuilder('e')
      .select('e.branchId', 'branch_id')
      .addSelect('COALESCE(SUM(e.amountKes), 0)::text', 'total')
      .where('e.organizationId = :organizationId', { organizationId })
      .andWhere('e.incurredOn >= :fromDate', { fromDate })
      .groupBy('e.branchId')
      .getRawMany<{ branch_id: string; total: string }>();
    return new Map(rows.map((r) => [r.branch_id, r.total]));
  }

  findActiveBranches(organizationId: string): Promise<Branch[]> {
    return this.branchRepo.find({
      where: { organizationId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  countEnrollmentsCreatedBetween(organizationId: string, from: Date, to: Date): Promise<number> {
    return this.enrollmentRepo
      .createQueryBuilder('en')
      .where('en.organizationId = :organizationId', { organizationId })
      .andWhere('en.createdAt >= :from AND en.createdAt < :to', { from, to })
      .getCount();
  }
}
