import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  EnrollmentStatus,
  InstallmentStatus,
  LeadChannel,
  LeadStatus,
  PayerRelationship,
  StudentStatus,
  VehicleStatus,
} from '../enums';
import { Course } from './catalog.entities';
import { Branch, Organization, StaffUser } from './identity.entities';

// schema.sql §5 (instructors, vehicles), §7 (students, leads), §10
// (enrollments, payers, installments).

@Entity('instructors')
@Index(['organizationId'])
@Index(['organizationId', 'id'])
@Index(['organizationId', 'createdAt'])
@Index(['organizationId', 'staffUserId'], {
  unique: true,
  where: '"staffUserId" IS NOT NULL AND "deletedAt" IS NULL',
})
export class Instructor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid', { nullable: true })
  primaryBranchId: string | null;

  @ManyToOne(() => Branch, { nullable: true })
  @JoinColumn({ name: 'primaryBranchId' })
  primaryBranch: Branch | null;

  @Column('uuid', { nullable: true })
  staffUserId: string | null;

  @ManyToOne(() => StaffUser, { nullable: true })
  @JoinColumn({ name: 'staffUserId' })
  staffUser: StaffUser | null;

  @Column('text')
  fullName: string;

  // WhatsApp number — the only UI instructors use (PRD §5).
  @Column('text')
  phone: string;

  @Column('text', { nullable: true })
  nationalId: string | null;

  @Column('text', { nullable: true })
  email: string | null;

  @Column('text', { nullable: true })
  ntsaBadgeNumber: string | null;

  // Drives the scheduling hard-block (REQ-NTSA-003).
  @Column('date', { nullable: true })
  ntsaBadgeExpiry: string | null;

  @Column('date', { nullable: true })
  hireDate: string | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('instructor_commission_approvals')
@Index(['organizationId', 'instructorId', 'period'], { unique: true })
@Index(['organizationId', 'period'])
export class InstructorCommissionApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid')
  instructorId: string;

  @ManyToOne(() => Instructor, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'instructorId' })
  instructor: Instructor;

  @Column('char', { length: 7 })
  period: string;

  @Column('numeric', { precision: 14, scale: 2, default: 0 })
  revenueSnapshotKes: string;

  @Column('uuid')
  approvedBy: string;

  @ManyToOne(() => StaffUser, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'approvedBy' })
  approver: StaffUser;

  @CreateDateColumn({ type: 'timestamptz' })
  approvedAt: Date;
}

@Entity('vehicles')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'registrationNumber'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'createdAt'])
export class Vehicle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid', { nullable: true })
  primaryBranchId: string | null;

  @Column('text')
  registrationNumber: string;

  @Column('text', { nullable: true })
  make: string | null;

  @Column('text', { nullable: true })
  model: string | null;

  @Column('smallint', { nullable: true })
  year: number | null;

  @Column('text', { nullable: true })
  transmission: string | null;

  @Column('text', { nullable: true })
  ntsaClass: string | null;

  @Column('enum', { enum: VehicleStatus, enumName: 'vehicle_status', default: VehicleStatus.ACTIVE })
  status: VehicleStatus;

  @Column('date', { nullable: true })
  acquisitionDate: string | null;

  @Column('numeric', { precision: 14, scale: 2, nullable: true })
  acquisitionCost: string | null;

  @Column('numeric', { precision: 12, scale: 1, default: 0 })
  currentOdometerKm: string;

  // Inspection sticker — scheduling hard-block (REQ-NTSA-003).
  @Column('date', { nullable: true })
  inspectionExpiry: string | null;

  @Column('date', { nullable: true })
  insuranceExpiry: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('students')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'phone'])
@Index(['organizationId', 'registrationRequestId'], { unique: true, where: '"registrationRequestId" IS NOT NULL' })
@Index(['organizationId', 'studentNumber'], {
  unique: true,
  where: '"studentNumber" IS NOT NULL',
})
@Index(['organizationId', 'status'])
@Index(['organizationId', 'createdAt'])
export class Student {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid', { nullable: true })
  registrationRequestId: string | null;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid', { nullable: true })
  primaryBranchId: string | null;

  @ManyToOne(() => Branch, { nullable: true })
  @JoinColumn({ name: 'primaryBranchId' })
  primaryBranch: Branch | null;

  // Human-facing portal login identifier (R63) — assigned at registration.
  @Column('text', { nullable: true })
  studentNumber: string | null;

  @Column('text')
  fullName: string;

  @Column('text', { nullable: true })
  nationalId: string | null;

  @Column('text', { nullable: true })
  kraPin: string | null;

  @Column('text')
  phone: string;

  @Column('text', { nullable: true })
  email: string | null;

  @Column('date', { nullable: true })
  dateOfBirth: string | null;

  @Column('text', { nullable: true })
  gender: string | null;

  @Column('text', { nullable: true })
  emergencyName: string | null;

  @Column('text', { nullable: true })
  emergencyPhone: string | null;

