import {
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
  CorporateDriverStatus,
  PublicApplicantKind,
  PublicEmailStatus,
  PublicEnquiryStatus,
  PublicProductType,
  PublicRecordStatus,
} from '../enums';
import { Course, DrivingCategory, DrivingStage, ProductCategory, StudyMode } from './catalog.entities';
import { Branch, Organization } from './identity.entities';

// schema.sql §8 — the public applicant journey documented in
// docs/public-applicant-frontend-tasks.md, including the corporate driver
// batches (corporate_driver_uploads / corporate_application_drivers).

@Entity('public_enquiries')
@Index(['organizationId', 'status', 'createdAt'])
@Index(['organizationId', 'phone'])
@Index(['organizationId', 'enquiryNumber'])
@Index(['organizationId', 'id'])
export class PublicEnquiry {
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
  productCategoryId: string | null;

  @ManyToOne(() => ProductCategory, { nullable: true })
  @JoinColumn({ name: 'productCategoryId' })
  productCategory: ProductCategory | null;

  @Column('enum', { enum: PublicProductType, enumName: 'public_product_type', nullable: true })
  productType: PublicProductType | null;

  // ERP/NAV returned reference.
  @Column('text', { nullable: true })
  enquiryNumber: string | null;

  @Column('text', { nullable: true })
  source: string | null;

  @Column('text', { nullable: true })
  campaign: string | null;

  @Column('text', { nullable: true })
  referralCode: string | null;

  @Column('text', { nullable: true })
  landingUrl: string | null;

  @Column('uuid', { nullable: true })
  branchPrefillId: string | null;

  @Column('text')
  fullName: string;

  @Column('text')
  email: string;

  @Column('text')
  phone: string;

  @Column('text')
  location: string;

  @Column('text')
  queryText: string;

  @Column('enum', {
    enum: PublicEnquiryStatus,
    enumName: 'public_enquiry_status',
    default: PublicEnquiryStatus.SUBMITTED,
  })
  status: PublicEnquiryStatus;

  @Column('text', { nullable: true })
  erpReference: string | null;

  @Column('jsonb', { nullable: true })
  erpPayload: unknown;

  @Column('jsonb', { nullable: true })
  erpResponse: unknown;

  @Column('enum', {
    enum: PublicEmailStatus,
    enumName: 'public_email_status',
    default: PublicEmailStatus.QUEUED,
  })
  emailStatus: PublicEmailStatus;

  @Column('timestamptz', { nullable: true })
  emailSentAt: Date | null;

  @Column('uuid', { nullable: true })
  relatedLeadId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('public_applications')
@Index(['organizationId', 'status', 'createdAt'])
@Index(['organizationId', 'productType', 'applicantKind'])
@Index(['organizationId', 'phone'])
@Index(['organizationId', 'applicationNumber'])
@Index(['organizationId', 'id'])
export class PublicApplication {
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

  @Column('enum', { enum: PublicProductType, enumName: 'public_product_type' })
  productType: PublicProductType;

  @Column('enum', {
    enum: PublicApplicantKind,
    enumName: 'public_applicant_kind',
    default: PublicApplicantKind.INDIVIDUAL,
  })
  applicantKind: PublicApplicantKind;

  @Column('uuid', { nullable: true })
  productCategoryId: string | null;

  @Column('uuid', { nullable: true })
  drivingCategoryId: string | null;

  @ManyToOne(() => DrivingCategory, { nullable: true })
  @JoinColumn({ name: 'drivingCategoryId' })
  drivingCategory: DrivingCategory | null;

  @Column('uuid', { nullable: true })
  drivingStageId: string | null;

  @ManyToOne(() => DrivingStage, { nullable: true })
  @JoinColumn({ name: 'drivingStageId' })
  drivingStage: DrivingStage | null;

  @Column('uuid', { nullable: true })
  studyModeId: string | null;

  @ManyToOne(() => StudyMode, { nullable: true })
  @JoinColumn({ name: 'studyModeId' })
  studyMode: StudyMode | null;

  @Column('uuid', { nullable: true })
  courseId: string | null;

  @ManyToOne(() => Course, { nullable: true })
  @JoinColumn({ name: 'courseId' })
  course: Course | null;

  // ERP/NAV returned application number.
  @Column('text', { nullable: true })
  applicationNumber: string | null;

  @Column('text', { nullable: true })
  externalReference: string | null;

  @Column('text', { nullable: true })
  source: string | null;

  @Column('text', { nullable: true })
  campaign: string | null;

  @Column('text', { nullable: true })
  referralCode: string | null;

  @Column('text', { nullable: true })
  landingUrl: string | null;

  @Column('uuid', { nullable: true })
  branchPrefillId: string | null;

  @Column('enum', {
    enum: PublicRecordStatus,
    enumName: 'public_record_status',
    default: PublicRecordStatus.DRAFT,
  })
  status: PublicRecordStatus;

  @Column('text', { nullable: true })
  fullName: string | null;

  @Column('text', { nullable: true })
  surname: string | null;

  @Column('text', { nullable: true })
  otherNames: string | null;

  @Column('text', { nullable: true })
  nationalId: string | null;

  @Column('text', { nullable: true })
  passportNo: string | null;

  @Column('text', { nullable: true })
  kraPin: string | null;

  @Column('text', { nullable: true })
  gender: string | null;

  @Column('date', { nullable: true })
  dateOfBirth: string | null;

  @Column('text', { nullable: true })
  nationality: string | null;

  @Column('text', { nullable: true })
  county: string | null;

