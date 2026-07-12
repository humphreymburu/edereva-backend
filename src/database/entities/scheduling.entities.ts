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
import { LessonStatus, LessonType } from '../enums';
import { Branch, Organization } from './identity.entities';
import { Enrollment, Instructor, Student, Vehicle } from './people.entities';

// schema.sql §12 + §14 (logbook).
//
// NOTE: the double-booking hard lock (REQ-SCH-002) is a GiST EXCLUDE
// constraint in schema.sql that TypeORM cannot express code-first. The
// ScheduleService enforces it transactionally; production databases MUST also
// apply schema.sql §12's EXCLUDE constraints as defense in depth.

@Entity('lessons')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'scheduledStart'])
@Index(['organizationId', 'status'])
@Index(['instructorId', 'scheduledStart'])
@Index(['branchId', 'scheduledStart'])
export class Lesson {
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
  enrollmentId: string;

  @ManyToOne(() => Enrollment)
  @JoinColumn({ name: 'enrollmentId' })
  enrollment: Enrollment;

  @Column('uuid')
  studentId: string;

  @ManyToOne(() => Student)
  @JoinColumn({ name: 'studentId' })
  student: Student;

  @Column('uuid', { nullable: true })
  instructorId: string | null;

  @ManyToOne(() => Instructor, { nullable: true })
  @JoinColumn({ name: 'instructorId' })
  instructor: Instructor | null;

  @Column('uuid', { nullable: true })
  vehicleId: string | null;

  @ManyToOne(() => Vehicle, { nullable: true })
  @JoinColumn({ name: 'vehicleId' })
  vehicle: Vehicle | null;

  @Column('enum', { enum: LessonType, enumName: 'lesson_type', default: LessonType.PRACTICAL })
  lessonType: LessonType;

  @Column('timestamptz')
  scheduledStart: Date;

  @Column('timestamptz')
  scheduledEnd: Date;

  @Column('enum', { enum: LessonStatus, enumName: 'lesson_status', default: LessonStatus.SCHEDULED })
  status: LessonStatus;

  @Column('timestamptz', { nullable: true })
  actualStart: Date | null;

  @Column('timestamptz', { nullable: true })
  actualEnd: Date | null;

  @Column('numeric', { precision: 8, scale: 1, nullable: true })
  distanceKm: string | null;

  // Class-attendance handshake (R76/R77): the student confirms attendance,
  // then the instructor approves. Student-confirmed-but-not-instructor-
  // confirmed renders as "Awaiting Instructor Approval".
  @Column('timestamptz', { nullable: true })
  studentConfirmedAt: Date | null;

  @Column('timestamptz', { nullable: true })
  instructorConfirmedAt: Date | null;

  @Column('text', { nullable: true })
  cancellationReason: string | null;

  @Column('text', { nullable: true })
  notes: string | null;

  @Column('uuid', { nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

// Digital logbook — tracks the mandatory practical hours (REQ-NTSA-002).
@Entity('logbook_entries')
@Index(['organizationId', 'id'])
@Index(['enrollmentId', 'entryDate'])
export class LogbookEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid')
  enrollmentId: string;

  @ManyToOne(() => Enrollment)
  @JoinColumn({ name: 'enrollmentId' })
  enrollment: Enrollment;

  @Column('uuid')
  studentId: string;

  @ManyToOne(() => Student)
  @JoinColumn({ name: 'studentId' })
  student: Student;

  @Column('uuid', { nullable: true })
  instructorId: string | null;

  @Column('uuid', { nullable: true })
  vehicleId: string | null;

  @Column('uuid', { nullable: true })
  lessonId: string | null;

  @Column('date', { default: () => 'CURRENT_DATE' })
  entryDate: string;

  @Column('numeric', { precision: 4, scale: 2 })
  hoursLogged: string;

  @Column('text', { array: true, nullable: true })
  skillsCovered: string[] | null;

  @Column('text', { nullable: true })
  notes: string | null;

  @Column('uuid', { nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
