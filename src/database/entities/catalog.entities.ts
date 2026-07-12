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
import { PublicProductType } from '../enums';
import { Organization } from './identity.entities';

// schema.sql §6 — course catalog + the ERP/NAV-style lookup lists the public
// applicant flow renders (branches, categories, stages, modes of study).

@Entity('courses')
@Index(['organizationId'])
@Index(['organizationId', 'id'])
@Index(['organizationId', 'createdAt'])
export class Course {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  externalCode: string | null;

  @Column('text', { nullable: true })
  categoryCode: string | null;

  @Column('text', { nullable: true })
  stageCode: string | null;

  @Column('text', { nullable: true })
  ntsaClass: string | null;

  @Column('numeric', { precision: 5, scale: 1, default: 30 })
  requiredPracticalHours: string;

  @Column('numeric', { precision: 5, scale: 1, default: 0 })
  requiredTheoryHours: string;

  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  defaultFeeKes: string;

  @Column('numeric', { precision: 5, scale: 2, nullable: true })
  minimumDepositPercent: string | null;

  @Column('integer', { nullable: true })
  durationDays: number | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('product_categories')
export class ProductCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid', { nullable: true })
  organizationId: string | null;

  @Column('text')
  code: string;

  @Column('text')
  name: string;

  @Column('enum', { enum: PublicProductType, enumName: 'public_product_type', nullable: true })
  productType: PublicProductType | null;

  @Column('text', { nullable: true })
  description: string | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('integer', { default: 0 })
  sortOrder: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('driving_categories')
@Index(['organizationId', 'code'])
export class DrivingCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text')
  code: string;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column('uuid', { nullable: true })
  courseId: string | null;

  @ManyToOne(() => Course, { nullable: true })
  @JoinColumn({ name: 'courseId' })
  course: Course | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('integer', { default: 0 })
  sortOrder: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('driving_stages')
@Index(['organizationId', 'drivingCategoryId', 'code'])
export class DrivingStage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid')
  drivingCategoryId: string;

  @ManyToOne(() => DrivingCategory, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'drivingCategoryId' })
  drivingCategory: DrivingCategory;

  @Column('text')
  code: string;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column('integer', { nullable: true })
  ageLimitYears: number | null;

  @Column('integer', { nullable: true })
  requiredExperienceYears: number | null;

  @Column('text', { nullable: true })
  prerequisiteStageCode: string | null;

  @Column('numeric', { precision: 12, scale: 2, nullable: true })
  defaultFeeKes: string | null;

  @Column('numeric', { precision: 12, scale: 2, default: 0 })
  extraChargesKes: string;

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('integer', { default: 0 })
  sortOrder: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

// Corporate accounts the corporate refresher/assessment flows select from
// (legacy: Customer records where Customer Type = 2).
@Entity('corporate_companies')
@Index(['organizationId', 'name'])
export class CorporateCompany {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text', { nullable: true })
  externalCode: string | null;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  contactEmail: string | null;

  @Column('text', { nullable: true })
  contactPhone: string | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('study_modes')
@Index(['organizationId', 'code'])
export class StudyMode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('text')
  code: string;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('integer', { default: 0 })
  sortOrder: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
