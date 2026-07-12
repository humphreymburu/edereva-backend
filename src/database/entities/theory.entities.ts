import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Organization } from './identity.entities';
import { Student } from './people.entities';

// schema.sql §15 — theory learning (REQ-EXP-003). Content with NULL
// organizationId is shared platform content.

@Entity('theory_categories')
@Index(['organizationId'])
export class TheoryCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid', { nullable: true })
  organizationId: string | null;

  @Column('text')
  name: string;

  @Column('integer', { default: 0 })
  sortOrder: number;

  @OneToMany(() => TheoryQuestion, (q) => q.category)
  questions: TheoryQuestion[];
}

@Entity('theory_questions')
export class TheoryQuestion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  categoryId: string;

  @ManyToOne(() => TheoryCategory, (c) => c.questions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'categoryId' })
  category: TheoryCategory;

  @Column('text')
  questionText: string;

  @Column('text', { nullable: true })
  imageUrl: string | null;

  @Column('text', { nullable: true })
  explanation: string | null;

  @Column('smallint', { default: 1 })
  difficulty: number;

  @Column('text', { default: 'en' })
  language: string;

  @Column('boolean', { default: true })
  isActive: boolean;

  @OneToMany(() => TheoryQuestionOption, (o) => o.question)
  options: TheoryQuestionOption[];
}

@Entity('theory_question_options')
export class TheoryQuestionOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  questionId: string;

  @ManyToOne(() => TheoryQuestion, (q) => q.options, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'questionId' })
  question: TheoryQuestion;

  @Column('text')
  optionText: string;

  @Column('boolean', { default: false })
  isCorrect: boolean;

  @Column('integer', { default: 0 })
  sortOrder: number;
}

@Entity('exam_attempts')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'studentId'])
@Index(['studentId'])
export class ExamAttempt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Nullable for legacy dev databases where exam_attempts existed before
  // tenant scoping. New writes should always set this from the student/org.
  @Column('uuid', { nullable: true })
  organizationId: string | null;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization | null;

  @Column('uuid', { nullable: true })
  mockExamId: string | null;

  @Column('uuid')
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student: Student;

  @CreateDateColumn({ type: 'timestamptz', name: 'startedAt' })
  startedAt: Date;

  @Column('timestamptz', { nullable: true })
  completedAt: Date | null;

  @Column('smallint', { nullable: true })
  score: number | null;

  @Column('smallint', { nullable: true })
  totalQuestions: number | null;

  @Column('boolean', { nullable: true })
  passed: boolean | null;
}