  @Column('enum', { enum: StudentStatus, enumName: 'student_status', default: StudentStatus.PROSPECT })
  status: StudentStatus;

  @Column('uuid', { nullable: true })
  convertedFromLeadId: string | null;

  // PWA student login (REQ-EXP-001). Hash only — never the PIN itself.
  @Column('text', { nullable: true })
  portalPinHash: string | null;

  @OneToMany(() => Enrollment, (e) => e.student)
  enrollments: Enrollment[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('leads')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'createdAt'])
export class Lead {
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
  campaignId: string | null;

  @Column('text', { nullable: true })
  fullName: string | null;

  @Column('text')
  phone: string;

  @Column('enum', { enum: LeadChannel, enumName: 'lead_channel', default: LeadChannel.WHATSAPP })
  channel: LeadChannel;

  @Column('text', { nullable: true })
  sourceDetail: string | null;

  @Column('uuid', { nullable: true })
  courseInterestId: string | null;

  @Column('enum', { enum: LeadStatus, enumName: 'lead_status', default: LeadStatus.NEW })
  status: LeadStatus;

  @Column('uuid', { nullable: true })
  assignedTo: string | null;

  // Kenya DPA consent — no marketing messages without it.
  @Column('boolean', { default: false })
  consentMarketing: boolean;

  @Column('timestamptz', { nullable: true })
  lastContactedAt: Date | null;

  @Column('uuid', { nullable: true })
  convertedStudentId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('enrollments')
@Index(['organizationId'])
@Index(['organizationId', 'id'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'createdAt'])
@Index(['studentId'])
export class Enrollment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid')
  branchId: string;

  @ManyToOne(() => Branch)
  @JoinColumn({ name: 'branchId' })
  branch: Branch;

  @Column('uuid')
  studentId: string;

  @ManyToOne(() => Student, (s) => s.enrollments)
  @JoinColumn({ name: 'studentId' })
  student: Student;

  @Column('uuid')
  courseId: string;

  @ManyToOne(() => Course)
  @JoinColumn({ name: 'courseId' })
  course: Course;

  @Column('uuid', { nullable: true })
  primaryInstructorId: string | null;

  @Column('date', { default: () => 'CURRENT_DATE' })
  enrolledOn: string;

  @Column('numeric', { precision: 12, scale: 2 })
  totalFeeKes: string;

  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  discountKes: string;

  @Column('enum', {
    enum: EnrollmentStatus,
    enumName: 'enrollment_status',
    default: EnrollmentStatus.PENDING_PAYMENT,
  })
  status: EnrollmentStatus;

  @Column('date', { nullable: true })
  expectedCompletion: string | null;

  @OneToMany(() => EnrollmentPayer, (ep) => ep.enrollment)
  enrollmentPayers: EnrollmentPayer[];

  @OneToMany(() => Installment, (i) => i.enrollment)
  installments: Installment[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('payers')
@Index(['organizationId', 'phone'], { unique: true, where: '"phone" IS NOT NULL' })
@Index(['organizationId', 'id'])
export class Payer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text')
  fullName: string;

  // M-Pesa number used to pay; unique per org when present (schema §10).
  @Column('text', { nullable: true })
  phone: string | null;

  @Column('text', { nullable: true })
  nationalId: string | null;

  @Column('boolean', { default: false })
  isCorporate: boolean;

  @Column('text', { nullable: true })
  kraPin: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

// Junction: several payers (mother/father/sponsor) fund ONE enrollment balance.
@Entity('enrollment_payers')
@Index(['enrollmentId', 'payerId'], { unique: true })
export class EnrollmentPayer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  enrollmentId: string;

  @ManyToOne(() => Enrollment, (e) => e.enrollmentPayers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'enrollmentId' })
  enrollment: Enrollment;

  @Column('uuid')
  payerId: string;

  @ManyToOne(() => Payer)
  @JoinColumn({ name: 'payerId' })
  payer: Payer;

  @Column('enum', {
    enum: PayerRelationship,
    enumName: 'payer_relationship',
    default: PayerRelationship.OTHER,
  })
  relationship: PayerRelationship;

  @Column('numeric', { precision: 12, scale: 2, nullable: true })
  expectedKes: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('installments')
@Index(['enrollmentId', 'sequenceNo'], { unique: true })
@Check(`"amountPaidKes" >= 0 AND "amountPaidKes" <= "amountDueKes"`)
export class Installment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  enrollmentId: string;

  @ManyToOne(() => Enrollment, (e) => e.installments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'enrollmentId' })
  enrollment: Enrollment;

  @Column('integer')
  sequenceNo: number;

  @Column('date')
  dueDate: string;

  @Column('numeric', { precision: 12, scale: 2 })
  amountDueKes: string;

  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  amountPaidKes: string;

  @Column('enum', {
    enum: InstallmentStatus,
    enumName: 'installment_status',
    default: InstallmentStatus.SCHEDULED,
  })
  status: InstallmentStatus;
}