  @Column('text', { nullable: true })
  email: string | null;

  @Column('text', { nullable: true })
  phone: string | null;

  // Always 254XXXXXXXXX when present (service-normalized; schema CHECK).
  @Column('text', { nullable: true })
  normalizedPaymentPhone: string | null;

  @Column('text', { nullable: true })
  currentStage: string | null;

  @Column('integer', { nullable: true })
  yearsOfExperience: number | null;

  @Column('boolean', { nullable: true })
  previousDriving: boolean | null;

  @Column('text', { nullable: true })
  previousDrivingDescription: string | null;

  @Column('boolean', { nullable: true })
  impaired: boolean | null;

  @Column('text', { nullable: true })
  disabilityDescription: string | null;

  @Column('text', { nullable: true })
  addressBox: string | null;

  @Column('text', { nullable: true })
  addressCode: string | null;

  @Column('text', { nullable: true })
  addressTown: string | null;

  @Column('text', { nullable: true })
  companyName: string | null;

  @Column('numeric', { precision: 12, scale: 2, nullable: true })
  feeKes: string | null;

  @Column('numeric', { precision: 12, scale: 2, nullable: true })
  minimumRequiredKes: string | null;

  @Column('numeric', { precision: 12, scale: 2, nullable: true })
  amountRequestedKes: string | null;

  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  amountPaidKes: string;

  @Column('jsonb', { nullable: true })
  erpPayload: unknown;

  @Column('jsonb', { nullable: true })
  erpResponse: unknown;

  @Column('enum', {
    enum: PublicEmailStatus,
    enumName: 'public_email_status',
    default: PublicEmailStatus.NOT_REQUIRED,
  })
  emailStatus: PublicEmailStatus;

  @Column('timestamptz', { nullable: true })
  emailSentAt: Date | null;

  @Column('uuid', { nullable: true })
  relatedLeadId: string | null;

  @Column('uuid', { nullable: true })
  convertedStudentId: string | null;

  @Column('uuid', { nullable: true })
  convertedEnrollmentId: string | null;

  @Column('uuid', { nullable: true })
  assignedTo: string | null;

  @Column('text', { nullable: true })
  adminNotes: string | null;

  @Column('timestamptz', { nullable: true })
  assignedAt: Date | null;

  @Column('timestamptz', { nullable: true })
  submittedAt: Date | null;

  @OneToMany(() => PublicApplicationContact, (c) => c.publicApplication)
  contacts: PublicApplicationContact[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

// One CSV upload for a corporate refresher/assessment application (R56/R61).
// The CSV itself is parsed client-side; rows arrive structured and are
// persisted with per-row validation state.
@Entity('corporate_driver_uploads')
@Index(['publicApplicationId', 'uploadedAt'])
export class CorporateDriverUpload {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  publicApplicationId: string;

  @ManyToOne(() => PublicApplication, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'publicApplicationId' })
  publicApplication: PublicApplication;

  @Column('text', { nullable: true })
  originalFilename: string | null;

  @Column('integer', { default: 0 })
  totalRows: number;

  @Column('integer', { default: 0 })
  validRows: number;

  @Column('integer', { default: 0 })
  invalidRows: number;

  @CreateDateColumn({ type: 'timestamptz' })
  uploadedAt: Date;

  @OneToMany(() => CorporateApplicationDriver, (d) => d.upload)
  drivers: CorporateApplicationDriver[];
}

// One driver row from a corporate CSV (legacy CSV column order: name, phone,
// email, branch, category, classes — R56).
@Entity('corporate_application_drivers')
@Index(['uploadId', 'rowNumber'], { unique: true })
@Index(['publicApplicationId', 'status'])
export class CorporateApplicationDriver {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  uploadId: string;

  @ManyToOne(() => CorporateDriverUpload, (u) => u.drivers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'uploadId' })
  upload: CorporateDriverUpload;

  @Column('uuid')
  publicApplicationId: string;

  @ManyToOne(() => PublicApplication, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'publicApplicationId' })
  publicApplication: PublicApplication;

  @Column('integer')
  rowNumber: number;

  @Column('text', { nullable: true })
  studentName: string | null;

  @Column('text', { nullable: true })
  phone: string | null;

  @Column('text', { nullable: true })
  email: string | null;

  @Column('text', { nullable: true })
  branchCode: string | null;

  @Column('text', { nullable: true })
  drivingCategoryCode: string | null;

  @Column('text', { nullable: true })
  classes: string | null;

  @Column('enum', {
    enum: CorporateDriverStatus,
    enumName: 'corporate_driver_status',
    default: CorporateDriverStatus.PARSED,
  })
  status: CorporateDriverStatus;

  @Column('jsonb', { default: () => `'[]'::jsonb` })
  validationErrors: string[];

  @Column('text', { nullable: true })
  erpReference: string | null;

  @Column('jsonb', { nullable: true })
  erpResponse: unknown;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('public_application_contacts')
@Index(['publicApplicationId', 'sequenceNo'], { unique: true })
export class PublicApplicationContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  publicApplicationId: string;

  @ManyToOne(() => PublicApplication, (a) => a.contacts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'publicApplicationId' })
  publicApplication: PublicApplication;

  // schema CHECK: sequence_no IN (1, 2) — exactly two referee contacts.
  @Column('integer')
  sequenceNo: number;

  @Column('text')
  fullName: string;

  @Column('text')
  relationship: string;

  @Column('text')
  phone: string;

  @Column('text', { nullable: true })
  email: string | null;

  @Column('text')
  town: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
