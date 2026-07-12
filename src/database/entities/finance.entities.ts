import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { MpesaTxStatus, PaymentMethod, PaymentStatus } from '../enums';
import { Branch, Organization } from './identity.entities';
import { Enrollment, Installment, Payer, Student } from './people.entities';
import { PublicApplication } from './public-intake.entities';

// schema.sql §11. mpesa_transactions is the single source of truth for
// Daraja idempotency: unique (org, idempotency_key) and unique
// checkout_request_id / mpesa_receipt_number block double-recorded callbacks.

@Entity('mpesa_provider_configs')
@Index(['organizationId'], { unique: true })
export class MpesaProviderConfig {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') organizationId: string;
  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' }) organization: Organization;
  @Column('text', { default: 'sandbox-stub' }) environment: string;
  @Column('text', { nullable: true }) shortcode: string | null;
  @Column('text', { nullable: true }) consumerKeyEncrypted: string | null;
  @Column('text', { nullable: true }) consumerSecretEncrypted: string | null;
  @Column('text', { nullable: true }) passkeyEncrypted: string | null;
  @Column('text', { nullable: true }) callbackUrl: string | null;
  @Column('boolean', { default: false }) isActive: boolean;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}

@Entity('debtor_reminders')
@Index(['organizationId', 'studentId', 'createdAt'])
export class DebtorReminder {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') organizationId: string;
  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' }) organization: Organization;
  @Column('uuid') studentId: string;
  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' }) student: Student;
  @Column('text') channel: string;
  @Column('text') status: string;
  @Column('text', { nullable: true }) providerReference: string | null;
  @Column('text', { nullable: true }) failureReason: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('mpesa_transactions')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'idempotencyKey'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['checkoutRequestId'], { unique: true, where: '"checkoutRequestId" IS NOT NULL' })
@Index(['mpesaReceiptNumber'], { unique: true, where: '"mpesaReceiptNumber" IS NOT NULL' })
export class MpesaTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid', { nullable: true })
  branchId: string | null;

  @Column('uuid', { nullable: true })
  publicApplicationId: string | null;

  @ManyToOne(() => PublicApplication, { nullable: true })
  @JoinColumn({ name: 'publicApplicationId' })
  publicApplication: PublicApplication | null;

  @Column('uuid', { nullable: true })
  enrollmentId: string | null;

  @ManyToOne(() => Enrollment, { nullable: true })
  @JoinColumn({ name: 'enrollmentId' })
  enrollment: Enrollment | null;

  @Column('text', { nullable: true })
  merchantRequestId: string | null;

  @Column('text', { nullable: true })
  checkoutRequestId: string | null;

  @Column('text')
  idempotencyKey: string;

  @Column('text')
  phone: string;

  @Column('numeric', { precision: 12, scale: 2 })
  amountKes: string;

  @Column('text', { nullable: true })
  accountReference: string | null;

  @Column('text', { nullable: true })
  mpesaReceiptNumber: string | null;

  @Column('enum', { enum: MpesaTxStatus, enumName: 'mpesa_tx_status', default: MpesaTxStatus.INITIATED })
  status: MpesaTxStatus;

  @Column('integer', { nullable: true })
  resultCode: number | null;

  @Column('text', { nullable: true })
  resultDesc: string | null;

  @Column('jsonb', { nullable: true })
  rawCallback: unknown;

  @CreateDateColumn({ type: 'timestamptz', name: 'initiatedAt' })
  initiatedAt: Date;

  @Column('timestamptz', { nullable: true })
  completedAt: Date | null;
}

@Entity('payments')
@Index(['organizationId', 'id'])
@Index(['enrollmentId'])
@Index(['publicApplicationId'])
@Index(['organizationId', 'receivedAt'])
@Index(['organizationId', 'status'])
@Index(['mpesaTransactionId'], { unique: true, where: '"mpesaTransactionId" IS NOT NULL' })
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid', { nullable: true })
  branchId: string | null;

  @ManyToOne(() => Branch, { nullable: true })
  @JoinColumn({ name: 'branchId' })
  branch: Branch | null;

  @Column('uuid', { nullable: true })
  publicApplicationId: string | null;

  @Column('uuid', { nullable: true })
  enrollmentId: string | null;

  @ManyToOne(() => Enrollment, { nullable: true })
  @JoinColumn({ name: 'enrollmentId' })
  enrollment: Enrollment | null;

  @Column('uuid', { nullable: true })
  payerId: string | null;

  @ManyToOne(() => Payer, { nullable: true })
  @JoinColumn({ name: 'payerId' })
  payer: Payer | null;

  @Column('enum', { enum: PaymentMethod, enumName: 'payment_method' })
  method: PaymentMethod;

  @Column('numeric', { precision: 12, scale: 2 })
  amountKes: string;

  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  unallocatedKes: string;

  @Column('char', { length: 3, default: 'KES' })
  currency: string;

  @Column('enum', { enum: PaymentStatus, enumName: 'payment_status', default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @Column('text', { nullable: true })
  externalReference: string | null;

  @Column('uuid', { nullable: true })
  mpesaTransactionId: string | null;

  @ManyToOne(() => MpesaTransaction, { nullable: true })
  @JoinColumn({ name: 'mpesaTransactionId' })
  mpesaTransaction: MpesaTransaction | null;

  @Column('uuid', { nullable: true })
  recordedBy: string | null;

  @Column('timestamptz', { default: () => 'now()' })
  receivedAt: Date;

  @Column('text', { nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

// Apply one payment across one or more installments (partial payments allowed).
@Entity('payment_allocations')
@Index(['paymentId', 'installmentId'], { unique: true })
export class PaymentAllocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  paymentId: string;

  @ManyToOne(() => Payment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'paymentId' })
  payment: Payment;

  @Column('uuid')
  installmentId: string;

  @ManyToOne(() => Installment)
  @JoinColumn({ name: 'installmentId' })
  installment: Installment;

  @Column('numeric', { precision: 12, scale: 2 })
  amountKes: string;
}

@Entity('expense_categories')
export class ExpenseCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid', { nullable: true })
  organizationId: string | null;

  @Column('text')
  name: string;

  @Column('boolean', { default: false })
  isSystem: boolean;
}

@Entity('expenses')
@Index(['organizationId', 'incurredOn'])
@Index(['organizationId', 'id'])
@Index(['branchId', 'incurredOn'])
export class Expense {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid', { nullable: true })
  branchId: string | null;

  @ManyToOne(() => Branch, { nullable: true })
  @JoinColumn({ name: 'branchId' })
  branch: Branch | null;

  @Column('uuid', { nullable: true })
  categoryId: string | null;

  @ManyToOne(() => ExpenseCategory, { nullable: true })
  @JoinColumn({ name: 'categoryId' })
  category: ExpenseCategory | null;

  @Column('uuid', { nullable: true })
  vehicleId: string | null;

  @Column('uuid', { nullable: true })
  instructorId: string | null;

  @Column('numeric', { precision: 12, scale: 2 })
  amountKes: string;

  @Column('date', { default: () => 'CURRENT_DATE' })
  incurredOn: string;

  @Column('enum', { enum: PaymentMethod, enumName: 'payment_method', nullable: true })
  method: PaymentMethod | null;

  @Column('text', { nullable: true })
  description: string | null;

  @Column('text', { nullable: true })
  receiptUrl: string | null;

  @Column('uuid', { nullable: true })
  recordedBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
